import { describe, expect, it } from "vitest";
import { isMissingScope, nextLink } from "../src/api/client";

describe("nextLink", () => {
  it("finds the next page in a Link header", () => {
    const link =
      '<https://api.example.test/gists?page=1>; rel="prev", <https://api.example.test/gists?page=3>; rel="next", <https://api.example.test/gists?page=9>; rel="last"';
    expect(nextLink(link)).toBe("https://api.example.test/gists?page=3");
  });
  it("is undefined on the last page", () => {
    expect(nextLink('<https://api.example.test/gists?page=1>; rel="first"')).toBeUndefined();
    expect(nextLink(null)).toBeUndefined();
  });
});

describe("isMissingScope", () => {
  it("flags a 403/404 whose accepted scopes the token lacks", () => {
    expect(isMissingScope(403, "notifications, repo", "gist, user")).toBe(true);
    expect(isMissingScope(404, "codespace", "repo")).toBe(true);
  });
  it("accepts any listed scope, or a broader one of the same family", () => {
    expect(isMissingScope(403, "notifications, repo", "repo")).toBe(false);
    expect(isMissingScope(403, "read:org", "admin:org")).toBe(false);
  });
  it("ignores other statuses and missing headers", () => {
    expect(isMissingScope(500, "repo", "")).toBe(false);
    expect(isMissingScope(403, "", "repo")).toBe(false);
    expect(isMissingScope(403, "repo", null)).toBe(false);
  });
});
