import { describe, expect, it } from "vitest";
import { FILTERS, graphqlStates, pickFilter, scopeWithState, stateQualifier } from "../src/lib/filters";
import { ALL_MY_ISSUE_KEYS, ALL_MY_PR_KEYS, ALL_NOTIFICATION_KEYS, KEYS } from "../src/lib/keys";

describe("stateQualifier / scopeWithState", () => {
  it("maps each state to its is: qualifier, and All to none", () => {
    expect(stateQualifier("open")).toBe("is:open");
    expect(stateQualifier("closed")).toBe("is:closed");
    expect(stateQualifier("merged")).toBe("is:merged");
    expect(stateQualifier("all")).toBe("");
  });

  it("appends the qualifier to a scope", () => {
    expect(scopeWithState("repo:octo/demo is:issue", "open")).toBe("repo:octo/demo is:issue is:open");
    expect(scopeWithState("repo:octo/demo is:pr", "merged")).toBe("repo:octo/demo is:pr is:merged");
    expect(scopeWithState("repo:octo/demo is:pr", "all")).toBe("repo:octo/demo is:pr");
  });

  it("is the qualifier alone without a scope, and empty for All", () => {
    expect(scopeWithState("", "closed")).toBe("is:closed");
    expect(scopeWithState("  ", "all")).toBe("");
  });
});

describe("pickFilter", () => {
  it("keeps a stored choice that is still offered", () => {
    expect(pickFilter("merged", FILTERS.myPRs)).toBe("merged");
    expect(pickFilter("all", FILTERS.notifications)).toBe("all");
  });

  it("falls back to the default for a missing, unknown or unoffered choice", () => {
    expect(pickFilter(undefined, FILTERS.myIssues)).toBe("open");
    expect(pickFilter("bogus", FILTERS.searchIssues)).toBe("all");
    expect(pickFilter("merged", FILTERS.myIssues)).toBe("open");
    expect(pickFilter(42, FILTERS.repoPRs)).toBe("open");
  });
});

describe("filter configs", () => {
  it("offers the states per list, in order, with their defaults", () => {
    expect(FILTERS.notifications.values).toEqual(["unread", "all"]);
    expect(FILTERS.myIssues.values).toEqual(["open", "closed", "all"]);
    expect(FILTERS.myPRs.values).toEqual(["open", "merged", "closed", "all"]);
    expect(FILTERS.searchIssues.values).toEqual(["open", "closed", "merged", "all"]);
    expect(FILTERS.repoIssues.values).toEqual(["open", "closed", "all"]);
    expect(FILTERS.repoPRs.values).toEqual(["open", "merged", "closed", "all"]);
    expect(FILTERS.searchIssues.fallback).toBe("all");
  });

  it("remembers each list's choice under its own key", () => {
    const keys = Object.values(FILTERS).map((f) => f.storeKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(FILTERS.myIssues.storeKey).toBe("filter:my-issues");
  });
});

describe("graphqlStates", () => {
  it("maps a state to the GraphQL enum list", () => {
    expect(graphqlStates("open", "issue")).toEqual(["OPEN"]);
    expect(graphqlStates("closed", "pr")).toEqual(["CLOSED"]);
    expect(graphqlStates("merged", "pr")).toEqual(["MERGED"]);
    expect(graphqlStates("all", "issue")).toEqual(["OPEN", "CLOSED"]);
    expect(graphqlStates("all", "pr")).toEqual(["OPEN", "MERGED", "CLOSED"]);
  });
});

describe("cache keys per filter", () => {
  it("keeps the plain keys for the default (Open / Unread) and one key per other choice", () => {
    expect(KEYS.myIssuesIn("open")).toBe(KEYS.myIssues);
    expect(KEYS.myPRsIn("open")).toBe(KEYS.myPRs);
    expect(KEYS.notificationsIn("unread")).toBe(KEYS.notifications);
    expect(KEYS.myIssuesIn("closed")).toBe("myIssues:closed");
    expect(KEYS.myPRsIn("merged")).toBe("myPRs:merged");
    expect(KEYS.notificationsIn("all")).toBe("notifications:all");
  });

  it("lists every key of a list's choices", () => {
    expect(ALL_MY_ISSUE_KEYS).toEqual(["myIssues", "myIssues:closed", "myIssues:all"]);
    expect(ALL_MY_PR_KEYS).toEqual(["myPRs", "myPRs:merged", "myPRs:closed", "myPRs:all"]);
    expect(ALL_NOTIFICATION_KEYS).toEqual(["notifications", "notifications:all"]);
  });
});
