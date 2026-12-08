# Raycast GitHub

A Raycast / Tinycast extension to search GitHub repositories, users, issues, pull requests and topics, and to manage your own repositories, stars, lists, gists, notifications, projects and codespaces.

## Setup

1. Create a **classic** personal access token with the scopes `codespace`, `copilot`, `gist`, `notifications`, `project`, `read:enterprise`, `read:org`, `repo`, `user`, `workflow`. This link pre-selects them: [create a token](https://github.com/settings/tokens/new?description=Raycast%20GitHub&scopes=codespace,copilot,gist,notifications,project,read:enterprise,read:org,repo,user,workflow).
2. Paste it into the extension's **Personal Access Token** preference.

## Build and install

- `npm install`, then `npm run build`, which writes the build to `~/.config/raycast/extensions/gh-hub`.
- **Tinycast:** Settings → Extensions → **Install from Raycast**. Tinycast copies the build when installing, so reinstall after every build.
- **Raycast:** `npm run dev`.

## Development

- `npx tsc --noEmit` type-checks (run a build once first: it generates `raycast-env.d.ts`).
- `npm test` runs the unit tests.
