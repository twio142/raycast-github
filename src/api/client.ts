// `fetch` wrapper: auth headers, GraphQL with 502/504 retry, REST pagination by the `Link` header.
// Every call builds its own variables and headers; nothing is shared between calls.

import { getPreferenceValues } from "@raycast/api";
import { API_URL, GRAPHQL_URL } from "./urls";

export class GitHubError extends Error {
  status?: number;
  /** A 401, or GitHub reporting a missing token scope: the fix is in the extension's preferences. */
  isAuth: boolean;
  /** Partial data that came with GraphQL errors. */
  data?: unknown;

  constructor(message: string, options: { status?: number; isAuth?: boolean; data?: unknown } = {}) {
    super(message);
    this.name = "GitHubError";
    this.status = options.status;
    this.isAuth = options.isAuth ?? false;
    this.data = options.data;
  }
}

function token(): string {
  return getPreferenceValues<Preferences>().personalAccessToken.trim();
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Authorization: `bearer ${token()}`,
    "X-Github-Next-Global-ID": "1",
    "User-Agent": "gh-hub-raycast-extension",
    ...extra,
  };
}

/** The `next` URL of a `Link` header, if any. */
export function nextLink(link: string | null | undefined): string | undefined {
  if (!link) return undefined;
  for (const part of link.split(",")) {
    const m = part.match(/<([^>]+)>\s*;\s*rel="?next"?/);
    if (m) return m[1];
  }
  return undefined;
}

/**
 * Whether a REST response failed for a missing token scope: GitHub lists the scopes an endpoint accepts in
 * `X-Accepted-OAuth-Scopes` and the token's own in `X-OAuth-Scopes`.
 */
export function isMissingScope(status: number, accepted: string | null, granted: string | null): boolean {
  if (status !== 403 && status !== 404) return false;
  const need = (accepted ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (need.length === 0 || granted === null) return false;
  const have = new Set(
    granted
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  // A broader scope of the same family counts (`admin:org` covers `read:org`, `user` covers `read:user`).
  const family = (scope: string) => scope.split(":").pop();
  const haveFamilies = new Set([...have].map(family));
  return !need.some((scope) => have.has(scope) || haveFamilies.has(family(scope)));
}

async function errorFrom(res: Response): Promise<GitHubError> {
  let message = `${res.status} ${res.statusText}`.trim();
  try {
    const body = (await res.json()) as { message?: string };
    if (body?.message) message = body.message;
  } catch {
    // Not JSON; keep the status line.
  }
  const isAuth =
    res.status === 401 ||
    isMissingScope(res.status, res.headers.get("x-accepted-oauth-scopes"), res.headers.get("x-oauth-scopes"));
  return new GitHubError(message, { status: res.status, isAuth });
}

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: { message: string; type?: string }[];
}

/** One GraphQL request. Errors throw a `GitHubError` carrying any partial `data`. */
async function graphqlOnce<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw await errorFrom(res);
  const json = (await res.json()) as GraphQLResponse<T>;
  if (json.errors?.length) {
    const isAuth = json.errors.some((e) => e.type === "INSUFFICIENT_SCOPES");
    throw new GitHubError(json.errors.map((e) => e.message).join("; "), {
      isAuth,
      data: json.data ?? undefined,
    });
  }
  if (!json.data) throw new GitHubError("Empty response from GitHub");
  return json.data;
}

/**
 * A GraphQL query. GitHub answers 502/504 when a query runs past its time limit, so a query with a `first`
 * variable is retried with half the page size, down to 1.
 */
export async function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const vars = { ...variables };
  for (;;) {
    try {
      return await graphqlOnce<T>(query, vars);
    } catch (e) {
      const first = vars.first;
      if (!(e instanceof GitHubError) || ![502, 504].includes(e.status ?? 0)) throw e;
      if (typeof first !== "number" || first <= 1) throw e;
      vars.first = Math.floor(first / 2);
    }
  }
}

/** Like `graphql`, but returns the partial `data` that came with errors (e.g. a deleted repository). */
export async function graphqlPartial<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  try {
    return await graphql<T>(query, variables);
  } catch (e) {
    if (e instanceof GitHubError && e.data && !e.isAuth) return e.data as T;
    throw e;
  }
}

export interface Connection<N> {
  nodes: (N | null)[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

/**
 * Fetches every page of a connection. `pick` finds the connection in the response. The query takes `$cursor`
 * and `$first`; a smaller `first` after a 502/504 retry is kept for the following pages.
 */
export async function graphqlAll<D, N>(
  query: string,
  variables: Record<string, unknown>,
  pick: (data: D) => Connection<N> | null | undefined,
): Promise<N[]> {
  const nodes: N[] = [];
  let cursor: string | null = null;
  let first = variables.first as number | undefined;
  for (;;) {
    const vars: Record<string, unknown> = { ...variables, cursor };
    if (first !== undefined) vars.first = first;
    let data: D;
    try {
      data = await graphqlOnce<D>(query, vars);
    } catch (e) {
      if (e instanceof GitHubError && [502, 504].includes(e.status ?? 0) && first && first > 1) {
        first = Math.floor(first / 2);
        continue;
      }
      throw e;
    }
    const conn = pick(data);
    if (!conn) break;
    for (const n of conn.nodes) if (n) nodes.push(n);
    if (!conn.pageInfo.hasNextPage || !conn.pageInfo.endCursor) break;
    cursor = conn.pageInfo.endCursor;
  }
  return nodes;
}

type Query = Record<string, string | number | boolean | undefined>;

function restUrl(path: string, query?: Query): string {
  const url = new URL(path.startsWith("http") ? path : `${API_URL}${path}`);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  return url.toString();
}

/** A REST request. Returns the parsed JSON (or `undefined` for 204) and the `Link` header's next page. */
export async function restRaw<T>(
  path: string,
  options: { method?: string; query?: Query; body?: unknown } = {},
): Promise<{ data: T; next?: string }> {
  const res = await fetch(restUrl(path, options.query), {
    method: options.method ?? "GET",
    headers: headers({
      Accept: "application/vnd.github+json",
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    }),
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) throw await errorFrom(res);
  const text = res.status === 204 ? "" : await res.text();
  const data = (text ? JSON.parse(text) : undefined) as T;
  return { data, next: nextLink(res.headers.get("link")) };
}

export async function rest<T>(path: string, options: { method?: string; query?: Query; body?: unknown } = {}) {
  return (await restRaw<T>(path, options)).data;
}

/** Every page of a REST list (or the first `maxPages`), following the `Link` header. */
export async function restAll<T>(path: string, query: Query = {}, maxPages = Infinity): Promise<T[]> {
  const items: T[] = [];
  let url: string | undefined = restUrl(path, { per_page: 100, ...query });
  for (let pages = 0; url && pages < maxPages; pages++) {
    const page: { data: T[]; next?: string } = await restRaw<T[]>(url);
    items.push(...page.data);
    url = page.next;
  }
  return items;
}

/** A plain-text GET without auth (e.g. `github.com/<login>.keys`). */
export async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new GitHubError(`${res.status} ${res.statusText}`.trim(), { status: res.status });
  return res.text();
}
