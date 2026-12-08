// Tinycast is the primary host, but the extension also runs in Raycast; where they differ, each gets what it
// supports (SPEC, "Hosts"). Tinycast's support folder is `…/com.abueammar.tinycast/extension-support/<name>`.

import { environment, Keyboard } from "@raycast/api";

export const isTinycast = environment.supportPath.includes("com.abueammar.tinycast");

/** ⌘↵ on every second action: Tinycast doesn't assign it implicitly; in Raycast it restates the default. */
export const SECOND_ACTION: Keyboard.Shortcut = { modifiers: ["cmd"], key: "return" };

/** The other shortcuts used, all probed in Tinycast (RESEARCH §3). Every Open in Browser / Open on GitHub action uses openInBrowser (⌘O). */
export const SHORTCUTS = {
  openInBrowser: { modifiers: ["cmd"], key: "o" },
  openOnGitHub: { modifiers: ["cmd", "shift"], key: "o" },
  copyName: { modifiers: ["cmd", "shift"], key: "c" },
  refresh: { modifiers: ["cmd"], key: "r" },
  showDetails: { modifiers: ["cmd"], key: "d" },
  removeVisited: { modifiers: ["ctrl"], key: "x" },
} satisfies Record<string, Keyboard.Shortcut>;
