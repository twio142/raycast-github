import { describe, expect, it } from "vitest";
import { countLabel, formatNumber, formatRelative, formatSize } from "../src/lib/format";

const now = new Date(2026, 5, 15, 12, 0, 0); // 15 Jun 2026, local time
const ago = (ms: number) => new Date(now.getTime() - ms);
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("formatRelative", () => {
  it("says just now up to 15 minutes", () => {
    expect(formatRelative(ago(0), now)).toBe("just now");
    expect(formatRelative(ago(15 * MIN), now)).toBe("just now");
  });
  it("counts minutes, hours, days and weeks", () => {
    expect(formatRelative(ago(20 * MIN), now)).toBe("20 minutes ago");
    expect(formatRelative(ago(HOUR), now)).toBe("1 hour ago");
    expect(formatRelative(ago(3 * HOUR), now)).toBe("3 hours ago");
    expect(formatRelative(ago(DAY), now)).toBe("1 day ago");
    expect(formatRelative(ago(7 * DAY), now)).toBe("7 days ago");
    expect(formatRelative(ago(14 * DAY), now)).toBe("2 weeks ago");
  });
  it("shows day and month within the year, and the year before that", () => {
    expect(formatRelative(new Date(2026, 2, 4, 9), now)).toBe("4 Mar");
    expect(formatRelative(new Date(2025, 2, 4, 9), now)).toBe("4 Mar 2025");
  });
  it("accepts ISO strings and ignores missing or invalid dates", () => {
    expect(formatRelative(ago(3 * HOUR).toISOString(), now)).toBe("3 hours ago");
    expect(formatRelative(undefined, now)).toBe("");
    expect(formatRelative("not a date", now)).toBe("");
  });
});

describe("formatNumber", () => {
  it("uses the short form", () => {
    expect(formatNumber(0)).toBe("");
    expect(formatNumber(undefined)).toBe("");
    expect(formatNumber(999)).toBe("999");
    expect(formatNumber(1234)).toBe("1.2k");
    expect(formatNumber(3_400_000)).toBe("3.4m");
  });
});

describe("formatSize", () => {
  it("scales by 1024", () => {
    expect(formatSize(12)).toBe("12.0 B");
    expect(formatSize(1536)).toBe("1.5 KB");
    expect(formatSize(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatSize(undefined)).toBe("");
  });
});

describe("countLabel", () => {
  it("pluralises", () => {
    expect(countLabel(1, "repo")).toBe("1 repo");
    expect(countLabel(0, "repo")).toBe("0 repos");
    expect(countLabel(3, "repo")).toBe("3 repos");
  });
});
