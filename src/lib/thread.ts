// The issue/PR detail view's Markdown and metadata: the opening post, then comments, reviews and review threads
// in one chronological sequence (SPEC, "Issue and PR detail").

import type {
  CheckState,
  Issue,
  ReviewState,
  ReviewThread,
  Thread,
  ThreadAuthor,
  ThreadComment,
  ThreadReview,
} from "../api/types";
import { formatRelative } from "./format";
import { cleanBody } from "./markdown";

/** "Open", "Closed", "Merged", or "Draft" for an open draft PR. */
export function issueStateLabel(issue: Pick<Issue, "isPR" | "state" | "isDraft">): string {
  if (issue.isPR && issue.isDraft && issue.state === "OPEN") return "Draft";
  return issue.state[0] + issue.state.slice(1).toLowerCase();
}

/** `owner/name#n`. */
export function issueRef(issue: Pick<Issue, "repository" | "number">): string {
  return `${issue.repository.nameWithOwner}#${issue.number}`;
}

export interface ThreadFacts {
  state: string;
  author?: string;
  authorAvatar?: string;
  labels: string[];
  assignees: string[];
  /** PRs only. */
  checkState?: CheckState;
  commentCount: number;
  createdAt?: string;
  updatedAt: string;
}

/** The detail view's metadata: the thread's values once it has loaded, the list item's until then. */
export function threadFacts(issue: Issue, thread?: Thread): ThreadFacts {
  return {
    state: issueStateLabel(thread ? { ...issue, state: thread.state, isDraft: thread.isDraft } : issue),
    author: thread?.author?.login ?? issue.author,
    authorAvatar: thread?.author?.avatarUrl,
    labels: thread?.labels ?? issue.labels,
    assignees: thread?.assignees ?? [],
    checkState: issue.isPR ? (thread?.checkState ?? issue.checkState) : undefined,
    commentCount: thread?.commentCount ?? issue.commentCount,
    createdAt: thread?.createdAt,
    updatedAt: issue.updatedAt,
  };
}

export type TimelineEntry =
  | { type: "comment"; at: string; comment: ThreadComment }
  | { type: "review"; at: string; review: ThreadReview }
  | { type: "thread"; at: string; thread: ReviewThread };

/**
 * Comments, reviews and review threads ordered by time. A review sits at `submittedAt`; a review in state
 * `COMMENTED` with an empty body (it only carries inline comments) is skipped, as are pending reviews. A
 * review thread sits at its first comment's `createdAt`. Equal times keep the input order (comments, then
 * reviews, then threads).
 */
export function buildTimeline(thread: Pick<Thread, "comments" | "reviews" | "reviewThreads">): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  for (const comment of thread.comments) entries.push({ type: "comment", at: comment.createdAt, comment });
  for (const review of thread.reviews) {
    if (review.state === "PENDING" || !review.submittedAt) continue;
    if (review.state === "COMMENTED" && !review.body.trim()) continue;
    entries.push({ type: "review", at: review.submittedAt, review });
  }
  for (const t of thread.reviewThreads) {
    const first = t.comments[0];
    if (!first) continue;
    entries.push({ type: "thread", at: first.createdAt, thread: t });
  }
  return entries
    .map((entry, index) => ({ entry, index, time: Date.parse(entry.at) || 0 }))
    .sort((a, b) => a.time - b.time || a.index - b.index)
    .map(({ entry }) => entry);
}

const REVIEW_VERBS: Record<ReviewState, string> = {
  APPROVED: "approved",
  CHANGES_REQUESTED: "requested changes",
  COMMENTED: "reviewed",
  DISMISSED: "reviewed",
  PENDING: "reviewed",
};

const name = (author?: ThreadAuthor) => author?.login ?? "ghost";

function byline(author: ThreadAuthor | undefined, at: string, verb?: string, now?: Date): string {
  return `**${name(author)}**${verb ? ` ${verb}` : ""} · ${formatRelative(at, now)}`;
}

/** The last `n` lines of a diff hunk (the lines the comment is about). */
export function hunkTail(hunk: string | undefined, n = 4): string {
  if (!hunk) return "";
  const lines = hunk.replace(/\n+$/, "").split("\n");
  return lines.slice(-n).join("\n");
}

function threadMarkdown(t: ReviewThread, now?: Date): string {
  const flags = [t.isResolved ? "resolved" : "", t.isOutdated ? "outdated" : ""].filter(Boolean);
  const location = `\`${t.path}${t.line ? `:${t.line}` : ""}\``;
  const parts = [[location, ...flags].join(" · ")];
  const tail = hunkTail(t.comments[0]?.diffHunk);
  if (tail) parts.push("```diff\n" + tail + "\n```");
  for (const c of t.comments) {
    parts.push(byline(c.author, c.createdAt, undefined, now));
    const body = cleanBody(c.body);
    if (body) parts.push(body);
  }
  return parts.join("\n\n");
}

function entryMarkdown(entry: TimelineEntry, now?: Date): string {
  switch (entry.type) {
    case "comment": {
      const body = cleanBody(entry.comment.body);
      return [byline(entry.comment.author, entry.at, undefined, now), body].filter(Boolean).join("\n\n");
    }
    case "review": {
      const body = cleanBody(entry.review.body);
      const head = byline(entry.review.author, entry.at, REVIEW_VERBS[entry.review.state], now);
      return [head, body].filter(Boolean).join("\n\n");
    }
    case "thread":
      return threadMarkdown(entry.thread, now);
  }
}

/** Escapes a title so Markdown characters in it show literally. */
function escapeTitle(title: string): string {
  return title.replace(/([\\`*_[\]<>#])/g, "\\$1");
}

/** The full Markdown of the detail pane. */
export function buildThreadMarkdown(thread: Thread, now?: Date): string {
  const body = cleanBody(thread.body) || "*No description provided.*";
  const parts = [`# ${escapeTitle(thread.title)}`, byline(thread.author, thread.createdAt, undefined, now), body];
  for (const entry of buildTimeline(thread)) parts.push("---", entryMarkdown(entry, now));
  return parts.join("\n\n");
}

/** A placeholder for an item whose thread hasn't arrived yet. */
export function placeholderMarkdown(title: string, loading: boolean): string {
  return `# ${escapeTitle(title)}\n\n${loading ? "*Loading…*" : ""}`.trim();
}
