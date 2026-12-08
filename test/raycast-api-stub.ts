// Minimal stand-in for @raycast/api in tests: only what src/lib and src/api touch at import time or in tested code.

import os from "node:os";
import path from "node:path";

export const environment = {
  supportPath: path.join(os.tmpdir(), "gh-hub-test-support"),
};

export class Cache {
  private store = new Map<string, string>();
  get(key: string) {
    return this.store.get(key);
  }
  has(key: string) {
    return this.store.has(key);
  }
  set(key: string, value: string) {
    this.store.set(key, value);
  }
  remove(key: string) {
    return this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
  subscribe() {
    return () => {};
  }
}

export const Toast = {
  Style: { Success: "SUCCESS", Failure: "FAILURE", Animated: "ANIMATED" },
};

export async function showToast() {
  return { style: "", title: "", hide() {} };
}

export async function openExtensionPreferences(): Promise<void> {}

export function getPreferenceValues() {
  return { personalAccessToken: "test-token" };
}
