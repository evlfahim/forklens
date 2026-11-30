# Changelog

All notable changes to this project are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-12-01

### Added
- Local scan of forks and PRs via the `gh` CLI, with an unauthenticated `curl` fallback against the GitHub REST API
- Stale-branch detection with a configurable idle-days threshold (default 14)
- Blocked-PR detection: failing checks, unresolved conflicts, review required
- Draft PR tracking with age
- One-line status per item plus a ranked next action (e.g. "re-request review from @alice", "rebase onto main", "merge after checks pass")
- Local JSON store for scan history across sessions
- Local web UI with summary header, filters, sort, and one-line status per item
- Fail-soft behavior: scan errors and stale data are surfaced as warnings, never crash the UI
- VS Code extension wrapping the same core (status bar + webview)
- Per-PR detail fetch in the curl fallback (mergeable, review decision, requested reviewers, check runs) with graceful degradation when detail is unavailable
- Forks surfaced as first-class items with stale-branch detection and one-line status/next-action lines
