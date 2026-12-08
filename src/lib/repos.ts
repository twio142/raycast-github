// Pure repo helpers: name validation, the related-repos union, tree ordering and folder scoping.

import type { Issue, Repo, TreeEntry } from "../api/types";

export type RepoNameCheck = { valid: true } | { valid: false; message?: string };

/**
 * The workflow's rules: `^[\w\-.]{1,100}$`, no leading or trailing `.` or `-`, no `--`, and not one of the
 * viewer's repos already. An empty name is invalid without a message.
 */
export function validateRepoName(name: string, login: string | undefined, myRepos: Repo[] = []): RepoNameCheck {
  if (!name) return { valid: false };
  if (!/^[\w\-.]{1,100}$/.test(name) || /^[.-]|[.-]$|--/.test(name)) {
    return { valid: false, message: "Invalid repository name" };
  }
  const full = `${login ?? ""}/${name}`.toLowerCase();
  if (login && myRepos.some((r) => r.nameWithOwner.toLowerCase() === full)) {
    return { valid: false, message: "Repository already exists" };
  }
  return { valid: true };
}

/**
 * The related repos: the viewer's repos, stars, watched repos and the repos of their open issues and PRs,
 * deduplicated by id (the first occurrence wins, in that order) and sorted by `updatedAt`, newest first.
 */
export function mergeRelatedRepos(
  repoLists: (Repo[] | undefined)[],
  issueLists: (Issue[] | undefined)[] = [],
  exclude: Iterable<string> = [],
): Repo[] {
  const seen = new Set(exclude);
  const out: Repo[] = [];
  const add = (repo: Repo | undefined) => {
    if (!repo || seen.has(repo.id)) return;
    seen.add(repo.id);
    out.push(repo);
  };
  for (const list of repoLists) list?.forEach(add);
  for (const list of issueLists) list?.forEach((issue) => add(issue.repository));
  return out
    .map((repo, index) => ({ repo, index, time: Date.parse(repo.updatedAt) || 0 }))
    .sort((a, b) => b.time - a.time || a.index - b.index)
    .map(({ repo }) => repo);
}

/** Moves a repo to the front of the visited list, capped at `capacity`. */
export function pushVisited(list: Repo[], repo: Repo, capacity = 25): Repo[] {
  return [repo, ...list.filter((r) => r.id !== repo.id)].slice(0, capacity);
}

/**
 * Orders tree paths depth-first: at each level folders come before files, then by name; a folder comes right
 * before its contents.
 */
export function compareTreeEntries(a: TreeEntry, b: TreeEntry): number {
  const as = a.path.split("/");
  const bs = b.path.split("/");
  const n = Math.min(as.length, bs.length);
  for (let i = 0; i < n; i++) {
    if (as[i] === bs[i]) continue;
    const aFolder = i < as.length - 1 || a.type === "tree";
    const bFolder = i < bs.length - 1 || b.type === "tree";
    if (aFolder !== bFolder) return aFolder ? -1 : 1;
    return as[i] < bs[i] ? -1 : 1;
  }
  return as.length - bs.length;
}

/** The entries below `folder` (all entries for the root), with paths relative to it, in tree order. */
export function entriesIn(entries: TreeEntry[], folder?: string): TreeEntry[] {
  const prefix = folder ? `${folder}/` : "";
  return entries
    .filter((e) => e.path.startsWith(prefix) && e.path !== folder)
    .map((e) => ({ ...e, path: e.path.slice(prefix.length) }))
    .sort(compareTreeEntries);
}

/** `owner` of `owner/name`. */
export const ownerOf = (nameWithOwner: string) => nameWithOwner.split("/")[0];
