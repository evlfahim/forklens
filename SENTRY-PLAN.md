# ForkLens

> A local-first dashboard that scans your forks and PRs, flags stale branches, blocked PRs and drafts, and tells you the single next action per item — instead of dumping a list of PRs on you.

Task: ForkLens: local-first fork/PR health app that shows stale branches, blocked PRs and drafts a one-line status; better than GitHub dashboards by explaining the next action #devtools #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- GitHub's PR list/dashboards, which show status but not the next action
- Raw `gh` CLI output, which has no local persistence or history
- CI-only health checks, which run outside your editor and can't be acted on in-session

## Features
- Local scan of forks and PRs via `gh` CLI (no paid services, no account required beyond gh auth)
- Stale-branch detection: branches with no commits/activity past a configurable threshold
- Blocked-PR detection: PRs waiting on review, failing checks, or unresolved conflicts
- Draft PR tracking with age
- One-line status per item plus a ranked 'next action' (e.g. 're-request review from @alice', 'rebase onto main', 'merge after checks pass')
- Local SQLite/JSON store so history and trends persist across sessions
- Web UI (local server) with filters, sort, and a summary header
- VS Code extension wrapping the same core so the status lives in the editor
- Fail-soft: scan errors never block the UI; stale data is clearly labeled

## Stack
TypeScript/Node (npm), local web UI served by a tiny Node server (no paid services), core logic in a framework-agnostic package, VS Code extension as a thin wrapper

## Becoming a plugin
VS Code extension: the core (scan + status engine + store) lives in a plain TypeScript package with no VS Code imports; the extension is a thin shell that calls it and renders a webview/status bar. Wrapping as a plugin = import the core package and add a thin UI layer.

## Steps
- [x] 1. Scaffold npm project: package.json, tsconfig, vitest, src/core and src/ui directories
- [x] 2. Implement core scanner: shell out to `gh` to list forks/PRs, normalize into a typed Fork/PR model
- [x] 3. Implement status engine: classify each PR (stale, blocked, draft, ready) and generate one-line status + next action
- [x] 4. Add local store: persist scan results and history to a local JSON/SQLite file
- [x] 5. Build local web UI: summary header, filterable/sortable list, one-line status per item
- [x] 6. Add fail-soft behavior: scan errors and stale data shown as warnings, never crash the UI
- [x] 7. Write tests for the status engine and scanner with fixture data
- [x] 8. Add VS Code extension scaffold: package.json, thin extension.ts calling the core, webview/status bar
- [x] 9. Verify end-to-end: run scan against a real repo, check UI renders and next-action lines are correct
- [x] 10. Write README: how to install/run locally, how to run the VS Code extension, and how to turn the core into a plugin
- [ ] 11. Copy static assets into dist/ during build so `npm start` serves the UI
- [ ] 12. Surface forks as items with stale-branch detection (idle-days threshold) and one-line status/next-action lines
- [ ] 13. Make the curl fallback fetch PR detail (checks, reviewDecision, mergeable) or clearly degrade the status line when data is missing
- [ ] 14. Make the VS Code extension resilient to a missing root dist/ (build core on install or bundle it)
