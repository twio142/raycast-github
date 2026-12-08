// Relative dates, short numbers and sizes, ported from the Alfred workflow's `utils.js`
// (`datetimeFormat`, `convertNum`, `convertSize`).

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const plural = (n: number, unit: string) => `${n} ${unit}${n > 1 ? "s" : ""} ago`;

/** "just now", "3 hours ago", "2 weeks ago", "4 Mar", "4 Mar 2025". Empty for a missing or invalid date. */
export function formatRelative(value: string | number | Date | null | undefined, now: Date = new Date()): string {
  if (value === null || value === undefined || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = (now.getTime() - date.getTime()) / 1000;
  if (seconds <= 15 * 60) return "just now";
  if (seconds < 60 * 60) return plural(Math.round(seconds / 60), "minute");
  if (seconds < 24 * 60 * 60) return plural(Math.round(seconds / 3600), "hour");
  if (seconds <= 7 * 24 * 60 * 60) return plural(Math.round(seconds / 86400), "day");
  if (seconds <= 30 * 24 * 60 * 60) return plural(Math.round(seconds / (7 * 86400)), "week");
  const dayMonth = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? dayMonth : `${dayMonth} ${date.getFullYear()}`;
}

/** 999 → "999", 1234 → "1.2k", 3_400_000 → "3.4m". Empty for 0 or a missing number. */
export function formatNumber(n: number | null | undefined): string {
  if (!n) return "";
  if (n < 1e3) return String(n);
  if (n < 1e6) return `${(n / 1e3).toFixed(1)}k`;
  return `${(n / 1e6).toFixed(1)}m`;
}

/** Bytes as "12.0 B", "1.5 KB", "3.2 MB". Empty for a missing size. */
export function formatSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "";
  let b = bytes;
  for (const unit of ["", "K", "M", "G"]) {
    if (b < 1024) return `${b.toFixed(1)} ${unit}B`;
    b /= 1024;
  }
  return `${b.toFixed(1)} TB`;
}

/** "1 repo", "3 repos". */
export function countLabel(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
