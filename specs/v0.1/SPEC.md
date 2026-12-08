# Raycast GitHub: Specification

A Raycast extension for searching GitHub and managing the viewer's own resources, ported from the Alfred workflow in `../alfred-github`. It keeps every feature of the workflow and its interaction flow; the workflow's internals are a reference, not a blueprint. A few ideas come from the official [Raycast GitHub extension](https://github.com/raycast/extensions/tree/main/extensions/github). The primary host is **Tinycast**, so every feature must work there.

Evidence and open questions behind these decisions are in [RESEARCH.md](RESEARCH.md).

## Goals

- A Search Repositories command where typing matches the viewer's related repos instantly, and a "Search GitHub" item runs the full search for the same text.
- Every feature of the Alfred workflow: every My Resources list as its own command, repo and user menus, releases and assets, the file tree, notifications, gists, lists, projects, codespaces, topics, star / watch / follow / fork, creating a repository, copying public keys.
- From the official extension: **Recently Visited** repos, and an **issue/PR detail view** that shows the opening post **and every reply**.
- Feel instant: cached data first, refreshed in the background.

## Non-goals

- GitHub Enterprise (base URL, gist URL). Planned for v0.2; keep the base URLs in one module so it's a small change.
- Showing READMEs.
- Menu-bar commands.
- OAuth sign-in.
- Features the Alfred workflow doesn't have and that aren't listed in Goals (clone, download ZIP, discussions, workflow runs, packages, creating issues/PRs/branches/releases).
- Sharing a token or cache with the Alfred workflow.

## Platform rules

Tinycast runs extensions in JavaScriptCore, one foreground command at a time, discarding the engine on exit.

- TypeScript + React with `@raycast/api` and `@raycast/utils`. Don't use `executeSQL` from `@raycast/utils`.
- Use only APIs Tinycast lists as supported. Don't use `AI`, `BrowserExtension`, `WindowManagement`, `net`, `tls` or streaming responses.
- No in-memory state is expected to survive between runs; persist to `Cache`.
- Other dependencies must bundle with `esbuild --platform=neutral` (`@raycast/utils` is exempt; see the migration notes). No Octokit unless it earns its place; plain `fetch` is the default.
- Call external programs by absolute path or not at all; prefer URL schemes.

## Hosts

Tinycast is the primary host, but the extension may be used in Raycast too, so where the two differ it uses what each host supports. `lib/host.ts` exports `isTinycast = environment.supportPath.includes("com.abueammar.tinycast")` (Tinycast's support folder, seen in the probe; RESEARCH §3).

| Feature | Raycast | Tinycast |
| --- | --- | --- |
| Seed text (Search results) | controlled `searchText`, bar pre-filled | placeholder + section title, typed text appended |
| More results | `List` `pagination` (loads on scroll) | **Load More Results** item |

Each row uses one mechanism per host, never both, so no behaviour is duplicated.

## Preferences

| Name | Type | Required | Notes |
| --- | --- | --- | --- |
| `personalAccessToken` | `password` | yes | Classic token. The description lists the scopes and links to `https://github.com/settings/tokens/new?description=Raycast%20GitHub&scopes=codespace,copilot,gist,notifications,project,read:enterprise,read:org,repo,user,workflow` (no `help.md` in Tinycast). |

Token (decided 2026-12-08): a **classic** personal access token with the scopes `codespace`, `copilot`, `gist`, `notifications`, `project`, `read:enterprise`, `read:org`, `repo`, `user`, `workflow`. Fine-grained tokens are not supported.

On a `401`, or a missing scope reported by GitHub, show a failure toast with an **Open Preferences** action (`openExtensionPreferences`).

## GitHub API

`src/api/client.ts` wraps `fetch`:

- Base URLs: `https://api.github.com` (REST and `/graphql`), `https://github.com`, `https://gist.github.com`, all from one module (Enterprise in v0.2).
- Headers: `Authorization: bearer <token>`, `X-Github-Next-Global-ID: 1` (new-format node ids, which item rendering dispatches on), `Accept: application/vnd.github+json` for REST.
- GraphQL: a `502`/`504` on a query with a `first` variable retries with half the page size, down to 1.
- REST pagination by the `Link` header.
- Every call builds its variables fresh. No shared mutable templates (RESEARCH §1, "Things not to carry over").
- Plain query strings in `src/api/queries.ts`, with the same fragments as the workflow (`queryRepo`, `queryUser`, `queryOrg`, `queryIssue`, `queryPR`), minus `bodyText` in list queries: bodies are fetched for the detail view only.

Reads:

| Name | Source | Notes |
| --- | --- | --- |
| `me` | GraphQL `viewer` | login, name, id, avatarUrl |
| `myRepos` | `viewer.repositories` | all pages, 100, `UPDATED_AT` desc |
| `myStars` | `viewer.starredRepositories` | all pages, 100, `STARRED_AT` desc |
| `myWatching` | `viewer.watching` | all pages, 100 |
| `myLists` | `viewer.lists` | all pages of lists; items fetched when a list is opened, all pages (fixes the 50-item cut-off) |
| `myFollowing` | `viewer.following` | all pages, 100 |
| `myIssues` | `viewer.issues(filterBy: {viewerSubscribed: true, states: $states})` | all pages, 50; `$states` from the state filter (`[OPEN]`, `[CLOSED]`, or both for All) |
| `myPRs` | `viewer.pullRequests(states: $states)` | all pages, 50; `$states` from the state filter (`[OPEN]`, `[MERGED]`, `[CLOSED]`, or all three for All) |
| `myProjects` | `viewer.projectsV2` | all pages, 50 |
| `myGists`, `myStarredGists` | REST `/gists`, `/gists/starred` | all pages |
| `myCodespaces` | REST `/user/codespaces` | all pages |
| `notifications` | REST `/notifications` (unread), or `/notifications?all=true` (All mode) | see Notifications |
| `search` | GraphQL `search(type: REPOSITORY / USER / ISSUE)` | 20 per page |
| `searchTopics` | REST `/search/topics` | 20 |
| `repoDetails` | `node(id)` on Repository | open issues, open PRs, releases counts |
| `releases` | `repository.releases` | latest 10, `CREATED_AT` desc |
| `releaseAssets` | `node(id)` on Release | first 50 |
| `tree` | GraphQL default-branch tree oid → REST `git/trees/{oid}?recursive=true` | if `truncated`, show a warning item |
| `nodes` | GraphQL `nodes(ids)` | repo or user by id (menus reached by id, list items) |
| `thread` | issue/PR body + all comments | see Issue and PR detail |
| `publicKeys` | `https://github.com/<login>.keys` | plain text |

Writes: `addStar` / `removeStar`, `updateSubscription`, `followUser` / `unfollowUser` / `followOrganization` / `unfollowOrganization`, `createRepository`, REST `POST /repos/{o}/{r}/forks` (`default_branch_only` true or false), REST `PATCH /notifications/threads/{id}` (mark read), REST `DELETE /notifications/threads/{id}/subscription` (unsubscribe).

## Storage and caching

Data is cached with `useCachedPromise` from `@raycast/utils`, which stores in `Cache`: render cached data immediately, revalidate in the background with `isLoading`, replace when it lands. Small state uses `useCachedState`.

| Data | Key | Refreshed |
| --- | --- | --- |
| `me` | `me` | by any command that needs the login, when stale (10 min) |
| Related lists: `myRepos`, `myStars`, `myWatching`, `myIssues`, `myPRs` | one key each | when Search Repositories opens, if stale (10 min); also after writes that change them |
| My Issues / My Pull Requests in other states | `myIssues:closed`, `myIssues:all`; `myPRs:merged`, `myPRs:closed`, `myPRs:all` (Open is the plain `myIssues` / `myPRs` above) | when opened with that state, if stale (10 min) |
| `notifications` | `notifications` (Unread), `notifications:all` (All) | when opened in that mode, if stale (**3 min**) |
| Other My lists | one key each | when opened, if stale (10 min) |
| Searches | query text + type (the state qualifier is part of the query, so each state has its own key) | when run, if stale (10 min) |
| `repoDetails` | repo id | when a repo menu opens, if stale (10 min) |
| `releases`, `releaseAssets`, `tree` | repo / release id | when opened, if stale (10 min) |
| `thread` | issue/PR id + its `updatedAt` | when its detail view opens (below) |
| Recently Visited | `recently-visited` (`useCachedState`) | on each visit |

Rules:

- **Slim before caching.** Store only the fields the UI uses. List queries omit bodies. Issues/PRs keep only `nameWithOwner`, `id`, `url`, `updatedAt` and the other `queryRepo` fields needed to show their repository as a related repo.
- **Size is not a concern** (probed 2026-12-08, RESEARCH §3): a slimmed repo is about 590 bytes; 40,000 of them (23.6 MB) load and parse in 22 ms at launch, and Tinycast keeps them past Raycast's 10 MB `Cache` limit. A heavy account (a few thousand repos across the related lists) is a few MB. Everything stays in `Cache`.
- **Freshness window** (decided 2026-12-07): cached data is always shown at once; it is refetched in the background only if it is older than **10 minutes**, or **3 minutes** for notifications. Anything with no cache entry is fetched immediately. Opening a command again within the window costs no requests. `useCachedPromise` revalidates on every mount by default, so wrap it in a small hook (`lib/hooks.ts`) that stores `fetchedAt` next to the data and passes `execute: false` while it is fresh.
- **Refresh** (⌘R) on every list forces a refetch regardless of age.
- The window does not apply to `thread` (keyed by `updatedAt`) or Recently Visited (local only).
- **Clear Cache** is an item in More (see Commands).
- **Writes** update the cached data optimistically (`mutate` with `optimisticUpdate`) and revalidate the affected lists: star → `myStars`; watch → `myWatching`; follow → `myFollowing`; fork / create → `myRepos`; issue/PR subscription → every `myIssues` key (all states); mark read / unsubscribe → both notification keys (`notifications`, `notifications:all`). Mark as Read patches both caches at once: the thread leaves the Unread list and turns read in the All list. Recently Visited entries get the new star/watch state too.

## Commands

Decided 2026-12-07: separate commands, no unified entry command. The workflow's main menu and My Resources menu are replaced by the commands below; the user sets aliases and hotkeys in Raycast/Tinycast.

| Command | Mode | Opens | Argument |
| --- | --- | --- | --- |
| Search Repositories | view | related repos + GitHub repo search (below) | optional `query` |
| Search Users | view | search results, `USER` | optional `query` |
| Search Issues | view | search results, `ISSUE` (issues and PRs) | optional `query` |
| Search Topics | view | search results, topics | optional `query` |
| My Repositories | view | My Repos | |
| My Starred Repositories | view | My Starred Repos | |
| My Lists | view | My Lists | |
| My Watching Repositories | view | My Watching Repos | |
| My Gists | view | My Gists | |
| My Starred Gists | view | My Starred Gists | |
| My Following | view | My Following Users | |
| My Issues | view | My Issues | |
| My Pull Requests | view | My Pull Requests | |
| My Notifications | view | Notifications | |
| My Projects | view | My Projects | |
| My Codespaces | view | My Codespaces | |
| New Repository | view | New Repository | optional `name` |
| More | view | a list of the rarely used one-shot actions (below) | |

Every My list has an **Open on GitHub** action on all its items (⌘⇧O) for the list's own github.com page (the workflow's ⇧ on My Resources items). Lists use built-in filtering with `keywords` from the match string.

**More** (decided 2026-12-08) folds what doesn't earn a launcher entry into one list with built-in filtering: **My Profile**, **My Settings**, **My Tokens** (↵ opens the page), **Copy Public Keys** (↵ copies `<login>.keys` with a HUD; ⌘O opens the SSH keys settings page) and **Clear Cache** (↵ after a `confirmAlert`). The manifest gives the command the keywords `profile`, `settings`, `tokens`, `keys`, `ssh`, `cache`, so typing any of them in the launcher finds it. Commands have no manifest `subtitle` (the launcher already shows the extension name).

### Search Repositories

Carries the workflow's best feature: typing matches the viewer's related repos instantly, and a "Search" item runs the full GitHub search for the same text. `List` with `filtering={false}`, `onSearchTextChange`, and its own filtering, because the Search item must stay visible whatever is typed.

**Empty search text:** section **Recently Visited**.

**Typed text:**

1. Section **Recently Visited**: visited repos that match.
2. Section **Related Repositories**: the union of `myRepos`, `myStars`, `myWatching` and the repos of `myIssues` and `myPRs`, deduplicated by id, without the ones already under Recently Visited, sorted by `updatedAt` desc, filtered.
3. **Search GitHub for "…"**: ↵ pushes the repo search results for the text; ⌘O opens the same search on github.com.

Launched with a `query` argument, that text is the seed (see Seed text below).

**Matching** (same as the workflow): a repo matches when any word of its match string starts with the lowercased query. The match string is `nameWithOwner` plus its parts split on non-alphanumerics (`raycast/extensions` matches `ray`, `ext`, `raycast/ext`).

### Search Users, Search Issues, Search Topics

Server-side search as you type (throttled), starting from the `query` argument if given. An **Open Search on GitHub** action (⌘⇧O) on every item opens the same search on github.com. Search Issues has a state dropdown (see Filters).

### Search results

Used by the three search commands, by "Search GitHub for …", and by scoped searches (repo menu Issues/PRs, user menu Repositories). Typing re-runs the search (throttled).

**Scope prefix.** A scoped search's `repo:o/r is:issue is:open` or `user:login` is fixed in both hosts: shown as the section title, never in the bar, prepended to the query. In issue/PR searches the `is:open` / `is:closed` / `is:merged` part is not hard-coded: it comes from the state dropdown (see Filters) and is appended to the scope (`repo:o/r is:issue`, `repo:o/r is:pr`), so the section title always shows the chosen state; All adds no qualifier. In the unscoped Search Issues the qualifier alone is the fixed prefix (section title `is:closed`, say), and it is not searched on its own: with nothing typed and no seed the view shows its empty state.

**Seed text** (decided 2026-12-08): text handed to a view, i.e. a command's `query` argument or the text behind "Search GitHub for …".

- **Tinycast** ignores the `searchText` prop (RESEARCH §3), so the seed is shown as the section title and as `searchBarPlaceholder`, and the query is prefix + seed + whatever is typed. An empty bar searches the seed alone. To search for something else entirely, go back (or relaunch the command). No `searchText` prop is passed.
- **Raycast:** `searchText` is controlled and starts as the seed, so the bar is pre-filled and can be edited freely; the query is prefix + bar text.
- **Why not pass `searchText` in Tinycast too:** it isn't a clean no-op. The extension's state would hold the seed while the bar stays empty, and the first keystroke reports only the bar's text (probe: state `src/lib/`, next keystroke `libl`), so the seed would be silently dropped as soon as the user types, i.e. replaced instead of added to.

**Paging:** 20 results per page. Raycast: `useCachedPromise`'s `pagination` passed to `List`, loading on scroll. Tinycast ignores `pagination` (it never asks for page 2), so there the last item, while `hasNextPage` is true, is **Load More Results**, which fetches the next page and appends it. Both call the same loader, which ignores a request for a cursor already loading.

### Filters

Decided 2026-12-08: some lists have a `List` `searchBarAccessory` dropdown (`List.Dropdown` with `List.Dropdown.Item`s, no sections) that picks what the list loads. No keyboard shortcut (Tinycast opens it with ⌘P on its own).

| List | Choices (in order) | Default |
| --- | --- | --- |
| My Notifications | Unread · All | Unread |
| My Issues | Open · Closed · All | Open |
| My Pull Requests | Open · Merged · Closed · All | Open |
| Search Issues | Open · Closed · Merged · All | All (no qualifier) |
| Repo menu → Issues (scoped search) | Open · Closed · All | Open |
| Repo menu → Pull Requests (scoped search) | Open · Merged · Closed · All | Open |

- **My Issues / My Pull Requests:** the choice sets the GraphQL `states` (see Reads). Each state is cached under its own key (see Storage and caching) with the usual 10-minute window. Search Repositories' related repos keep using the Open lists (`myIssues`, `myPRs`) only, whatever is chosen here.
- **Issue/PR searches:** the choice sets the `is:` qualifier of the fixed prefix (see Search results). In a search, Closed means `is:closed`, which on GitHub also matches merged PRs (unlike My Pull Requests' Closed, which is GraphQL `CLOSED`, i.e. closed without merging).
- **My Notifications:** see Notifications.
- **Kept only while the command runs** (decided 2026-12-08), per list (the repo menu's choice is shared by all repos): held in memory (`useSessionFilter` in `lib/hooks.ts`), so moving between views in one run keeps it, and the next launch starts from the default. Nothing is written to disk, in either host. The dropdown is controlled (`value` from that memory, `onChange` updates it).
- **Why not `storeValue`:** it persists the choice across launches, which is not wanted. With a `value` prop Tinycast neither seeds nor stores anything itself (`ExtensionManager.swift:801-804, 822`, commit `f94dd08`).

## Views

### Item rendering

Every item has an `id` (Tinycast fires `onSelectionChange` only when all of them do). Icons (decided 2026-12-08): Raycast's built-in `Icon`s with tint colours (e.g. open issue green, closed red, merged purple), and avatars as remote images. The Alfred icon set is not ported.

| Kind | Title | Subtitle | Accessories |
| --- | --- | --- | --- |
| Repo | `owner/name` | description | private 🔒, fork ⑂ (tooltip: parent), language, ★ count, watched 👁, updated (relative) |
| User / Org | `login` | name | verified, following, followers, repo count |
| Issue / PR | title | `owner/name #n` | check status (PRs), comment count, updated; icon by type and state (open, closed, merged, draft) |
| Gist | `owner/first-file` | description | secret 🔒, file count, updated |
| List | name | description | private 🔒, repo count |
| Release | name (tag if different) | | prerelease, asset count, published |
| Asset | name | | download count, size |
| Tree entry | path | | size |
| Notification | title | `repo #tag` | in All mode a blue dot on unread ones (tooltip "Unread"); reason, updated; icon by type and state |
| Topic | display name | short description | |
| Codespace | `repo · branch` | state | last used |
| Project | title | short description | private 🔒, updated |

Dates use the workflow's relative format (`datetimeFormat`: "just now", "3 hours ago", "2 weeks ago", "4 Mar", "4 Mar 2025"). Numbers use its short form (`1.2k`, `3.4m`).

### Actions

The first action is ↵ and the second ⌘↵, mirroring the workflow's ↵ and ⌘. Tinycast doesn't give the second action ⌘↵ automatically, so every second action sets `shortcut={{ modifiers: ["cmd"], key: "return" }}` explicitly, in both hosts (probed in Tinycast: that works). In Raycast this only restates its default: the API docs say an explicit shortcut on the primary or secondary action is allowed, it just isn't displayed in the Action Panel (`@raycast/api` 2.15.1, `types/index.d.ts:144-147`). **Every action that opens something in the browser has ⌘O** (decided 2026-12-08), whatever its title ("Open in Browser", "Open on GitHub", "Open Search on GitHub") and even when it is the second action, in which case ⌘O replaces ⌘↵. The only exception is a list page's own "Open on GitHub" in a panel whose item already uses ⌘O, which keeps ⌘⇧O. Not every action has a shortcut: only the ones listed here. Star, Watch and Follow have none. Every shortcut listed was probed and reaches the extension.

- **Repo:** Open in Browser · Open Repo Menu · Copy Name with Owner (⌘⇧C) · Copy URL · Star/Unstar · Refresh (⌘R) · Remove from Recently Visited (only in that section, ⌃X). Any action on a repo counts as a visit. Inside the repo menu, every item also gets Star/Unstar and Watch/Unwatch in their own section (no shortcuts) (see Repo menu).
- **User / Org:** Open in Browser · Open User Menu · Copy Login · Follow/Unfollow. Inside the user menu, every item also gets Follow/Unfollow in its own section (no shortcut) (see User menu).
- **Issue / PR:** Open in Browser · Copy URL (⌘↵, the second action) · Show Details (⌘D, pushes the detail view) · Copy `owner/name#n` · Watch/Unwatch the thread.
- **Gist:** Open in Browser · Copy Raw URL(s) (newline-separated).
- **List:** Show Repositories · Open in Browser.
- **Release:** Show Assets (only if any) · Open in Browser.
- **Asset:** Download (open the URL) · Copy URL.
- **Tree file:** Open Raw · Open on GitHub · Copy Path. **Tree folder:** Enter Folder (pushes the tree view for that folder) · Open on GitHub.
- **Notification:** Open in Browser · Mark as Read (only on unread ones; optimistic: removes it in Unread mode, turns it read in All mode) · Unsubscribe. On a read notification Unsubscribe is the second action and gets no ⌘↵ (no shortcut on a destructive action).
- **Topic:** Open in Browser · Copy Name.
- **Codespace:** Open in Browser · Open Repository · Open in VS Code (`…/codespaces/<name>?editor=vscode`).
- **Project:** Open in Browser.

### Repo menu (pushed list)

Shown by Open Repo Menu, from a parent link, or after create/fork. The repo comes from the item that pushed it; if pushed by id, from `nodes`. Counts come from `repoDetails`; while it loads, the Issues / Pull Requests / Releases items show without a number. **Issues** and **Pull Requests** are always shown, even at 0 open (decided 2026-12-08), because their state filter can reach closed and merged ones. **Releases** is removed when its count turns out to be 0.

1. **`owner/name`** (description as subtitle): Open in Browser · Open Wiki (if enabled) · Open Homepage (if set) · Copy SSH URL · Copy Name with Owner · Open in VS Code: `vscode://GitHub.remotehub/open?url=<repo url>`, which opens the repo through VS Code's Remote Repositories extension without cloning, like the workflow's `code --folder-uri vscode-vfs://github/…` (URL taken from the official extension's "VS Code Remote Repositories" entry).
2. **Owner** (avatar): Open User Menu.
3. **Issues** (n open): ↵ scoped issue search `repo:o/r is:issue` plus the state qualifier from its dropdown (default `is:open`; see Filters); ⌘O open `/issues`.
4. **Pull Requests** (n open): scoped `is:pr`, same state dropdown with Merged too; ⌘O open `/pulls`.
5. **Releases**: ↵ releases list; ⌘O open `/releases`.
6. **Tree**: ↵ tree list; ⌘O open the repo.
7. Unless the viewer owns it: **Fork** (↵ fork default branch only; ⌘O open `/fork`; third action: fork with all branches). After forking, push the fork's repo menu.
8. If a fork: **parent `owner/name`**: Open Repo Menu · Open in Browser.

**Star / Watch** are actions, not items: unless the viewer owns the repo, every item's action panel ends with its own section holding **Star / Unstar** and **Watch / Unwatch**, so both are reachable from anywhere in the menu through ⌘K. They have no shortcuts. They always act on the menu's repo (on the parent item too), count as a visit, and their titles follow the current state. The change is optimistic and rolled back on failure, and shows in the list underneath and in Recently Visited.

The menu filters by typing (built-in filtering with keywords such as `wiki homepage ssh url link`, `issues`, `prs pull requests`, `fork`). The words `star`, `watch`, `subscribe` and `follow` match nothing (decided 2026-12-08).

### User menu (pushed list)

1. **`login (name)`** (bio as subtitle): Open in Browser · Open Website (if set) · Copy Login.
2. **Repositories** (count): ↵ scoped repo search `user:login` / `org:login`; ⌘O open `?tab=repositories`.

**Follow / Unfollow** is an action, not an item: unless the user is the viewer, every item's action panel ends with its own section holding **Follow / Unfollow** (no shortcut), title by the current state, optimistic and rolled back on failure. Typing `follow` matches nothing.

### New Repository (pushed list)

The typed search text is the name. A `name` argument pre-fills the bar in Raycast (controlled `searchText`). In Tinycast it is used while the bar is empty (and shown as the placeholder) and typing replaces it, since the bar can't be pre-filled there. One item, `filtering={false}`:

- Title `<login>/<name>` (or "Enter repository name"), subtitle the validation message or "Create public repository". The state is also shown by the icon and a coloured tag: red ✕ with "Taken" or the format error, a clock with "Checking…", green ✓ with "Available".
- Validation (from the workflow): `^[\w\-.]{1,100}$`, no leading or trailing `.` or `-`, no `--`, and not already in `myRepos`. Availability is checked twice (decided 2026-12-08): instantly against the cached `myRepos`, and live against GitHub with `GET /repos/{login}/{name}` (200 = taken, 404 = free), debounced 300 ms; a failed live check falls back to the local answer.
- Actions: Create Public · Create Private (⌘↵) · Open on GitHub (⌘O; `github.com/new?name=…`, via the base-URL module). Create is offered only once the name is valid and the live check has answered. Otherwise ↵ runs **Create Repository**, which only shows a failure toast saying why (invalid, taken, or still checking), so ↵ never falls through to opening the browser.
- On success: success toast, revalidate `myRepos`, replace the view with the new repo's menu (counts known to be 0, so no `repoDetails` call).

### Tree (pushed list)

All paths from the recursive tree (one fetch per repo), built-in filtering on the path. Folders sort before files at the same level. The workflow's "autocomplete into a folder" can't be done by setting the search text in Tinycast (RESEARCH §3), so **Enter Folder** pushes the same view scoped to that folder: every path below it, shown relative to it, with the folder as section title. Back returns to the parent. If the API marks the tree `truncated`, the first item says so and links to the repo.

### Releases → Assets (pushed lists)

Releases: latest 10. Assets: pushed from a release with assets.

### Notifications (pushed list)

Port the workflow's resolution as of `b8c8207` (RESEARCH §1, How it works) unchanged:

- **Unread / All** dropdown (see Filters). Unread: fetch `/notifications` (unread, all pages). All: `/notifications?all=true`, read ones too, the newest 500 (5 pages of 100), since the full history can run to thousands of threads, each costing state or release lookups on first load. Each mode is cached under its own key (`notifications`, `notifications:all`), fresh for 3 minutes.
- **Web URL derived locally:** issues, PRs (`/pull/N`), commits (`/commit/SHA`), Discussions (`<repo>/discussions`), otherwise the repo page. Anchor `#issuecomment-<id>` or `#discussion_r<id>` when `latest_comment_url` is a newer comment.
- **Issue/PR state:** one aliased GraphQL query per 50 items; partial errors keep their `data`, and an item without a state gets the generic type icon.
- **Releases:** one REST call each for `html_url` and `tag_name`; on failure link to `<repo>/releases`.
- **Reuse:** pass the cached lists of both modes in; an entry whose `thread_id@updated_at` matches a fully resolved cached entry is reused without a call (its `unread` flag always comes from the new response).
- Sorted by `updated_at` desc. Section title "Unread" or "All"; subtitle the count (in All mode also how many are unread).
- **Read vs unread** (All mode only): unread ones carry a small blue dot accessory; read ones look like any other item but have no Mark as Read. Mark as Read flips the item to read in place instead of removing it, and keeps the other mode's cache consistent (see Storage and caching).

### Issue and PR detail

Issue and PR lists (My Issues, My PRs, issue searches) have no side pane: no `isShowingDetail`, no `List.Item.Detail`. Their items show the accessories from the rendering table, and **Show Details** (⌘D) pushes a full-screen `Detail` view of the item.

- **Fetched on open:** `thread` is fetched when the detail view opens, not on selection. Cached by id + `updatedAt`, so a thread that hasn't changed is never refetched; a cached thread is shown at once (with `isLoading` while a newer one loads), otherwise the title and "Loading…". If the fetch fails with nothing cached, the Markdown says so.
- **Actions:** Open in Browser (↵) · Copy URL (⌘↵) · Copy `owner/name#n` · Watch/Unwatch the thread · Refresh (⌘R, refetches regardless of `updatedAt`). Watch/Unwatch follows the same optimistic update and rollback as in the list, and its title follows the current state.
- **Query:** the issue or PR's `body`, `author { login avatarUrl }`, `createdAt`, and `comments(first: 100)` with the same fields, paging until done. For a PR also (decided 2026-12-08; the user will judge how they look):
  - `reviews(first: 100) { author, state, body, submittedAt }`;
  - `reviewThreads(first: 100) { path, line, isResolved, isOutdated, comments(first: 50) { author, body, createdAt, diffHunk } }`.
- **Metadata** (`Detail.Metadata`): state, repository and number, author, labels, assignees, checks (PRs), comment count, created, updated. Until the thread arrives, the list item's values are used (no assignees or created date).
- **Markdown:**

  ```md
  # <title>

  **<author>** · <date>

  <body>

  ---

  **<author>** · <date>

  <comment>

  ---
  …
  ```

- **Body cleanup** (applied to `body` and each comment; GitHub's Markdown source, not `bodyHTML`):
  1. Drop HTML comments (`<!-- … -->`, including multi-line).
  2. `<img … src="X" …>` → `![](X)` on its own line (Tinycast drops images that aren't alone on a line).
  3. Remove `<details>`, `</details>`, `<summary>`, `</summary>` tags; keep their content (the summary becomes a bold line).
  4. Turn each single newline into a paragraph break, outside fenced code blocks (GitHub renders single newlines as line breaks; Tinycast needs a blank line).
  5. Leave all other Markdown alone. Other raw HTML (mostly from bots) shows as literal text; switch to converting `bodyHTML` with `node-html-markdown` only if that becomes a problem.
- **PR reviews and review threads** go into the same chronological sequence as comments:
  - A **review** is placed at `submittedAt`: `**<author>** approved / requested changes / reviewed · <date>`, then its body. A review in state `COMMENTED` with an empty body (it only carries inline comments) is skipped; its comments appear in their threads.
  - A **review thread** is placed at its first comment's `createdAt`: a heading line `` `<path>:<line>` `` (plus "resolved" or "outdated" when so), the last 4 lines of the first comment's `diffHunk` in a fenced `diff` block, then every comment in the thread as `**<author>** · <date>` and its body (same cleanup).

## Recently Visited

Same behaviour as the official extension, stored with `useCachedState("recently-visited")`:

- Any action on a repo (open, open menu, star, copy, …) moves it to the front. Capacity 25.
- Shown in Search Repositories: all of them on an empty query, the matching ones otherwise (same matching as related repos).
- Entries are slimmed repos; star/watch changes are written back.
- **Remove from Recently Visited** action on those items.

## Error handling

- Network or HTTP error with cached data: failure toast, keep showing the cache.
- No cache and the request fails: empty view with the message and a Retry action.
- `401` / missing scope: failure toast with **Open Preferences**.
- Write failures: failure toast; the optimistic update is rolled back (`mutate` does this when the promise rejects).
- Search with no results: empty view "No results for …" with an "Open on GitHub" action.

## Project layout

```
package.json              manifest: commands, preference
src/
  search-*.tsx, my-*.tsx, new-repository.tsx    one file per view command
  more.tsx                More: profile, settings, tokens, public keys, clear cache
  views/
    SearchResults.tsx     pushed search (repos, users, issues, topics)
    MyList.tsx            the My lists (repos, stars, gists, …), one generic list view
    MyIssueList.tsx       My Issues / My Pull Requests: MyList with a state dropdown
    RepoMenu.tsx
    UserMenu.tsx
    NewRepository.tsx
    Tree.tsx
    Releases.tsx          releases and assets
    Notifications.tsx
  components/
    items.tsx             List.Item per kind (rendering table above)
    actions.tsx           ActionPanels per kind
    ThreadDetail.tsx      issue/PR detail view (pushed `Detail`)
    FilterDropdown.tsx    the search-bar dropdown of a filtered list (see Filters)
  api/
    client.ts             fetch wrapper, auth, retry, pagination
    queries.ts            GraphQL strings and fragments
    endpoints.ts          typed reads and writes
    urls.ts               base URLs (Enterprise in v0.2)
  lib/
    host.ts               isTinycast (see Hosts)
    hooks.ts              useRelatedRepos, useRecentlyVisited, useThread, useStoredFilter
    filters.ts            dropdown choices, defaults, search qualifiers, GraphQL states
    match.ts              match strings and filtering
    markdown.ts           body cleanup
    format.ts             relative dates, short numbers, sizes
    notifications.ts      URL derivation, batched state query
```

## Build and install

Same setup as the sibling ports:

- Manifest `name`: not `github`, which the official extension uses (its build would land in the same `~/.config/raycast/extensions/github` folder). Proposed: `gh-hub`. The manifest needs an `author` field.
- Scripts: `"build": "ray build -e dist"`, `"dev": "ray develop"`.
- Install in Tinycast: Settings → Extensions → Install from Raycast; reinstall after every build.

## Before building the commands

Probed in Tinycast on 2026-12-07/08 with a throwaway extension (since deleted); results in RESEARCH §3 "Probe results". Summary:

1. `useCachedPromise` with `execute: false` renders cached data without fetching: **works**. `useFetch` works too.
2. `List` `pagination`: **doesn't work** → Load More item in Tinycast, `pagination` in Raycast.
3. Setting `searchText`: **ignored** → seed text in Tinycast, controlled `searchText` in Raycast; pushed folder views in both. `filtering={false}` + `onSearchTextChange` work.
4. Implicit ⌘↵ on the second action: **doesn't work**; explicit ⌘↵ does.
5. Cache size: **fine** up to 23.6 MB.

## Possible later

- GitHub Enterprise (v0.2).
