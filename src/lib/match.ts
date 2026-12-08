// Match strings and local filtering, as in the Alfred workflow (`utils.js` `matchStr`, `workflow.js` `filter`).

/**
 * The words an item can be found by: the string's alphanumeric parts plus the whole string, lowercased.
 * `raycast/extensions` → `["raycast", "extensions", "raycast/extensions"]`.
 */
export function matchWords(...values: (string | null | undefined)[]): string[] {
  const words: string[] = [];
  for (const value of values) {
    if (!value) continue;
    const lower = value.toLowerCase();
    for (const part of lower.split(/[^a-z0-9]/)) if (part) words.push(part);
    words.push(lower);
  }
  return [...new Set(words)];
}

/** The workflow's match string: the words joined by spaces. */
export function matchString(...values: (string | null | undefined)[]): string {
  return matchWords(...values).join(" ");
}

/**
 * Whether a query matches an item's words: some word starts with the lowercased query, as in the workflow.
 * A query with several space-separated terms matches when every term does (the workflow had no such case:
 * Alfred never matched a query containing a space).
 */
export function matches(words: string[], query: string): boolean {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  return terms.every((term) => words.some((word) => word.startsWith(term)));
}

/** Filters items by `matches`, keeping their order. */
export function filterByQuery<T>(items: T[], query: string, words: (item: T) => string[]): T[] {
  if (!query.trim()) return items;
  return items.filter((item) => matches(words(item), query));
}
