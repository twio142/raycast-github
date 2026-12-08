// Cache keys (SPEC, "Storage and caching"). Freshness: 10 minutes, 3 for notifications.

import type { SearchType } from "../api/types";
import { FILTERS, type IssueStateFilter, type NotificationFilter } from "./filters";

export const MINUTE = 60 * 1000;
export const FRESH_FOR = 10 * MINUTE;
export const NOTIFICATIONS_FRESH_FOR = 3 * MINUTE;

export const KEYS = {
  me: "me",
  myRepos: "myRepos",
  myStars: "myStars",
  myWatching: "myWatching",
  myLists: "myLists",
  myFollowing: "myFollowing",
  myIssues: "myIssues",
  myPRs: "myPRs",
  myProjects: "myProjects",
  myGists: "myGists",
  myStarredGists: "myStarredGists",
  myCodespaces: "myCodespaces",
  notifications: "notifications",
  recentlyVisited: "recently-visited",
  list: (id: string) => `list:${id}`,
  search: (type: SearchType, query: string) => `search:${type}:${query}`,
  repoDetails: (id: string) => `repoDetails:${id}`,
  releases: (repoId: string) => `releases:${repoId}`,
  assets: (releaseId: string) => `assets:${releaseId}`,
  tree: (repoId: string) => `tree:${repoId}`,
  node: (id: string) => `node:${id}`,
  thread: (id: string) => `thread:${id}`,
  /** My Issues per state; Open keeps the plain `myIssues` key that Search Repositories reads. */
  myIssuesIn: (state: IssueStateFilter) => (state === "open" ? "myIssues" : `myIssues:${state}`),
  /** My Pull Requests per state; Open keeps the plain `myPRs` key that Search Repositories reads. */
  myPRsIn: (state: IssueStateFilter) => (state === "open" ? "myPRs" : `myPRs:${state}`),
  /** Notifications per mode; Unread keeps the plain `notifications` key. */
  notificationsIn: (mode: NotificationFilter) => (mode === "unread" ? "notifications" : `notifications:${mode}`),
} as const;

/** Every My Issues / My Pull Requests key (for writes that may change any state's list). */
export const ALL_MY_ISSUE_KEYS = FILTERS.myIssues.values.map(KEYS.myIssuesIn);
export const ALL_MY_PR_KEYS = FILTERS.myPRs.values.map(KEYS.myPRsIn);
export const ALL_NOTIFICATION_KEYS = FILTERS.notifications.values.map(KEYS.notificationsIn);

export type MyKey =
  | typeof KEYS.myRepos
  | typeof KEYS.myStars
  | typeof KEYS.myWatching
  | typeof KEYS.myLists
  | typeof KEYS.myFollowing
  | typeof KEYS.myIssues
  | typeof KEYS.myPRs
  | typeof KEYS.myProjects
  | typeof KEYS.myGists
  | typeof KEYS.myStarredGists
  | typeof KEYS.myCodespaces;
