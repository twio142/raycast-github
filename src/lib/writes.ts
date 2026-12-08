// Writes: update the cached data optimistically, call GitHub, then revalidate the affected lists; on failure
// roll back and show a failure toast (SPEC, "Storage and caching" and "Error handling").

import { showToast, Toast } from "@raycast/api";
import {
  createRepository,
  forkRepository,
  markNotificationRead,
  setFollow,
  setStar,
  setSubscription,
  unsubscribeNotification,
} from "../api/endpoints";
import type { Issue, Notification, Repo, User } from "../api/types";
import { showFailure } from "./errors";
import { FILTERS } from "./filters";
import { ALL_MY_ISSUE_KEYS, ALL_NOTIFICATION_KEYS, KEYS } from "./keys";
import { markReadIn } from "./notifications";
import { pushVisited } from "./repos";
import { invalidate, loadedKeys, restore, snapshot, updateData } from "./store";

type Patch = Record<string, unknown>;

// The lists Search Repositories merges: loaded before a star/watch patch so they all show the new state.
const RELATED = [KEYS.myRepos, KEYS.myStars, KEYS.myWatching, KEYS.myIssues, KEYS.myPRs];
type PatchListener = (kind: string, id: string, patch: Patch) => void;
const patchListeners = new Set<PatchListener>();

/** Views holding an item in local state (the repo and user menus) follow its patches through this. */
export function onPatch(listener: PatchListener): () => void {
  patchListeners.add(listener);
  return () => {
    patchListeners.delete(listener);
  };
}

/** Applies `patch` to every object of `kind` with `id` inside `value`, returning `value` itself if nothing changed. */
export function patchDeep(value: unknown, kind: string, id: string, patch: Patch): unknown {
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((v) => {
      const n = patchDeep(v, kind, id, patch);
      if (n !== v) changed = true;
      return n;
    });
    return changed ? out : value;
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    let out = obj;
    if (obj.kind === kind && obj.id === id) out = { ...obj, ...patch };
    for (const [k, v] of Object.entries(obj)) {
      if (!v || typeof v !== "object") continue;
      const n = patchDeep(v, kind, id, patch);
      if (n !== v) {
        if (out === obj) out = { ...obj };
        out[k] = n;
      }
    }
    return out;
  }
  return value;
}

/** Patches an item in every cache entry loaded in this run, and in views that hold it in local state. */
function patchEverywhere(kind: string, id: string, patch: Patch) {
  for (const key of loadedKeys()) updateData(key, (data) => patchDeep(data, kind, id, patch));
  patchListeners.forEach((l) => l(kind, id, patch));
}

interface WriteOptions<R> {
  /** Entries the optimistic update touches that may not be loaded yet (so they can be rolled back). */
  keys: string[];
  apply: () => void;
  rollback?: () => void;
  request: () => Promise<R>;
  /** Lists refetched after success (now if mounted, otherwise the next time they open). */
  revalidate: string[];
  pending: string;
  success: string;
  failure: string;
}

async function write<R>(options: WriteOptions<R>): Promise<R | undefined> {
  const before = snapshot([...new Set([...loadedKeys(), ...options.keys])]);
  const toast = await showToast({ style: Toast.Style.Animated, title: options.pending });
  options.apply();
  try {
    const result = await options.request();
    toast.style = Toast.Style.Success;
    toast.title = options.success;
    options.revalidate.forEach(invalidate);
    return result;
  } catch (e) {
    restore(before);
    options.rollback?.();
    toast.hide();
    await showFailure(e, options.failure);
    return undefined;
  }
}

const addTo = <T extends { id: string }>(key: string, item: T) =>
  updateData<T[]>(key, (list) => (list ? [item, ...list.filter((i) => i.id !== item.id)] : list));
const removeFrom = <T extends { id: string }>(key: string, id: string) =>
  updateData<T[]>(key, (list) => (list ? list.filter((i) => i.id !== id) : list));

/** Moves a repo to the front of Recently Visited. */
export function visit(repo: Repo): void {
  updateData<Repo[]>(KEYS.recentlyVisited, (list) => pushVisited(list ?? [], repo));
}

export function removeVisited(id: string): void {
  removeFrom<Repo>(KEYS.recentlyVisited, id);
}

export async function toggleStar(repo: Repo): Promise<void> {
  const star = !repo.viewerHasStarred;
  const patch = { viewerHasStarred: star, stargazerCount: Math.max(0, repo.stargazerCount + (star ? 1 : -1)) };
  const old = { viewerHasStarred: repo.viewerHasStarred, stargazerCount: repo.stargazerCount };
  await write({
    keys: [...RELATED, KEYS.recentlyVisited],
    apply: () => {
      patchEverywhere("repo", repo.id, patch);
      if (star) addTo(KEYS.myStars, { ...repo, ...patch });
      else removeFrom(KEYS.myStars, repo.id);
    },
    rollback: () => patchListeners.forEach((l) => l("repo", repo.id, old)),
    request: () => setStar(repo.id, star),
    revalidate: [KEYS.myStars],
    pending: star ? "Starring…" : "Unstarring…",
    failure: star ? "Couldn't star" : "Couldn't unstar",
    success: `${star ? "Starred" : "Unstarred"} ${repo.nameWithOwner}`,
  });
}

export async function toggleWatch(repo: Repo): Promise<void> {
  const watch = repo.viewerSubscription !== "SUBSCRIBED";
  const patch = { viewerSubscription: watch ? "SUBSCRIBED" : "UNSUBSCRIBED" };
  await write({
    keys: [...RELATED, KEYS.recentlyVisited],
    apply: () => {
      patchEverywhere("repo", repo.id, patch);
      if (watch) addTo(KEYS.myWatching, { ...repo, ...patch } as Repo);
      else removeFrom(KEYS.myWatching, repo.id);
    },
    rollback: () => patchListeners.forEach((l) => l("repo", repo.id, { viewerSubscription: repo.viewerSubscription })),
    request: () => setSubscription(repo.id, watch),
    revalidate: [KEYS.myWatching],
    pending: watch ? "Watching…" : "Unwatching…",
    failure: watch ? "Couldn't watch" : "Couldn't unwatch",
    success: `${watch ? "Watching" : "Stopped watching"} ${repo.nameWithOwner}`,
  });
}

export async function toggleIssueSubscription(issue: Issue): Promise<void> {
  const watch = issue.viewerSubscription !== "SUBSCRIBED";
  const name = `${issue.repository.nameWithOwner}#${issue.number}`;
  await write({
    keys: [],
    apply: () => patchEverywhere("issue", issue.id, { viewerSubscription: watch ? "SUBSCRIBED" : "UNSUBSCRIBED" }),
    // The detail view holds the issue in local state; the store snapshot rolls back the lists.
    rollback: () => patchListeners.forEach((l) => l("issue", issue.id, { viewerSubscription: issue.viewerSubscription })),
    request: () => setSubscription(issue.id, watch),
    revalidate: ALL_MY_ISSUE_KEYS,
    pending: watch ? "Subscribing…" : "Unsubscribing…",
    failure: watch ? "Couldn't subscribe" : "Couldn't unsubscribe",
    success: `${watch ? "Subscribed to" : "Unsubscribed from"} ${name}`,
  });
}

export async function toggleFollow(user: User): Promise<void> {
  const follow = !user.viewerIsFollowing;
  await write({
    keys: [KEYS.myFollowing],
    apply: () => {
      patchEverywhere("user", user.id, { viewerIsFollowing: follow });
      if (follow) addTo(KEYS.myFollowing, { ...user, viewerIsFollowing: true });
      else removeFrom(KEYS.myFollowing, user.id);
    },
    rollback: () => patchListeners.forEach((l) => l("user", user.id, { viewerIsFollowing: user.viewerIsFollowing })),
    request: () => setFollow(user, follow),
    revalidate: [KEYS.myFollowing],
    pending: follow ? "Following…" : "Unfollowing…",
    failure: follow ? "Couldn't follow" : "Couldn't unfollow",
    success: `${follow ? "Following" : "Unfollowed"} ${user.login}`,
  });
}

/** Forks a repo; resolves to the fork (or `undefined` on failure). */
export async function fork(repo: Repo, defaultBranchOnly: boolean): Promise<Repo | undefined> {
  const created = await write({
    keys: [],
    apply: () => {},
    request: () => forkRepository(repo.nameWithOwner, defaultBranchOnly),
    revalidate: [KEYS.myRepos],
    pending: "Forking…",
    failure: "Couldn't fork",
    success: `Forked ${repo.nameWithOwner}`,
  });
  if (created) {
    addTo(KEYS.myRepos, created);
    visit(created);
  }
  return created;
}

export async function createRepo(name: string, isPrivate: boolean): Promise<Repo | undefined> {
  const created = await write({
    keys: [],
    apply: () => {},
    request: () => createRepository(name, isPrivate),
    revalidate: [KEYS.myRepos],
    pending: "Creating repository…",
    failure: "Couldn't create the repository",
    success: `Created ${name}`,
  });
  if (created) {
    addTo(KEYS.myRepos, created);
    visit(created);
  }
  return created;
}

/** Marks a thread read: it leaves the Unread list and turns read in the All list (SPEC, "Notifications"). */
export async function markRead(n: Notification): Promise<void> {
  await write({
    keys: ALL_NOTIFICATION_KEYS,
    apply: () => {
      for (const mode of FILTERS.notifications.values) {
        updateData<Notification[]>(KEYS.notificationsIn(mode), (list) => markReadIn(list, n.threadId, mode));
      }
    },
    request: () => markNotificationRead(n.threadId),
    revalidate: ALL_NOTIFICATION_KEYS,
    pending: "Marking as read…",
    failure: "Couldn't mark as read",
    success: "Marked as read",
  });
}

export async function unsubscribe(n: Notification): Promise<void> {
  await write({
    keys: [],
    apply: () => {},
    request: () => unsubscribeNotification(n.threadId),
    revalidate: ALL_NOTIFICATION_KEYS,
    pending: "Unsubscribing…",
    failure: "Couldn't unsubscribe",
    success: `Unsubscribed from "${n.title}"`,
  });
}
