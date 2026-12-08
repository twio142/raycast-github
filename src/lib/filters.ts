// Search-bar dropdown filters (SPEC, "Filters"): the choices per list, their defaults, the search qualifier a
// state adds, and where the last choice is remembered. Pure, so it can be tested without Raycast.

export type IssueStateFilter = "open" | "closed" | "merged" | "all";
export type NotificationFilter = "unread" | "all";

export const STATE_TITLES: Record<IssueStateFilter, string> = {
  open: "Open",
  closed: "Closed",
  merged: "Merged",
  all: "All",
};

export const NOTIFICATION_TITLES: Record<NotificationFilter, string> = { unread: "Unread", all: "All" };

/** A dropdown's choices in order, its default, and the cache key that remembers the last choice. */
export interface FilterConfig<T extends string> {
  /** Also the dropdown's `id`. */
  id: string;
  storeKey: string;
  values: readonly T[];
  fallback: T;
}

const filter = <T extends string>(id: string, values: readonly T[], fallback: T): FilterConfig<T> => ({
  id,
  storeKey: `filter:${id}`,
  values,
  fallback,
});

export const FILTERS = {
  notifications: filter<NotificationFilter>("notifications", ["unread", "all"], "unread"),
  myIssues: filter<IssueStateFilter>("my-issues", ["open", "closed", "all"], "open"),
  myPRs: filter<IssueStateFilter>("my-prs", ["open", "merged", "closed", "all"], "open"),
  /** The Search Issues command: no qualifier by default. */
  searchIssues: filter<IssueStateFilter>("search-issues", ["open", "closed", "merged", "all"], "all"),
  /** The repo menu's scoped Issues search. */
  repoIssues: filter<IssueStateFilter>("repo-issues", ["open", "closed", "all"], "open"),
  /** The repo menu's scoped Pull Requests search. */
  repoPRs: filter<IssueStateFilter>("repo-prs", ["open", "merged", "closed", "all"], "open"),
} as const;

/** The stored choice if it is still one of `values`, else the default. */
export function pickFilter<T extends string>(stored: unknown, config: Pick<FilterConfig<T>, "values" | "fallback">): T {
  return typeof stored === "string" && (config.values as readonly string[]).includes(stored)
    ? (stored as T)
    : config.fallback;
}

/** The search qualifier for a state: `is:open`, `is:closed`, `is:merged`, or nothing for All. */
export function stateQualifier(state: IssueStateFilter): string {
  return state === "all" ? "" : `is:${state}`;
}

/** A search's fixed prefix with the state qualifier appended, e.g. `repo:o/r is:issue is:closed`. */
export function scopeWithState(scope: string, state: IssueStateFilter): string {
  return [scope.trim(), stateQualifier(state)].filter(Boolean).join(" ");
}

/** The GraphQL `states` argument for My Issues (`IssueState`) or My Pull Requests (`PullRequestState`). */
export function graphqlStates(state: IssueStateFilter, kind: "issue" | "pr"): string[] {
  if (state === "all") return kind === "pr" ? ["OPEN", "MERGED", "CLOSED"] : ["OPEN", "CLOSED"];
  return [state.toUpperCase()];
}
