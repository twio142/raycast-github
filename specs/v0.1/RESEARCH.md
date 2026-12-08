# Research

Evidence behind [SPEC.md](SPEC.md). Gathered on 2026-12-07 from the Alfred workflow in `../alfred-github`, the official [Raycast GitHub extension](https://github.com/raycast/extensions/tree/main/extensions/github) (`main` as of 2026-12-07), the shared migration notes in `../alfred-to-tinycast/RESEARCH.md`, and the specs of the sibling ports (`../raycast-{airtable,fahrplan,media-search,messages,pocketcasts,xlate}`).

Tags follow the migration notes: **[verified]** observed, **[docs]** documented, **[source]** read in source, **[open]** unanswered.

## 1. The Alfred workflow (`../alfred-github`)

### Features

One keyword (`gh`, configurable) drives a single script filter; a second keyword (`|gh`) opens configuration.

**Main menu** (`interface.js` `mainMenu`):

- Empty query: a **My Resources** item (autocompletes to `.`) and four search entries.
- Typed query: **related repos** first (my repos, starred, watching, and the repos of my open issues and PRs), merged, deduplicated by id, sorted by `updatedAt` descending, then filtered locally against the query. After them the four search entries, still visible.
- Search entries: **Search Repositories**, **Search Users**, **Search Issues**, **Search Topics**. ↵ runs the search with the typed query; ⌘ opens the same search on github.com. They are invalid (do nothing) on an empty query.
- Local filter (`workflow.js` `filter`): an item matches if any space-separated word of its match string starts with the query. A repo's match string is `matchStr(nameWithOwner)`: the full string plus its parts split on non-alphanumerics, lowercased (`raycast/extensions` matches `ray`, `ext`, `raycast/ext`).

**My Resources** (query starting with `.`, filtered by the rest; `myMenu`). ⇧ on most items opens the matching github.com page instead.

| Item | ↵ does |
| --- | --- |
| My Repos | list of viewer's repos (all pages, `UPDATED_AT` desc) |
| My Starred Repos | starred repos (all pages, `STARRED_AT` desc) |
| My Lists | star lists; ↵ on a list shows its repos |
| My Watching Repos | watched repos (all pages) |
| My Gists | viewer's gists (REST) |
| My Starred Gists | starred gists (REST) |
| My Following Users | users the viewer follows |
| My Issues | open issues the viewer is subscribed to (`filterBy: {viewerSubscribed: true}`) |
| My Pull Requests | viewer's open PRs |
| My Notifications | unread notifications (REST) |
| My Projects | viewer's Projects (v2) |
| My Codespaces | viewer's codespaces (REST) |
| My Profile / My Settings / My Tokens | open the page |
| My Keys | copy `<baseUrl>/<login>.keys` (public SSH keys) to the clipboard; ⇧ opens the keys settings page |
| New Repository | switches the query into a repository name prompt (below) |

**Result items** (`formatOutput`, dispatched by node-id prefix `R_`, `U_`, `O_`, `G_`, `UL_`, `I_`, `PR_`, `RE_`, `RA_`, `PVT_`, or by shape for REST data):

- **Repo:** title `owner/name` plus ★/👁 glyphs if starred/watched; subtitle language · ★ count · updated · `⑂ parent`. Icon varies for private / starred. ↵ open, ⌘ **repo menu**, ⌥ description. Copy (⌘C) gives the repo name.
- **User / Org:** `login (name)`, verified and following glyphs; subtitle follower and repo counts. ↵ open, ⌘ **user menu**, ⌥ bio.
- **Issue / PR:** check-status glyph (PRs), title, subscribed glyph; subtitle `owner/name #n` · updated · comment count. Icon by type and state (open, closed, merged). ↵ open, ⌥ shows `bodyText`.
- **Gist:** `owner/first-file-name`, lock if secret; subtitle file count · updated. ↵ open, ⌘ copy raw URL(s) of every file.
- **List:** name, lock if private; subtitle repo count. ↵ shows the list's repos.
- **Release:** name, tag if different, 🚧 if prerelease; subtitle published · asset count. ↵ shows assets (only if any), ⇧ open.
- **Asset:** name; subtitle download count · size. ↵ opens the download URL.
- **Tree entry:** path; subtitle size. ↵ on a file opens its raw URL; on a folder, autocompletes `path/` so typing continues inside it.
- **Notification:** title; subtitle `repo #tag` · updated; icon by type and state. ↵ open, ⌘ mark as read, ⌥ unsubscribe from the thread.
- **Topic:** display name; subtitle short description. ↵ opens `/topics/<name>`.
- **Codespace:** `repo · ⑂ branch`; subtitle state, last used. ↵ open, ⌘ open repo, ⌥ open in VS Code (`/codespaces/<name>?editor=vscode`).
- **Project:** title, subtitle short description, private icon. ↵ open, ⌘ shows updated date.

**Repo menu** (`#repoMenu`):

1. Header `owner/name`: ↵ open, ⌘ wiki (if enabled), ⌥ homepage (if set), ⇧ copy SSH URL, ⌃ open in VS Code (`code --folder-uri vscode-vfs://github/owner/name`).
2. Owner → user menu.
3. **Issues** with open count → issue search with prefix `repo:owner/name state:open type:issue`; typing narrows it. ⌘ open in browser. Hidden when the count is 0.
4. **Pull Requests** with open count → same with `type:pr`. Hidden at 0.
5. **Releases** → last 10 releases. Hidden at 0.
6. **Tree** → every path on the default branch (recursive).
7. Unless the viewer owns it: **Star/Unstar**, **Watch/Unwatch**, **Fork** (⌘ open fork page, ⌥ fork with all branches). After forking, the fork's repo menu is shown.
8. If a fork: the parent repo → its repo menu.

Counts (open issues, open PRs, releases) are left out of list queries because they are slow ("several seconds for a page of popular repos", `graphql.js:208`); the menu fetches them per repo (`REPO_DETAILS`) and reruns itself up to 10 times at 0.5 s until they arrive.

**User menu:** header (↵ open, ⌘ website), **Repositories** → repo search with prefix `user:<login>` or `org:<login>`, **Follow/Unfollow** (hidden for the viewer).

**New Repository:** the query becomes the name, validated live (`^[\w\-.]{1,100}$`, no leading/trailing `.`/`-`, no `--`) and checked against My Repos for duplicates. ↵ creates public, ⌘ private, ⇧ opens `github.com/new?name=…`. The new repo's menu is shown after.

**Write actions** (star, watch, follow, mark read, unsubscribe) post a macOS notification and then force-refresh every "my resources" list.

**Configuration** (`|gh`): set or delete the personal access token (subtitle shows only the token prefix, e.g. `ghp_***`), clear the cache. With the `enterprise` user config: set/delete Enterprise URL and Gist URL.

**Navigation:** a `menu_path` stack in a workflow variable, plus a **Go Back** item on every nested screen.

### How it works

- **API:** GraphQL for nearly everything (`graphql.js`), REST for notifications, gists, topics, codespaces, fork, the git tree and public keys (`github.js`). Every request sends `X-Github-Next-Global-ID: 1` so node ids use the new format (`R_…`), which the UI relies on for type dispatch.
- **Search:** one GraphQL `search(query, type, first: 12)` for repos, users and issues (issues and PRs together). No pagination.
- **Paging:** "my" lists fetch every page (`multiPages`) with `first: 100` (repos, stars, watching, following) or `50` (issues, PRs, projects). A 502/504 retries with half the page size.
- **Tree:** GraphQL gets the default branch's tree oid, then REST `GET /repos/{repo}/git/trees/{oid}?recursive=true`. URLs are built as `<repo url>/<blob|tree>/<branch>/<path>`.
- **Notifications** (since `b8c8207`, 2026-12-07; before that, 1 to 3 REST calls per notification): `GET /notifications` (unread only, all pages), then `#getNotifications` in `github.js`:
    - **Web URL derived locally** from `subject.url` and `repository.html_url`: `…/issues/N` → `<repo>/issues/N`, `…/pulls/N` → `<repo>/pull/N`, `…/commits/SHA` → `<repo>/commit/SHA`, Discussion → `<repo>/discussions`, anything else → the repo page. If `latest_comment_url` differs from `subject.url` and is an issue comment, append `#issuecomment-<id>`; a PR review comment, `#discussion_r<id>`. The number goes in `tag`.
    - **Issue/PR state in one GraphQL query per 50 items**, with aliases `n<j>: repository(owner, name) { issueOrPullRequest(number) { … on Issue { issueState: state } … on PullRequest { prState: state } } }`. Partial errors (a deleted or inaccessible repo) still use the returned `data`; such items keep `state` unset and get the generic type icon.
    - **Releases:** one REST call each to the subject URL for `html_url` and `tag_name`; on failure the link stays `<repo>/releases`.
    - **Reuse:** the previous cached result is passed in; a thread whose `thread_id@updated_at` matches a fully resolved previous entry is reused without any call. Unresolved entries are retried.
- **Cache:** SQLite (`better-sqlite3`) table keyed by action + sorted options JSON. Fresh for 10 minutes; a stale row is returned at once and refreshed by a detached child process. Each run also starts a background refresh of 11 "my resources" lists (guarded by a pid file). Rows older than a day are purged after each action.
- **Auth:** the token lives in the same SQLite file (`configs` table).

### Things not to carry over

Fixed in the workflow on 2026-12-07 (`1ca2d71`, `b8c8207`), listed so the port doesn't reintroduce them: the Enterprise flag compared with a number (`=== 1`) in `cache.js`; the fork result's `issues: { count }` instead of `totalCount`; New Repository's "open in browser" hardcoding `https://github.com`; 1 to 3 REST calls per notification.

Still in the workflow:

- `github.js` writes each call's options into the shared static request templates (`ACTION[1][key] = …`). Harmless with one process per keystroke; in a long-lived runtime values leak into the next call.
- The repo menu's search prefixes contain a stray comma: `state:open, type:issue`.
- `MY_LISTS` fetches only the first 50 lists and the first 50 repos of each, reusing the lists' `$cursor` for the items; lists with more than 50 repos are cut off.
- Unused queries: `USER_REPOS`, `REPO_ISSUES`, `REPO_PRS`.
- The token link in the README requests `repo, read:org, read:enterprise, gist, notifications, user, codespace` but no `read:project`, which Projects (v2) queries need. [open: verify]
- Alfred-only mechanisms with no equivalent needed: `menu_path`, Go Back items, reruns for pending counts, pid files, detached refreshers, `terminal-notifier`, web Quick Look (`quicklookurl`; Tinycast has none).

## 2. Official Raycast GitHub extension

- **Commands:** 25, one per resource: search repos / issues / PRs / discussions; My PRs, Issues, Latest Repos, Starred, Packages, Projects, Discussions; Notifications; four menu-bar commands; create issue / PR / branch / release / repo; workflow runs and dispatch; download as ZIP. Plus AI tools. [source]
- **Auth:** `OAuthService.github` from `@raycast/utils`, with an optional `personalAccessToken` preference that bypasses OAuth. GraphQL through a generated SDK (`graphql-request` + codegen), REST through `@octokit/rest`. No Enterprise. [source]
- **Data:** `useCachedPromise` with pagination for searches; `useCachedState` for small persisted state. [source]
- **Recently Visited** (`helpers/repository.ts` `useHistory`): `useCachedState("history")`, i.e. stored in `Cache`. Visiting moves a repo to the front, capped at 25. Filtered by a substring match on `nameWithOwner`. Star changes are written back into the history entry; a "Remove from Recently Visited" action deletes one. In search, visited repos that also appear in results are shown in their own section above the results. "Visited" means any action that opens or pushes something for that repo. [source]
- **Repo actions:** open in browser, web IDE submenu, clone and open, clone with options, download ZIP, clone in VS Code (`vscode://vscode.git/clone?url=…`), star/unstar (⌘⇧P via `Keyboard.Shortcut.Common.Pin`), pushed views (README, Issues, PRs, Releases, Discussions), browser links (PRs, Issues, Wiki, Projects, Discussions), copy URL / clone command / `owner/name` / name / owner, sort. Star updates the list optimistically through `mutate`. [source]
- **Issue/PR detail:** shows only the opening post, not the replies (per the user).

Taken from it for v0.1: Recently Visited, an issue/PR detail pane (extended to all replies), optimistic `mutate` after writes.

## 3. Tinycast

Everything in `../alfred-to-tinycast/RESEARCH.md` applies. Points that matter here:

- **`@raycast/utils` is supported** (updated in the migration notes on 2026-12-07): Tinycast's docs say `OAuthService` runs unchanged and the `node-fetch` inside `@raycast/utils` works through the `http.request` shim. [source] Not yet exercised in one of our builds. [open]
- **`Cache`** is part of `@raycast/api`. In Tinycast an extension's `LocalStorage`, `Cache`, preferences and OAuth tokens share one file, `extension-data/<name>.json`. Raycast's `Cache` evicts least recently used entries past 10 MB. [source, docs] Cached data must be slimmed.
- **No native modules:** `better-sqlite3` cannot run in JavaScriptCore.
- **One foreground command at a time; nothing survives in memory.** A background refresh only runs while the command is open; closing it discards an unfinished refresh.
- **Detail Markdown** is Tinycast's own line parser: no hard line breaks inside a paragraph, raw HTML shown literally, images only when alone on their own line with an `http(s)`/`data` URL, nested lists flattened, task lists as literal `[ ]`, headings up to level 4. [verified]
- **`List` `onSelectionChange` fires only when every item has an `id`.** [verified]
- **`List` `navigationTitle` is not displayed.** [verified]
- **No `help.md`:** setup instructions go in preference descriptions. A missing required preference shows only Tinycast's own one-line message. [verified]
- **Apps opened from the Dock lack the shell `PATH`:** `code --folder-uri …` would need an absolute path; a URL scheme avoids that.

### Probe results (2026-12-07/08)

A throwaway extension (`gh-probe`, `@raycast/api` 2.15.1, `@raycast/utils` 1.19.1, built with `ray build -e dist -o dist`, installed as a folder) with six commands logging to a file under `environment.supportPath`. User observations plus the log. [verified]

- **Bundling:** `ray build` 2.x keeps `@raycast/utils` external and copies it with its dependencies (`node-fetch`, `cross-fetch`, `object-hash`, `dequal`, `stream-json`, …) into `dist/node_modules`. The command files `require` `@raycast/api`, `@raycast/utils`, `react`, `react/jsx-runtime`, `fs`, `path`. Tinycast's folder install loads them fine.
- **`useCachedPromise`:** on relaunch the cached value is in the first render (3 ms after module load) and is replaced by the fresh value when the fetcher returns. With `execute: false` the cached value renders and the fetcher is never called. This makes the freshness-window wrapper work.
- **`useFetch`** (through the bundled `node-fetch` and Tinycast's `http` shim) fetched `https://api.github.com/zen` in about 100 ms.
- **`List` `pagination`: not supported.** With `useCachedPromise`'s paginated form, only page 0 was requested; scrolling to the end never asked for page 1.
- **`searchText` prop: ignored.** An initial `searchText` ("hello") left the bar empty; setting it later from an action didn't change the bar either, even when the `List` was remounted with a new `key`. The extension's state did change (the list filtered by it), so state and bar drift apart; the user's next keystroke reports the bar's own text plus the key. Never set `searchText`; treat the bar as input only.
- **`filtering={false}` + `onSearchTextChange`:** works; every keystroke arrives, and an item that doesn't match the text stays visible.
- **Second action:** the implicit ⌘↵ doesn't fire it. An explicit `shortcut={{ modifiers: ["cmd"], key: "return" }}` does.
- **Shortcuts that reach the extension:** ⌘↵ (explicit), ⌥↵, ⌘O, ⌘⇧O, ⌘⇧C, ⌘⇧S, ⌘D, ⌘R, ⌘⌫, ⌃X.
- **`Cache` size:** slimmed synthetic repos (~590 bytes each in JSON):

  | Repos | Size | `Cache.set` | `get` + `JSON.parse` at launch |
  | --- | --- | --- | --- |
  | 5,000 | 2.9 MB | 37 ms | 4 ms |
  | 20,000 | 11.8 MB | 77 ms | 11 ms |
  | 40,000 | 23.6 MB | 136 ms | 22 ms |

  Opening the command felt instant at every size. A second key written after the big one survived relaunch, and 23.6 MB was still there after relaunch: Tinycast doesn't apply Raycast's 10 MB LRU limit. `Cache.clear()` emptied it.
- **Why** [source]: Tinycast's `ExtensionScreen.swift` builds the list screen from the root's props: `isLoading`, `navigationTitle`, `searchBarPlaceholder`, `onSearchTextChange`, `onSelectionChange`, `selectedItemId`, `searchBarAccessory`, `isShowingDetail`, `actions`, `filtering`. It never reads `searchText` or `pagination`. `searchBarPlaceholder` is read and shown.

## 4. GitHub API notes

- **Comment bodies:** `body` is the Markdown source; `bodyHTML` the rendered HTML. Human comments are mostly plain Markdown. HTML appears in three common cases: pasted images (the editor inserts `<img width=… src=…>`), `<!-- … -->` guidance left from issue/PR templates, and bot comments (`<details>`, `<summary>`, `<table>`, `<br>`, `<sub>`).
- **Line breaks:** GitHub renders a single newline in issue and comment bodies as a line break. Tinycast needs a blank line for that (§3).
- **Notifications** give API URLs (`https://api.github.com/repos/o/r/issues/5`, `…/pulls/5`, `…/commits/SHA`, `…/releases/123`) and `latest_comment_url`. The workflow now derives web URLs from them (§1, How it works).
- **Recursive tree** responses can be truncated for very large repos (`truncated: true`). [docs]

## 5. Open questions

1. ~~Command shape beyond the hub~~: decided 2026-12-07: separate commands, no unified entry command (SPEC, Commands).
2. ~~PR detail: reviews and inline review comments?~~ Decided 2026-12-08: include both (SPEC, Issue and PR detail).
3. ~~VS Code URL~~: `vscode://GitHub.remotehub/open?url=<repo url>`, from the official extension's "VS Code Remote Repositories" entry in `helpers/repository.ts` `WEB_IDES`.
4. ~~`List` `pagination`, controlled `searchText`, `filtering={false}` in Tinycast~~: probed 2026-12-08 (§3): pagination no, `searchText` no, `filtering={false}` yes.
5. ~~Related-repos cache size~~: probed 2026-12-08 (§3): not a concern.
6. ~~Token type and scopes~~: decided 2026-12-08: classic token; `codespace`, `copilot`, `gist`, `notifications`, `project`, `read:enterprise`, `read:org`, `repo`, `user`, `workflow`.
7. ~~Icons~~: decided 2026-12-08: Raycast built-in `Icon`s.
8. ~~Is `searchBarPlaceholder` shown in Tinycast?~~ Yes (confirmed by the user): `ExtensionScreen.swift` reads it [source]. It never reads `searchText` or `pagination`, which explains the probe results.

## Sources

- `../alfred-github` (`src/interface.js`, `cache.js`, `github.js`, `graphql.js`, `utils.js`, `workflow.js`, `info.plist`)
- [raycast/extensions `extensions/github`](https://github.com/raycast/extensions/tree/main/extensions/github): `package.json`, `src/api/githubClient.ts`, `src/search-repositories.tsx`, `src/components/RepositoryActions.tsx`, `src/components/RepositoryListItem.tsx`, `src/helpers/repository.ts`
- `../alfred-to-tinycast/RESEARCH.md`
- [Tinycast `docs/features/extensions.md`](https://github.com/abue-ammar/tinycast/blob/main/docs/features/extensions.md)
