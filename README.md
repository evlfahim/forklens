# ForkLens

Local-first dashboard that scans your forks and PRs, flags stale branches, blocked PRs and drafts, and tells you the single next action per item — instead of dumping a list of PRs on you.

## Why it is better than what exists

- GitHub's PR list/dashboards show status but not the next action.
- Raw `gh` CLI output has no local persistence or history.
- CI-only health checks run outside your editor and can't be acted on in-session.

## Features

- Local scan of forks and PRs via the `gh` CLI (no paid services; works unauthenticated via a curl fallback)
- Stale-branch detection (configurable idle-days threshold, default 14)
- Blocked-PR detection (failing checks, unresolved conflicts, review required)
- Draft PR tracking with age
- One-line status per item plus a ranked next action (e.g. "re-request review from @alice", "rebase onto main", "merge after checks pass")
- Local JSON store so history and trends persist across sessions
- Local web UI with filters, sort, and a summary header
- VS Code extension wrapping the same core
- Fail-soft: scan errors never block the UI; stale data is clearly labeled

## Requirements

- Node.js 20+
- `gh` CLI (optional but recommended; without it, scans fall back to unauthenticated `curl` against the GitHub REST API)

## Install & run locally

```bash
npm install
npm run build        # compile TypeScript to dist/
npm run dev          # start the local web UI (tsx, no build needed)
# or
npm start            # run the compiled server
```

Then open http://localhost:4317

### Configuration (environment variables)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4317` | Port for the local web UI |
| `FORKLENS_REPO` | current git repo | `owner/name` to scan |
| `FORKLENS_STORE` | `~/.forklens/store.json` | Path to the local JSON store |

### API

- `GET /api/data` — latest scan, statuses, history count, warnings
- `GET /api/history` — recent scans
- `POST /api/scan` — run a fresh scan, classify, record to store

### Development

```bash
npm test             # vitest
npm run typecheck    # tsc --noEmit
npm run build        # emit dist/
```

## VS Code extension

The extension in `vscode-extension/` is a thin wrapper around the core package.

```bash
cd vscode-extension
npm install
npm run build
```

Then press F5 in VS Code to launch an Extension Development Host, or install the extension and run:

- `ForkLens: Scan forks & PRs` — scans, classifies, records history, updates the status bar
- `ForkLens: Open Dashboard` — opens the webview with one-line status + next action per PR

Settings: `forklens.repo` (owner/name, default: current repo), `forklens.staleDays` (default 14).

## Turning the core into a plugin

The core (`src/core/`) is a framework-agnostic TypeScript package with no VS Code imports. To reuse it as a plugin:

```ts
import { scan, classifyAll, recordScan, getLatest, computeWarnings } from "forklens";

const result = await scan({ repo: "owner/name", limit: 50 });
const statuses = classifyAll(result.prs, { staleDays: 14 });
// render statuses however you like (webview, status bar, CLI, ...)
```

The package exports:

- `scan(opts?, runner?)` — `ScanResult` (forks, PRs, errors); `runner` is injectable for tests
- `classifyPr(pr, opts?)` / `classifyAll(prs, opts?)` — one-line status + next action per PR
- `recordScan(path, result, statuses)` / `getLatest(path)` / `getHistory(path, limit?)` / `defaultStorePath()` — local JSON persistence
- `computeWarnings(latest)` — fail-soft warnings (no data, stale data, unreadable timestamps, scan errors)

No VS Code dependency: import the core and add your own thin UI layer (webview, status bar, CLI, CI job).

## Project layout

```
src/core/      framework-agnostic core (scanner, status engine, store, warnings)
src/ui/        local web server + static frontend
vscode-extension/  thin VS Code wrapper
test/          vitest tests + fixtures
```

## License

MIT
