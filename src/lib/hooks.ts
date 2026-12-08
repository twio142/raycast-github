// Data hooks over the cache store: cached data renders at once, and is refetched in the background only when
// it is missing or older than its freshness window (SPEC, "Storage and caching").

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { fetchMe, fetchMyIssues, fetchMyPRs, fetchMyRepos, fetchMyStars, fetchMyWatching, fetchThread, search, searchTopics } from "../api/endpoints";
import type { Issue, Me, Repo, SearchItem, SearchPage, SearchType, Thread } from "../api/types";
import { isAuthError, showFailure } from "./errors";
import { pickFilter, type FilterConfig } from "./filters";
import { FRESH_FOR, KEYS } from "./keys";
import { mergeRelatedRepos } from "./repos";
import { getEntry, setEntry, subscribe, updateData, type Entry } from "./store";

const noop = () => () => {};

/** Subscribes to one cache entry. */
export function useEntry<T>(key: string | undefined): Entry<T> | undefined {
  const sub = useCallback((cb: () => void) => (key ? subscribe(key, cb) : noop()), [key]);
  return useSyncExternalStore(sub, () => (key ? getEntry<T>(key) : undefined));
}

const inflight = new Map<string, Promise<unknown>>();

/** Runs a loader and stores its result under `key`. Concurrent calls for one key share the request. */
export function fetchInto<T>(key: string, loader: (previous: T | undefined) => Promise<T>): Promise<T> {
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const promise = (async () => {
    try {
      const data = await loader(getEntry<T>(key)?.data);
      setEntry(key, { fetchedAt: Date.now(), data });
      return data;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, promise);
  return promise;
}

export interface Resource<T> {
  data: T | undefined;
  isLoading: boolean;
  error?: Error;
  /** Refetches regardless of age (⌘R). */
  revalidate: () => Promise<void>;
}

export interface ResourceOptions<T> {
  /** Freshness window in ms (default 10 minutes). */
  maxAge?: number;
  /** Overrides the age check, e.g. a thread is fresh while its `updatedAt` matches. */
  isFresh?: (entry: Entry<T>) => boolean;
  /** `false` only reads the cache. */
  execute?: boolean;
}

/**
 * A cached resource. The cache renders immediately; the loader runs when there is no entry or it is stale
 * (`fetchedAt` older than `maxAge`, or invalidated by a write). `loader` gets the previous data.
 */
export function useResource<T>(
  key: string | undefined,
  loader: (previous: T | undefined) => Promise<T>,
  options: ResourceOptions<T> = {},
): Resource<T> {
  const entry = useEntry<T>(key);
  const [loadingKey, setLoadingKey] = useState<string>();
  const [failure, setFailure] = useState<{ key: string; error: Error }>();
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const execute = options.execute ?? true;
  const maxAge = options.maxAge ?? FRESH_FOR;
  const fresh = !!entry && (options.isFresh ? options.isFresh(entry) : Date.now() - entry.fetchedAt < maxAge);

  const revalidate = useCallback(async () => {
    if (!key) return;
    setLoadingKey(key);
    try {
      await fetchInto<T>(key, (previous) => loaderRef.current(previous));
      if (mounted.current) setFailure((f) => (f?.key === key ? undefined : f));
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      if (mounted.current) setFailure({ key, error });
      // With cached data on screen the failure is a toast; without, the view shows it with a Retry action.
      if (getEntry(key)) await showFailure(error);
      else if (isAuthError(error)) await showFailure(error);
    } finally {
      if (mounted.current) setLoadingKey((k) => (k === key ? undefined : k));
    }
  }, [key]);

  useEffect(() => {
    if (key && execute && !fresh) void revalidate();
  }, [key, execute, fresh, revalidate]);

  const error = failure && failure.key === key ? failure.error : undefined;
  const isLoading = !!key && (loadingKey === key || (execute && !fresh && !error));
  return { data: entry?.data, isLoading, error, revalidate };
}

/** A value that follows `value` once it has stopped changing for `delay` ms. */
export function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export function useMe(execute = true): Resource<Me> {
  return useResource(KEYS.me, fetchMe, { execute });
}

/** The viewer's login, fetching `me` when it isn't cached or is stale (for no-view commands). */
export async function ensureMe(): Promise<Me> {
  const entry = getEntry<Me>(KEYS.me);
  if (entry && Date.now() - entry.fetchedAt < FRESH_FOR) return entry.data;
  try {
    return await fetchInto(KEYS.me, fetchMe);
  } catch (e) {
    if (entry) return entry.data;
    throw e;
  }
}

/** My repos, stars, watching, and the repos of my open issues and PRs, merged (SPEC, "Search Repositories"). */
export function useRelatedRepos(exclude: string[] = []) {
  const repos = useResource<Repo[]>(KEYS.myRepos, fetchMyRepos);
  const stars = useResource<Repo[]>(KEYS.myStars, fetchMyStars);
  const watching = useResource<Repo[]>(KEYS.myWatching, fetchMyWatching);
  const issues = useResource<Issue[]>(KEYS.myIssues, () => fetchMyIssues("open"));
  const prs = useResource<Issue[]>(KEYS.myPRs, () => fetchMyPRs("open"));
  const all = [repos, stars, watching, issues, prs];
  const excludeKey = exclude.join(",");
  const merged = useMemo(
    () => mergeRelatedRepos([repos.data, stars.data, watching.data], [issues.data, prs.data], exclude),
    [repos.data, stars.data, watching.data, issues.data, prs.data, excludeKey],
  );
  return {
    repos: merged,
    isLoading: all.some((r) => r.isLoading),
    error: all.find((r) => r.error)?.error,
    revalidate: async () => {
      await Promise.all(all.map((r) => r.revalidate()));
    },
  };
}

export function useRecentlyVisited(): Repo[] {
  return useEntry<Repo[]>(KEYS.recentlyVisited)?.data ?? [];
}

/**
 * The detail view's thread for an issue/PR, fetched when the view opens and cached by id + `updatedAt`, so an
 * unchanged thread is never refetched. A cached thread for an older `updatedAt` shows while the new one loads.
 */
export function useThread(issue: Issue): Resource<Thread> {
  const updatedAt = issue.updatedAt;
  return useResource<Thread>(
    KEYS.thread(issue.id),
    async () => ({ ...(await fetchThread(issue.id)), updatedAt }),
    { isFresh: (entry) => entry.data.updatedAt === updatedAt },
  );
}

const itemKey = (item: SearchItem) => (item.kind === "topic" ? `topic:${item.name}` : item.id);

/**
 * Server-side search, 20 per page, cached by type + query. `loadMore` fetches the next page and appends it;
 * a second request for a cursor already loading is ignored. Raycast calls it through `List` `pagination`,
 * Tinycast through a Load More item.
 */
export function useSearch(type: SearchType, query: string) {
  const q = query.trim();
  const key = q ? KEYS.search(type, q) : undefined;
  const res = useResource<SearchPage>(key, () => (type === "TOPIC" ? searchTopics(q) : search(type, q)));
  const loading = useRef<string | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMore = useCallback(async () => {
    if (!key) return;
    const page = getEntry<SearchPage>(key)?.data;
    if (!page?.hasNextPage || !page.cursor) return;
    const cursor = page.cursor;
    const id = `${key}#${cursor}`;
    if (loading.current === id) return;
    loading.current = id;
    setLoadingMore(true);
    try {
      const next = type === "TOPIC" ? await searchTopics(q, Number(cursor)) : await search(type, q, cursor);
      updateData<SearchPage>(key, (current) => {
        if (!current || current.cursor !== cursor) return current;
        const seen = new Set(current.items.map(itemKey));
        return {
          items: [...current.items, ...next.items.filter((i) => !seen.has(itemKey(i)))],
          cursor: next.cursor,
          hasNextPage: next.hasNextPage,
        };
      });
    } catch (e) {
      await showFailure(e);
    } finally {
      if (loading.current === id) loading.current = undefined;
      setLoadingMore(false);
    }
  }, [key, type, q]);

  return {
    items: res.data?.items ?? [],
    hasNextPage: !!res.data?.hasNextPage,
    isLoading: res.isLoading || loadingMore,
    error: res.error,
    revalidate: res.revalidate,
    loadMore,
    searched: !!key,
  };
}

/** Dropdown choices for this run of the command only (decided 2026-12-08): never written to disk. */
const sessionFilters = new Map<string, string>();

/**
 * A search-bar dropdown's choice, kept in memory while the command runs, so going back and forth between
 * views keeps it, and the next launch starts from the default again. Shared by every view with the same
 * `config.storeKey` in this run. `undefined` disables it (the hook still runs, for views where the dropdown is
 * optional).
 */
export function useSessionFilter<T extends string>(
  config: FilterConfig<T> | undefined,
): [T | undefined, (value: string) => void] {
  const [raw, setRaw] = useState(() => (config ? sessionFilters.get(config.storeKey) : undefined));
  const value = config ? pickFilter(raw, config) : undefined;
  const set = useCallback(
    (next: string) => {
      if (!config || next === value || !(config.values as readonly string[]).includes(next)) return;
      sessionFilters.set(config.storeKey, next);
      setRaw(next);
    },
    [config, value],
  );
  return [value, set];
}
