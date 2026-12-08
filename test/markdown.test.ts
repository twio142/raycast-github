import { describe, expect, it } from "vitest";
import { cleanBody, stripHtmlComments } from "../src/lib/markdown";

describe("HTML comments", () => {
  it("drops inline and multi-line comments", () => {
    expect(cleanBody("Hello <!-- hidden --> world")).toBe("Hello  world");
    expect(cleanBody("<!-- template\nguidance\n-->\nActual text")).toBe("Actual text");
  });
  it("drops a comment that contains a fence of its own", () => {
    const body = "Intro\n<!--\nExample:\n```\ncode\n```\n-->\nOutro";
    expect(cleanBody(body)).toBe("Intro\n\nOutro");
  });
  it("keeps comments inside fenced code", () => {
    const body = "```html\n<!-- keep -->\n<p>x</p>\n```";
    expect(stripHtmlComments(body)).toBe(body);
    expect(cleanBody(body)).toBe(body);
  });
});

describe("images", () => {
  it("turns <img> into a Markdown image on its own line", () => {
    const body = 'Look: <img width="300" alt="shot" src="https://example.test/a.png"> here';
    expect(cleanBody(body)).toBe("Look:\n\n![](https://example.test/a.png)\n\nhere");
  });
  it("handles single quotes and drops an <img> without src", () => {
    expect(cleanBody("<img src='https://example.test/b.png'/>")).toBe("![](https://example.test/b.png)");
    expect(cleanBody("a <img alt=x> b")).toBe("a b");
  });
});

describe("details and summary", () => {
  it("removes the tags, keeps the content and makes the summary a bold line", () => {
    const body = "<details>\n<summary>More <b>info</b></summary>\n\nHidden text\n</details>";
    expect(cleanBody(body)).toBe("**More info**\n\nHidden text");
  });
  it("handles attributes on details", () => {
    expect(cleanBody("<details open><summary>S</summary>Body</details>")).toBe("**S**\n\nBody");
  });
});

describe("line breaks", () => {
  it("turns single newlines into paragraph breaks", () => {
    expect(cleanBody("line one\nline two\n\nnew paragraph")).toBe("line one\n\nline two\n\nnew paragraph");
    expect(cleanBody("a\r\nb")).toBe("a\n\nb");
  });
  it("leaves fenced code alone", () => {
    const body = "Before\n```ts\nconst a = 1;\nconst b = 2;\n\n\nconst c = 3;\n```\nAfter";
    expect(cleanBody(body)).toBe("Before\n\n```ts\nconst a = 1;\nconst b = 2;\n\n\nconst c = 3;\n```\n\nAfter");
  });
  it("handles tilde fences and an unclosed fence", () => {
    expect(cleanBody("~~~\nx\ny\n~~~")).toBe("~~~\nx\ny\n~~~");
    expect(cleanBody("text\n```\nx\ny")).toBe("text\n\n```\nx\ny");
  });
  it("keeps table rows together", () => {
    const table = "| a | b |\n| --- | --- |\n| 1 | 2 |";
    expect(cleanBody(`Intro\n${table}\nOutro`)).toBe(`Intro\n\n${table}\n\nOutro`);
  });
  it("collapses runs of blank lines", () => {
    expect(cleanBody("a\n\n\n\nb")).toBe("a\n\nb");
  });
});

describe("other Markdown", () => {
  it("is left alone", () => {
    expect(cleanBody("**bold** and `<b>code</b>` and [link](https://example.test)")).toBe(
      "**bold** and `<b>code</b>` and [link](https://example.test)",
    );
    expect(cleanBody("")).toBe("");
    expect(cleanBody(null)).toBe("");
  });
});
