import { describe, expect, it } from "vitest";
import type { Notification } from "../src/api/types";
import {
  applyStates,
  buildStateQuery,
  chunks,
  finishNotifications,
  markReadIn,
  parseNotification,
  parseWithPrevious,
  type RawNotification,
} from "../src/lib/notifications";

const API = "https://api.example.test/repos/octo/demo";
const REPO = "https://web.example.test/octo/demo";

function raw(
  id: string,
  type: string,
  url: string | null,
  latest: string | null = url,
  updated = "2026-06-01T00:00:00Z",
): RawNotification {
  return {
    id,
    reason: "subscribed",
    unread: true,
    updated_at: updated,
    subject: { title: `Title ${id}`, url, latest_comment_url: latest, type },
    repository: { full_name: "octo/demo", html_url: REPO },
  };
}

describe("parseNotification", () => {
  it("derives issue and PR URLs and tags", () => {
    const issue = parseNotification(raw("1", "Issue", `${API}/issues/5`));
    expect(issue).toMatchObject({ url: `${REPO}/issues/5`, tag: 5, needsState: true, repo: "octo/demo" });
    const pr = parseNotification(raw("2", "PullRequest", `${API}/pulls/7`));
    expect(pr).toMatchObject({ url: `${REPO}/pull/7`, tag: 7, needsState: true });
  });
  it("anchors a newer issue comment or review comment", () => {
    const c = parseNotification(raw("3", "Issue", `${API}/issues/5`, `${API}/issues/comments/123`));
    expect(c.url).toBe(`${REPO}/issues/5#issuecomment-123`);
    const r = parseNotification(raw("4", "PullRequest", `${API}/pulls/7`, `${API}/pulls/comments/456`));
    expect(r.url).toBe(`${REPO}/pull/7#discussion_r456`);
    const same = parseNotification(raw("5", "Issue", `${API}/issues/5`, `${API}/issues/5`));
    expect(same.url).toBe(`${REPO}/issues/5`);
  });
  it("derives commit, release, discussion and fallback URLs", () => {
    expect(parseNotification(raw("6", "Commit", `${API}/commits/abc123`)).url).toBe(`${REPO}/commit/abc123`);
    const rel = parseNotification(raw("7", "Release", `${API}/releases/99`));
    expect(rel).toMatchObject({ url: `${REPO}/releases`, releasePath: "/repos/octo/demo/releases/99", needsState: false });
    expect(parseNotification(raw("8", "Discussion", null)).url).toBe(`${REPO}/discussions`);
    expect(parseNotification(raw("9", "CheckSuite", null)).url).toBe(REPO);
  });
});

describe("parseWithPrevious", () => {
  const previous: Notification[] = [
    { ...parseNotification(raw("1", "Issue", `${API}/issues/5`)), state: "open" } as Notification,
    { ...parseNotification(raw("2", "Issue", `${API}/issues/6`)), state: undefined } as Notification,
    { ...parseNotification(raw("3", "Release", `${API}/releases/9`)), url: `${REPO}/releases/tag/v1`, tag: "v1" } as Notification,
  ];
  it("reuses a fully resolved entry with the same thread and update time", () => {
    const [a] = parseWithPrevious([raw("1", "Issue", `${API}/issues/5`)], previous);
    expect(a).toMatchObject({ state: "open", needsState: false });
    const [r] = parseWithPrevious([raw("3", "Release", `${API}/releases/9`)], previous);
    expect(r).toMatchObject({ tag: "v1", url: `${REPO}/releases/tag/v1`, releasePath: undefined });
  });
  it("retries an unresolved entry and refetches an updated one", () => {
    const [b] = parseWithPrevious([raw("2", "Issue", `${API}/issues/6`)], previous);
    expect(b.needsState).toBe(true);
    const [c] = parseWithPrevious([raw("1", "Issue", `${API}/issues/5`, null, "2026-06-02T00:00:00Z")], previous);
    expect(c.needsState).toBe(true);
    expect(c.state).toBeUndefined();
  });
});

describe("buildStateQuery", () => {
  it("aliases one repository lookup per item", () => {
    const { query, variables } = buildStateQuery([
      { repo: "octo/demo", tag: 5 },
      { repo: "other/thing", tag: 12 },
    ]);
    expect(variables).toEqual({ o0: "octo", r0: "demo", k0: 5, o1: "other", r1: "thing", k1: 12 });
    expect(query).toContain("query($o0: String!, $r0: String!, $k0: Int!, $o1: String!, $r1: String!, $k1: Int!)");
    expect(query).toContain("n0: repository(owner: $o0, name: $r0) { issueOrPullRequest(number: $k0)");
    expect(query).toContain("n1: repository(owner: $o1, name: $r1)");
    expect(query).toContain("... on Issue { issueState: state } ... on PullRequest { prState: state }");
  });
  it("is used in chunks of 50", () => {
    const items = Array.from({ length: 120 }, (_, i) => i);
    expect(chunks(items, 50).map((c) => c.length)).toEqual([50, 50, 20]);
  });
});

describe("applyStates", () => {
  it("lowercases states and leaves missing ones unset", () => {
    const chunk = [
      parseNotification(raw("1", "Issue", `${API}/issues/1`)),
      parseNotification(raw("2", "PullRequest", `${API}/pulls/2`)),
      parseNotification(raw("3", "Issue", `${API}/issues/3`)),
    ];
    applyStates(chunk, { n0: { issueOrPullRequest: { issueState: "CLOSED" } }, n1: { issueOrPullRequest: { prState: "MERGED" } }, n2: null });
    expect(chunk.map((c) => c.state)).toEqual(["closed", "merged", undefined]);
  });
});

describe("finishNotifications", () => {
  it("drops pending fields and sorts newest first", () => {
    const items = [
      parseNotification(raw("1", "Issue", `${API}/issues/1`, null, "2026-06-01T00:00:00Z")),
      parseNotification(raw("2", "Issue", `${API}/issues/2`, null, "2026-06-03T00:00:00Z")),
    ];
    const done = finishNotifications(items);
    expect(done.map((n) => n.threadId)).toEqual(["2", "1"]);
    expect(done[0]).not.toHaveProperty("needsState");
    expect(done[0]).not.toHaveProperty("releasePath");
  });
});

describe("markReadIn", () => {
  const n = (threadId: string, unread: boolean): Notification => ({
    kind: "notification",
    threadId,
    title: `Thread ${threadId}`,
    type: "Issue",
    reason: "subscribed",
    repo: "octo/demo",
    url: REPO,
    updatedAt: "2026-06-01T00:00:00Z",
    unread,
  });

  it("drops the thread from the Unread list", () => {
    const list = [n("1", true), n("2", true)];
    expect(markReadIn(list, "1", "unread")).toEqual([n("2", true)]);
  });

  it("keeps the thread in the All list, flipped to read, without mutating", () => {
    const list = [n("1", true), n("2", false)];
    const out = markReadIn(list, "1", "all");
    expect(out).toEqual([n("1", false), n("2", false)]);
    expect(list[0].unread).toBe(true);
    expect(out?.[1]).toBe(list[1]);
  });

  it("returns the list itself when nothing changes", () => {
    const list = [n("1", false)];
    expect(markReadIn(list, "1", "all")).toBe(list);
    expect(markReadIn(list, "9", "unread")).toBe(list);
    expect(markReadIn(undefined, "1", "all")).toBeUndefined();
  });
});
