import { describe, expect, it, vi } from "vitest";
import type { Issue } from "../src/api/types";
import { onPatch, patchDeep, toggleIssueSubscription } from "../src/lib/writes";

vi.mock("../src/api/endpoints", () => ({
  setSubscription: vi.fn(async () => {
    throw new Error("boom");
  }),
}));

describe("patchDeep", () => {
  const repo = { kind: "repo", id: "R_1", viewerHasStarred: false };
  const other = { kind: "repo", id: "R_2", viewerHasStarred: false };
  const issue = { kind: "issue", id: "I_1", repository: repo };
  const data = { items: [repo, other, issue] };

  it("patches every matching object, including nested ones, without mutating", () => {
    const out = patchDeep(data, "repo", "R_1", { viewerHasStarred: true }) as typeof data;
    expect(out).not.toBe(data);
    expect(out.items[0]).toEqual({ ...repo, viewerHasStarred: true });
    expect((out.items[2] as typeof issue).repository.viewerHasStarred).toBe(true);
    expect(out.items[1]).toBe(other);
    expect(repo.viewerHasStarred).toBe(false);
  });
  it("returns the same value when nothing matches", () => {
    expect(patchDeep(data, "repo", "R_9", { viewerHasStarred: true })).toBe(data);
    expect(patchDeep(data, "user", "R_1", { viewerHasStarred: true })).toBe(data);
  });
});

describe("toggleIssueSubscription", () => {
  it("rolls back the patch sent to views holding the issue when the write fails", async () => {
    const issue = { kind: "issue", id: "I_9", viewerSubscription: "UNSUBSCRIBED", repository: { nameWithOwner: "o/r" }, number: 1 } as Issue;
    const seen: Record<string, unknown>[] = [];
    const off = onPatch((kind, id, patch) => {
      if (kind === "issue" && id === issue.id) seen.push(patch);
    });
    await toggleIssueSubscription(issue);
    off();
    expect(seen).toEqual([{ viewerSubscription: "SUBSCRIBED" }, { viewerSubscription: "UNSUBSCRIBED" }]);
  });
});
