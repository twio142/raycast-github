// Cleanup of GitHub Markdown bodies for Tinycast's line-based Markdown parser (SPEC, "Body cleanup"):
// 1. drop HTML comments, 2. `<img src>` → `![](src)` on its own line, 3. unwrap `<details>`/`<summary>`
// (the summary becomes a bold line), 4. single newline → paragraph break outside fenced code blocks.
// Everything else is left alone.

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Whether a line closes the fence opened by `marker`. */
function closesFence(line: string, marker: string): boolean {
  const m = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
  return !!m && m[1][0] === marker[0] && m[1].length >= marker.length;
}

interface Segment {
  code: boolean;
  lines: string[];
}

/** Splits text into alternating prose and fenced-code segments. An unclosed fence runs to the end. */
function segments(lines: string[]): Segment[] {
  const out: Segment[] = [];
  let current: Segment = { code: false, lines: [] };
  let marker: string | undefined;
  for (const line of lines) {
    if (marker === undefined) {
      const m = line.match(FENCE);
      if (m) {
        if (current.lines.length) out.push(current);
        current = { code: true, lines: [line] };
        marker = m[1];
      } else {
        current.lines.push(line);
      }
    } else {
      current.lines.push(line);
      if (closesFence(line, marker)) {
        out.push(current);
        current = { code: false, lines: [] };
        marker = undefined;
      }
    }
  }
  if (current.lines.length) out.push(current);
  return out;
}

/**
 * Drops `<!-- … -->` comments that start outside fenced code, including multi-line ones (which may contain
 * fences of their own, as issue templates often do).
 */
export function stripHtmlComments(text: string): string {
  const out: string[] = [];
  let marker: string | undefined;
  let inComment = false;
  for (const original of text.split("\n")) {
    let line = original;
    if (inComment) {
      const end = line.indexOf("-->");
      if (end < 0) continue;
      line = line.slice(end + 3);
      inComment = false;
      if (!line.trim()) continue;
    }
    if (marker !== undefined) {
      out.push(line);
      if (closesFence(line, marker)) marker = undefined;
      continue;
    }
    const fence = line.match(FENCE);
    if (fence) {
      marker = fence[1];
      out.push(line);
      continue;
    }
    let removed = false;
    for (;;) {
      const start = line.indexOf("<!--");
      if (start < 0) break;
      removed = true;
      const end = line.indexOf("-->", start + 4);
      if (end < 0) {
        line = line.slice(0, start);
        inComment = true;
        break;
      }
      line = line.slice(0, start) + line.slice(end + 3);
    }
    // A line that held only a comment disappears instead of leaving a blank line behind.
    if (removed && !line.trim()) continue;
    out.push(line);
  }
  return out.join("\n");
}

const IMG = /[ \t]*<img\b[^>]*>[ \t]*/gi;
const SRC = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

/** `<img … src="X" …>` → `![](X)` on its own line (Tinycast drops images that aren't alone on a line). */
function convertImages(text: string): string {
  return text.replace(IMG, (tag) => {
    const m = tag.match(SRC);
    const src = m?.[1] ?? m?.[2] ?? m?.[3];
    return src ? `\n\n![](${src})\n\n` : " ";
  });
}

/** Removes `<details>`/`</details>`; `<summary>X</summary>` becomes a bold line `**X**`. */
function unwrapDetails(text: string): string {
  return text
    .replace(/<summary\b[^>]*>([\s\S]*?)<\/summary>/gi, (_, inner: string) => {
      const label = inner
        .replace(/<\/?(b|strong|em|i|code)\b[^>]*>/gi, "")
        .replace(/\s+/g, " ")
        .trim();
      return label ? `\n\n**${label}**\n\n` : "\n\n";
    })
    .replace(/<\/?summary\b[^>]*>/gi, "")
    .replace(/<\/?details\b[^>]*>/gi, "\n\n");
}

const isTableRow = (line: string) => line.trimStart().startsWith("|");

/**
 * Turns every single newline into a paragraph break. Consecutive table rows (`| … |`) keep their single
 * newlines, since a blank line between them would break the table.
 */
function paragraphs(lines: string[]): string[] {
  const out: string[] = [];
  lines.forEach((line, i) => {
    const prev = lines[i - 1];
    if (i > 0 && line.trim() && prev !== undefined && prev.trim() && !(isTableRow(line) && isTableRow(prev))) {
      out.push("");
    }
    out.push(line);
  });
  return out;
}

/** The full cleanup of an issue, PR or comment body. */
export function cleanBody(body: string | null | undefined): string {
  if (!body) return "";
  const text = stripHtmlComments(body.replace(/\r\n?/g, "\n"));
  const parts = segments(text.split("\n")).map((seg) => {
    if (seg.code) return seg.lines.join("\n");
    const prose = unwrapDetails(convertImages(seg.lines.join("\n")));
    return paragraphs(prose.split("\n"))
      .join("\n")
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/^\n+|\n+$/g, "");
  });
  // Fences get blank lines around them, like every other paragraph.
  return parts
    .filter((p) => p.trim())
    .join("\n\n")
    .trim();
}
