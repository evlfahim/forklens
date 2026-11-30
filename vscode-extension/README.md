# ForkLens VS Code extension

Thin wrapper around the `forklens` core package (scan + status engine + store).

## Commands
- `ForkLens: Scan forks & PRs` — scans via `gh`, classifies PRs, records history, updates the status bar and opens the dashboard.
- `ForkLens: Open Dashboard` — opens the webview with one-line status + next action per PR.

## Settings
- `forklens.repo` — `owner/name` to scan (default: current repo)
- `forklens.staleDays` — idle days before a PR is flagged stale (default: 14)

## Build
```
npm install
npm run build
```

`npm install` runs a `postinstall` hook that builds the core (`dist/core/index.js`) if it is missing, and the extension also retries the build at runtime if the core import fails.
Then press F5 in VS Code to launch an Extension Development Host.

## Packaging
The extension depends on the core via `file:..`. To package, bundle or publish the core first, then set the dependency to a registry version.
