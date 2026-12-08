// Every base URL in one place, so GitHub Enterprise (v0.2) only has to change this module.

export const API_URL = "https://api.github.com";
export const GRAPHQL_URL = `${API_URL}/graphql`;
export const WEB_URL = "https://github.com";
export const GIST_URL = "https://gist.github.com";

export const TOKEN_SCOPES = [
  "codespace",
  "copilot",
  "gist",
  "notifications",
  "project",
  "read:enterprise",
  "read:org",
  "repo",
  "user",
  "workflow",
];

export const web = (path = "") => `${WEB_URL}${path.startsWith("/") || !path ? path : `/${path}`}`;

export type WebSearchType = "repositories" | "users" | "issues" | "topics";

export function webSearchUrl(query: string, type: WebSearchType): string {
  return `${WEB_URL}/search?q=${encodeURIComponent(query)}&type=${type}`;
}

export const profileUrl = (login: string) => web(`/${login}`);
export const avatarUrl = (login: string) => web(`/${login}.png?size=64`);
export const publicKeysUrl = (login: string) => web(`/${login}.keys`);
export const newRepoUrl = (name: string) => web(`/new${name ? `?name=${encodeURIComponent(name)}` : ""}`);
export const topicUrl = (name: string) => web(`/topics/${name}`);
export const codespaceVSCodeUrl = (name: string) => web(`/codespaces/${name}?editor=vscode`);
export const gistsUrl = (login: string, starred = false) => `${GIST_URL}/${login}${starred ? "/starred" : ""}`;
/** Opens the repo in VS Code through the Remote Repositories extension, without cloning. */
export const vscodeRepoUrl = (repoUrl: string) => `vscode://GitHub.remotehub/open?url=${repoUrl}`;
