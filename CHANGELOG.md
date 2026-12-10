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

### M2 — Canvas editor core
- A3 portrait/landscape Konva canvas in millimetres; 3-pane editor (elements | canvas | properties/layers).
- Drag, resize, rotate (45° snaps), marquee and shift/ctrl multi-select, smart guides and snapping, 10 mm grid with 5 mm snap.
- Masks (rect with rounded corners, circle, arch) and crop zoom/pan for images; opacity, drop shadow, corner radius.
- Text with bundled fonts (Cormorant Garamond, Playfair Display, Montserrat, Great Vibes, Noto Sans Bengali), in-place editing, tracking, line height.
- Shapes, palette swatches with HEX labels, 10 original dividers/ornaments.
- Align (6 modes) and distribute, group/ungroup, lock, hide, z-order, layers panel grouped by segment with drag reorder and rename.
- Undo/redo (200 steps, coalesced slider edits), copy/cut/paste/duplicate, arrow nudge (Shift = 10 mm), Ctrl+wheel zoom at cursor, fit, right-click menu, tooltips.
- Autosave (1.5 s debounce + 10 s interval) with recovery journal and thumbnail; Save version.
