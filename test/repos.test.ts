import { describe, expect, it } from "vitest";
import type { Issue, Repo, TreeEntry } from "../src/api/types";
import { entriesIn, mergeRelatedRepos, pushVisited, validateRepoName } from "../src/lib/repos";

function repo(id: string, nameWithOwner: string, updatedAt: string): Repo {
  return {
    kind: "repo",
    id,
    nameWithOwner,
    isPrivate: false,
    updatedAt,
    stargazerCount: 0,
    ownerId: "U_owner",
    hasWikiEnabled: false,
    viewerHasStarred: false,
    url: `https://web.example.test/${nameWithOwner}`,
    sshUrl: `git@example.test:${nameWithOwner}.git`,
  };
}

const issueOn = (r: Repo): Issue => ({
  kind: "issue",
  id: `I_${r.id}`,
  isPR: false,
  title: "t",
  state: "OPEN",
  isDraft: false,
  number: 1,
  commentCount: 0,
  updatedAt: r.updatedAt,
  labels: [],
  url: `${r.url}/issues/1`,
  repository: r,
});

describe("validateRepoName", () => {
  const mine = [repo("R_1", "me/existing", "2026-01-01T00:00:00Z")];
  it("accepts valid names", () => {
    expect(validateRepoName("my-repo_1.0", "me", mine)).toEqual({ valid: true });
  });
  it("rejects an empty name without a message", () => {
    expect(validateRepoName("", "me")).toEqual({ valid: false });
  });
  it("rejects invalid characters, edges and double dashes", () => {
    for (const name of ["has space", "a/b", ".dot", "dash-", "-lead", "trail.", "a--b", "x".repeat(101), "émoji"]) {
      expect(validateRepoName(name, "me")).toEqual({ valid: false, message: "Invalid repository name" });
    }
  });
  it("rejects a name the viewer already has, ignoring case", () => {
    expect(validateRepoName("Existing", "me", mine)).toEqual({ valid: false, message: "Repository already exists" });
    expect(validateRepoName("existing", "someone-else", mine)).toEqual({ valid: true });
  });
});

describe("mergeRelatedRepos", () => {
  const a = repo("R_a", "octo/a", "2026-01-01T00:00:00Z");
  const b = repo("R_b", "octo/b", "2026-03-01T00:00:00Z");
  const c = repo("R_c", "octo/c", "2026-02-01T00:00:00Z");
  const d = repo("R_d", "octo/d", "2026-04-01T00:00:00Z");
  it("merges repos and the repos of issues/PRs, dedupes by id and sorts by updatedAt", () => {
    const merged = mergeRelatedRepos([[a, b], [b, c], undefined], [[issueOn(d), issueOn(a)], undefined]);
    expect(merged.map((r) => r.id)).toEqual(["R_d", "R_b", "R_c", "R_a"]);
  });
  it("keeps the first occurrence of a duplicate", () => {
    const starred = { ...a, viewerHasStarred: true };
    expect(mergeRelatedRepos([[a], [starred]])[0].viewerHasStarred).toBe(false);
  });
  it("leaves out excluded ids (the Recently Visited ones)", () => {
    expect(mergeRelatedRepos([[a, b, c]], [], ["R_b"]).map((r) => r.id)).toEqual(["R_c", "R_a"]);
  });
});

describe("pushVisited", () => {
  const rs = Array.from({ length: 30 }, (_, i) => repo(`R_${i}`, `octo/r${i}`, "2026-01-01T00:00:00Z"));
  it("moves a repo to the front without duplicates", () => {
    const list = pushVisited([rs[0], rs[1], rs[2]], rs[2]);
    expect(list.map((r) => r.id)).toEqual(["R_2", "R_0", "R_1"]);
  });
  it("caps at 25", () => {
    const list = rs.reduce<Repo[]>((acc, r) => pushVisited(acc, r), []);
    expect(list).toHaveLength(25);
    expect(list[0].id).toBe("R_29");
  });
});

describe("entriesIn", () => {
  const e = (path: string, type: "blob" | "tree"): TreeEntry => ({ path, type, url: `u/${path}` });
  const tree = [
    e("README.md", "blob"),
    e("src", "tree"),
    e("src/z.ts", "blob"),
    e("src/lib", "tree"),
    e("src/lib/a.ts", "blob"),
    e("docs", "tree"),
    e("docs/guide.md", "blob"),
    e("a.txt", "blob"),
  ];
  it("orders folders before files at each level, a folder before its contents", () => {
    expect(entriesIn(tree).map((x) => x.path)).toEqual([
      "docs",
      "docs/guide.md",
      "src",
      "src/lib",
      "src/lib/a.ts",
      "src/z.ts",
      "README.md",
      "a.txt",
    ]);
  });
  it("scopes to a folder with relative paths", () => {
    expect(entriesIn(tree, "src").map((x) => x.path)).toEqual(["lib", "lib/a.ts", "z.ts"]);
    expect(entriesIn(tree, "src/lib").map((x) => x.path)).toEqual(["a.ts"]);
    expect(entriesIn(tree, "src")[0].url).toBe("u/src/lib");
  });
});
