import { describe, expect, it } from "vitest";
import type { Issue, Thread } from "../src/api/types";
import { buildThreadMarkdown, buildTimeline, hunkTail, issueRef, issueStateLabel, threadFacts } from "../src/lib/thread";

const now = new Date("2026-06-15T12:00:00Z");
const a = (login: string) => ({ login });

const thread: Thread = {
  id: "PR_x",
  updatedAt: "2026-06-14T00:00:00Z",
  title: "Add a feature",
  body: "Opening post\nsecond line",
  author: a("alice"),
  createdAt: "2026-06-10T10:00:00Z",
  state: "OPEN",
  isDraft: false,
  labels: [],
  assignees: [],
  commentCount: 2,
  comments: [
    { author: a("bob"), body: "First comment", createdAt: "2026-06-10T11:00:00Z" },
    { author: a("carol"), body: "Late comment", createdAt: "2026-06-12T09:00:00Z" },
  ],
  reviews: [
    { author: a("dave"), state: "APPROVED", body: "LGTM", submittedAt: "2026-06-12T08:00:00Z" },
    { author: a("erin"), state: "COMMENTED", body: "", submittedAt: "2026-06-11T08:00:00Z" },
    { author: a("frank"), state: "CHANGES_REQUESTED", body: "Please fix", submittedAt: "2026-06-10T12:00:00Z" },
    { author: a("gina"), state: "PENDING", body: "draft", submittedAt: undefined },
  ],
  reviewThreads: [
    {
      path: "src/a.ts",
      line: 42,
      isResolved: true,
      isOutdated: false,
      comments: [
        {
          author: a("erin"),
          body: "Nit",
          createdAt: "2026-06-11T08:00:00Z",
          diffHunk: "@@ -1,6 +1,6 @@\n line1\n line2\n-old\n+new\n line5\n line6",
        },
        { author: a("alice"), body: "Fixed", createdAt: "2026-06-11T09:00:00Z" },
      ],
    },
  ],
};

describe("buildTimeline", () => {
  it("orders comments, reviews and review threads by time", () => {
    const order = buildTimeline(thread).map((e) =>
      e.type === "comment" ? `c:${e.comment.author?.login}` : e.type === "review" ? `r:${e.review.author?.login}` : `t:${e.thread.path}`,
    );
    expect(order).toEqual(["c:bob", "r:frank", "t:src/a.ts", "r:dave", "c:carol"]);
  });
  it("skips empty COMMENTED reviews and pending ones", () => {
    const reviews = buildTimeline(thread).filter((e) => e.type === "review");
    expect(reviews).toHaveLength(2);
  });
  it("keeps input order for equal times", () => {
    const t = {
      comments: [{ body: "c", createdAt: "2026-01-01T00:00:00Z" }],
      reviews: [{ state: "APPROVED" as const, body: "", submittedAt: "2026-01-01T00:00:00Z" }],
      reviewThreads: [],
    };
    expect(buildTimeline(t).map((e) => e.type)).toEqual(["comment", "review"]);
  });
});

describe("hunkTail", () => {
  it("keeps the last 4 lines", () => {
    expect(hunkTail("1\n2\n3\n4\n5\n6\n")).toBe("3\n4\n5\n6");
    expect(hunkTail("1\n2")).toBe("1\n2");
    expect(hunkTail(undefined)).toBe("");
  });
});

describe("buildThreadMarkdown", () => {
  const md = buildThreadMarkdown(thread, now);
  it("starts with the title, author and cleaned body", () => {
    expect(md.startsWith("# Add a feature\n\n**alice** · 5 days ago\n\nOpening post\n\nsecond line\n\n---")).toBe(true);
  });
  it("writes reviews with their verdict", () => {
    expect(md).toContain("**frank** requested changes · 5 days ago\n\nPlease fix");
    expect(md).toContain("**dave** approved · 3 days ago\n\nLGTM");
  });
  it("writes a review thread with its location, diff tail and comments", () => {
    expect(md).toContain(
      "`src/a.ts:42` · resolved\n\n```diff\n-old\n+new\n line5\n line6\n```\n\n**erin** · 4 days ago\n\nNit\n\n**alice** · 4 days ago\n\nFixed",
    );
  });
  it("separates entries with rules", () => {
    expect(md.split("\n\n---\n\n")).toHaveLength(6);
  });
  it("escapes Markdown in the title and fills an empty body", () => {
    const out = buildThreadMarkdown({ ...thread, title: "Fix *all* the [things]", body: "", comments: [], reviews: [], reviewThreads: [] }, now);
    expect(out).toBe("# Fix \\*all\\* the \\[things\\]\n\n**alice** · 5 days ago\n\n*No description provided.*");
  });
});

describe("issueStateLabel, issueRef and threadFacts", () => {
  const repository = { nameWithOwner: "octo/repo" } as Issue["repository"];
  const issue: Issue = {
    kind: "issue",
    id: "PR_x",
    isPR: true,
    title: "Add a feature",
    state: "OPEN",
    isDraft: true,
    number: 42,
    author: "alice",
    commentCount: 1,
    updatedAt: "2026-06-14T00:00:00Z",
    checkState: "PENDING",
    labels: ["old"],
    url: "https://github.com/octo/repo/pull/42",
    repository,
  };

  it("labels states, with open draft PRs as Draft", () => {
    expect(issueStateLabel(issue)).toBe("Draft");
    expect(issueStateLabel({ ...issue, isPR: false })).toBe("Open");
    expect(issueStateLabel({ ...issue, state: "MERGED" })).toBe("Merged");
  });
  it("formats the owner/name#n reference", () => {
    expect(issueRef(issue)).toBe("octo/repo#42");
  });
  it("uses the list item until the thread has loaded", () => {
    expect(threadFacts(issue)).toEqual({
      state: "Draft",
      author: "alice",
      authorAvatar: undefined,
      labels: ["old"],
      assignees: [],
      checkState: "PENDING",
      commentCount: 1,
      createdAt: undefined,
      updatedAt: "2026-06-14T00:00:00Z",
    });
  });
  it("prefers the thread's values once loaded", () => {
    const loaded = {
      ...thread,
      author: { login: "alice", avatarUrl: "https://example.com/a.png" },
      isDraft: false,
      state: "MERGED" as const,
      labels: ["new"],
      assignees: ["bob"],
      checkState: "SUCCESS" as const,
    };
    expect(threadFacts(issue, loaded)).toMatchObject({
      state: "Merged",
      authorAvatar: "https://example.com/a.png",
      labels: ["new"],
      assignees: ["bob"],
      checkState: "SUCCESS",
      commentCount: 2,
      createdAt: "2026-06-10T10:00:00Z",
      updatedAt: "2026-06-14T00:00:00Z",
    });
  });
  it("has no checks for issues", () => {
    expect(threadFacts({ ...issue, isPR: false }).checkState).toBeUndefined();
  });
});
