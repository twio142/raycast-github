import { describe, expect, it } from "vitest";
import { filterByQuery, matches, matchString, matchWords } from "../src/lib/match";

describe("matchWords", () => {
  it("splits on non-alphanumerics and keeps the whole string, lowercased", () => {
    expect(matchWords("Octo-Org/Demo.Repo")).toEqual(["octo", "org", "demo", "repo", "octo-org/demo.repo"]);
    expect(matchString("octo/demo")).toBe("octo demo octo/demo");
  });
  it("skips missing values and duplicates", () => {
    expect(matchWords("demo", undefined, "demo")).toEqual(["demo"]);
  });
});

describe("matches", () => {
  const words = matchWords("raycast/extensions");
  it("matches when a word starts with the query", () => {
    expect(matches(words, "ray")).toBe(true);
    expect(matches(words, "ext")).toBe(true);
    expect(matches(words, "raycast/ext")).toBe(true);
    expect(matches(words, "RAY")).toBe(true);
  });
  it("doesn't match inside a word", () => {
    expect(matches(words, "cast")).toBe(false);
    expect(matches(words, "tensions")).toBe(false);
  });
  it("matches everything on an empty query", () => {
    expect(matches(words, "")).toBe(true);
    expect(matches(words, "  ")).toBe(true);
  });
  it("needs every term of a multi-term query", () => {
    expect(matches(words, "ray ext")).toBe(true);
    expect(matches(words, "ray cast")).toBe(false);
  });
});

describe("filterByQuery", () => {
  const repos = ["octo/alpha", "octo/beta", "demo/alpha-tools"];
  it("keeps the order of matching items", () => {
    expect(filterByQuery(repos, "alpha", (r) => matchWords(r))).toEqual(["octo/alpha", "demo/alpha-tools"]);
    expect(filterByQuery(repos, "octo/b", (r) => matchWords(r))).toEqual(["octo/beta"]);
    expect(filterByQuery(repos, "", (r) => matchWords(r))).toEqual(repos);
  });
});
