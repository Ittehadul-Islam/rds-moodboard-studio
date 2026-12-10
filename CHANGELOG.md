# Changelog

## [Unreleased]
### M1 — Scaffold, database, dashboard
- Electron + React + TypeScript (strict) + Vite scaffold, Tailwind 4, shadcn-style UI kit, bundled offline fonts.
- SQLite schema v1 with migration runner (transactional, versioned via `PRAGMA user_version`).
- Projects / Spaces / Moodboards CRUD, duplicate, rename, archive, 30-day Trash with restore and permanent delete.
- Dashboard: project cards, search, filters (client, style, status, date range), recent-activity history.
- Moodboard versions: save, list with thumbnails, restore (with safety snapshot), auto-version on status change.
- Crash-recovery journal and startup recovery prompt.
- User-changeable data folder (move or open existing) with single-writer lock for shared drives.
- GitHub Actions workflow: lint, typecheck, unit tests, E2E on Linux; NSIS + portable build on windows-latest.
