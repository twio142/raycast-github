// Notification resolution, ported from the Alfred workflow as of `b8c8207` (`github.js` `#getNotifications`,
// `#parseNotification`, `#resolveStates`, `#resolveRelease`): web URLs derived locally, Issue/PR states in one
// aliased GraphQL query per 50 items, one REST call per release, and reuse of fully resolved cached entries.

import type { Notification, NotificationState } from "../api/types";
import type { NotificationFilter } from "./filters";

/** The fields of a `GET /notifications` item this module reads. */
export interface RawNotification {
  id: string;
  reason: string;
  unread: boolean;
  updated_at: string;
  subject: { title: string; url: string | null; latest_comment_url: string | null; type: string };
  repository: { full_name: string; html_url: string };
}

/** A parsed notification plus what is still missing: its state (issues/PRs) or its release (API path). */
export interface PendingNotification extends Notification {
  needsState: boolean;
  releasePath?: string;
}

const pathOf = (u: string | null | undefined) => {
  if (!u) return "";
  try {
    return new URL(u).pathname;
  } catch {
    return "";
  }
};

/** Turns a raw notification into an item with its web URL derived from the API URLs. */
export function parseNotification(raw: RawNotification): PendingNotification {
  const { title, url, latest_comment_url, type } = raw.subject;
  const repoUrl = raw.repository.html_url;
  const item: PendingNotification = {
    kind: "notification",
    threadId: raw.id,
    title,
    type,
    reason: raw.reason,
    repo: raw.repository.full_name,
    url: repoUrl,
    updatedAt: raw.updated_at,
    unread: raw.unread,
    needsState: false,
  };

  const [, kind, id] = pathOf(url).match(/\/(issues|pulls|commits|releases)\/([^/]+)$/) ?? [];
  if (kind === "issues" || kind === "pulls") {
    item.url = `${repoUrl}/${kind === "pulls" ? "pull" : "issues"}/${id}`;
    item.tag = Number(id);
    item.needsState = true;
    if (latest_comment_url && latest_comment_url !== url) {
      const [, from, commentId] = pathOf(latest_comment_url).match(/\/(issues|pulls)\/comments\/(\d+)$/) ?? [];
      if (from === "issues") item.url += `#issuecomment-${commentId}`;
      else if (from === "pulls") item.url += `#discussion_r${commentId}`;
    }
  } else if (kind === "commits") {
    item.url = `${repoUrl}/commit/${id}`;
  } else if (kind === "releases") {
    item.url = `${repoUrl}/releases`;
    item.releasePath = pathOf(url);
  } else if (type === "Discussion") {
    item.url = `${repoUrl}/discussions`;
  }
  return item;
}

const reuseKey = (n: { threadId: string; updatedAt: string }) => `${n.threadId}@${n.updatedAt}`;

/**
 * Parses raw notifications and reuses fully resolved entries from the previous result: a thread whose
 * `thread_id@updated_at` matches is taken as is, with no call. A failed lookup (no state, no tag) is retried.
 */
export function parseWithPrevious(list: RawNotification[], previous: Notification[] = []): PendingNotification[] {
  const known = new Map(previous.map((n) => [reuseKey(n), n]));
  return list.map((raw) => {
    const item = parseNotification(raw);
    const hit = known.get(reuseKey(item));
    if (!hit) return item;
    const resolved = item.needsState ? hit.state : item.releasePath ? hit.tag : true;
    if (resolved) {
      Object.assign(item, { url: hit.url, state: hit.state, tag: hit.tag });
      item.needsState = false;
      item.releasePath = undefined;
    }
    return item;
  });
}

export const STATE_CHUNK = 50;

/** The aliased GraphQL query that fetches the state of up to 50 issues/PRs at once. */
export function buildStateQuery(chunk: { repo: string; tag?: string | number }[]): {
  query: string;
  variables: Record<string, string | number>;
} {
  const variables: Record<string, string | number> = {};
  const defs: string[] = [];
  const fields: string[] = [];
  chunk.forEach(({ repo, tag }, j) => {
    const [owner, name] = repo.split("/");
    variables[`o${j}`] = owner;
    variables[`r${j}`] = name;
    variables[`k${j}`] = Number(tag);
    defs.push(`$o${j}: String!, $r${j}: String!, $k${j}: Int!`);
    fields.push(
      `n${j}: repository(owner: $o${j}, name: $r${j}) { issueOrPullRequest(number: $k${j}) { ... on Issue { issueState: state } ... on PullRequest { prState: state } } }`,
    );
  });
  return { query: `query(${defs.join(", ")}) {\n${fields.join("\n")}\n}`, variables };
}

type StateData = Record<string, { issueOrPullRequest?: { issueState?: string; prState?: string } | null } | null>;

/** Writes the states from a `buildStateQuery` response into its chunk. Missing entries keep `state` unset. */
export function applyStates(chunk: PendingNotification[], data: StateData | null | undefined): void {
  chunk.forEach((item, j) => {
    const node = data?.[`n${j}`]?.issueOrPullRequest;
    const state = (node?.issueState || node?.prState)?.toLowerCase();
    item.state = state as NotificationState | undefined;
  });
}

/** Splits a list into chunks of `size`. */
export function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Strips the pending fields and sorts by `updatedAt`, newest first. */
export function finishNotifications(items: PendingNotification[]): Notification[] {
  return items
    .map(({ needsState: _n, releasePath: _r, ...item }) => item)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

/**
 * A cached list after marking one thread read: the Unread list drops it, the All list keeps it as read.
 * Returns `list` itself when nothing changes (no such thread, already read, or no list).
 */
export function markReadIn(
  list: Notification[] | undefined,
  threadId: string,
  mode: NotificationFilter,
): Notification[] | undefined {
  if (!list?.some((n) => n.threadId === threadId && (mode === "unread" || n.unread))) return list;
  return mode === "unread"
    ? list.filter((n) => n.threadId !== threadId)
    : list.map((n) => (n.threadId === threadId ? { ...n, unread: false } : n));
}
