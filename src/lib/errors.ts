// Failure toasts. A 401 or a missing scope gets an Open Preferences action (SPEC, "Error handling").

import { openExtensionPreferences, showToast, Toast } from "@raycast/api";
import { GitHubError } from "../api/client";

export function isAuthError(e: unknown): boolean {
  return e instanceof GitHubError && e.isAuth;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

export async function showFailure(e: unknown, title = "GitHub request failed"): Promise<void> {
  const auth = isAuthError(e);
  await showToast({
    style: Toast.Style.Failure,
    title: auth ? "Check your GitHub token" : title,
    message: errorMessage(e),
    primaryAction: auth
      ? {
          title: "Open Preferences",
          onAction: (toast) => {
            toast.hide();
            openExtensionPreferences();
          },
        }
      : undefined,
  });
}
