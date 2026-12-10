# Changelog

## [0.2.0] — 2026-12-10
### Feedback round 1
- Library items, colours and palettes now go straight into the matching template section: an empty slot is filled, or a sample/the selected item is replaced. No more dragging and scaling.
- "Replace board palette" replaces the palette in its own area; one colour replaces the selected swatch.
- Delete mistaken imports: "Undo import" on the import toast, "Remove an import…" in every picker, Recent imports in the Library Manager, a delete button on every tile, multi-select delete in the Library Manager.
- "Replace with…" on any image (Properties panel or right-click) opens a pop-up of that segment's library with thumbnails, names and codes.
- Custom segments (e.g. Sanitary Ware): create, rename, delete; import into them; add them to the page as sections. The template makes room by narrowing one of its own groups, keeping the composition.
- Database migration v3 (import batches, custom segments); boards store their template layout.

## [0.1.0] — 2026-12-10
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

### M3 — Asset library, importer, placeholder art, segment pickers
- Library taxonomy for every required segment (9 material families with sub-filters, 14 furniture types, 8 lighting types with colour temperature, 10 decor types, inspiration, logos).
- 125 built-in, procedurally drawn placeholder artworks (marble veins, wood grain, fluting, terrazzo, fabric weaves, tiles, glass, handles, panels; vector furniture, lighting and decor).
- Collapsible sidebar per segment + floating picker: search, category/sub-category/facet filters, favourites, recently used, + Import, Import folder, drag-drop from Explorer, Ctrl+V paste; click or drag to add.
- Import pipeline: PNG/JPG/WEBP/SVG, single, multi, whole folder; SHA-256 duplicate detection; thumbnails + 1600 px canvas previews made off the UI thread; corrupt/huge/empty files rejected with clear messages; Bangla file names.
- Library Manager: grid/list, search, filters, favourites, hide samples, hidden items, metadata editor (name, code, supplier, colour, finish, size, tags, price), re-categorise, replace image (updates every board), delete with in-use warning.
- Folder-tree import with automatic folder→category mapping, preview and bulk fix before confirming.
- Colour palette tools: HEX/RGB input, eyedropper, extract from image, 16 theme presets, saved custom palettes, HEX label toggle.
- Lighting colour-temperature tag and warm-glow preview on canvas.
- DB migration v2 (asset attributes, preview rendition, FTS search index).

### M4 — Templates, themes, branding
- Six original layout templates with auto-arrange into typed slots: Art Deco Collage, Elegant Classic, Modern Natural, Minimal Grid, Japandi Split, Hero + Strip (portrait and landscape).
- Picking a design theme opens a suggestion dialog: palette, fonts, page background, template and library suggestions — each can be switched off; one Undo reverts it.
- "Fill empty slots from library" picks theme-appropriate items (sofa, accent chair, lighting, materials from the theme's hints).
- Office Brand Kit in Settings: logo upload (PNG/JPG/SVG), 6 position presets, width, office name, title block fields, footer, watermark, brand font/accent; applied to new boards by default.
- Title block editor in page properties stays in sync with the branding text; apply / re-apply / remove brand kit; re-applied on orientation change.
- Item labels in template slots use the slot width so long names stay readable.

### M5 — Exports and validators
- Export dialog (editor toolbar and project header): PDF, PNG, JPEG, PSD, PPTX; progress bar, success toast, validation summary, "Open folder".
- PDF: A3 pages, vector text with embedded fonts, 300 DPI images; whole-project PDF (mixed portrait/landscape).
- PNG/JPEG: 3508 × 4961 px (A3 @ 300 DPI), JPEG quality slider.
- PSD: one layer per item named after the item, folders per segment (Materials sub-folders per category), editable text layers.
- PPTX: A3 slides, native text boxes, shapes and palette swatches, images as pictures, every object named.
- Automatic validators after every export: PDF page size/count, PNG/JPEG pixel size, PSD re-read (canvas, layers, folders), PPTX unzip (slide size, object count).

### M6 — Presentation mode, backup and library sync
- Fullscreen presentation across a project's moodboards (cover slide, arrow keys, Home/End, Esc), from the project header or the editor.
- Project backup/share as one `.rdsmood` file (boards, versions, images); import from the dashboard, as a copy if the project already exists.
- Library export/import as `.rdslib` (imported items, saved palettes, brand kit), duplicates skipped by file hash.
- Double-click a `.rdsmood` / `.rdslib` in Explorer to import it.

### M7 — Polish, onboarding, QA, installer
- First-launch onboarding tour (6 steps, spotlight), replayable from Settings.
- Offline background removal for product photos (import switch, or "Remove background" on any item).
- Fully offline guarantee: non-local requests are blocked and logged; spellcheck downloads disabled.
- Editor performance: per-element bitmap caching and precomputed snapping; 80-item board drags at 55 fps.
- Installer installs the bundled fonts per user; fonts ship in `resources/fonts` for the portable build.
- Tests: 2,000-item search, robustness (corrupt scene, long Bangla names, read-only), onboarding, missing image + Bangla export, zero-network E2E.
- README (install, usage, library import guide), TEST_REPORT.md, licence audit (no GPL/AGPL).

### QA round 1 fixes
- Security: `.rdsmood`/`.rdslib` import can no longer write or delete files outside the data folder; archive rows validated; renderer sandboxed; export writes and folder opening restricted.
- Shared drive: lock uses exclusive create and file mtime; a PC that loses the lock switches to read-only immediately.
- Data safety: unreadable boards are preserved as a version; restoring a board restores its parents; saves are queued and flushed on close; "Move data" also moves crash-recovery files.
- Memory: image cache has a pixel budget and drops old versions of replaced images.
- Docs: README saving/version-history wording corrected; coverage now includes backup, storage and IPC code.

### QA round 2 fixes
- Shared-drive lock judged on the file server's clock, atomic refresh, safe stale takeover; re-checked before writes and after sleep.
- Library import validates segment and source file from the renderer; archives validated fully before writing, size-capped, and rolled back on failure.
- Repeatedly opening a damaged board no longer pushes out older versions.

### QA round 3 fixes
- Damaged archives fail cleanly (no crash or hang, nothing left behind).
- A failed "Replace image" keeps the current image.
- Lock refreshed after sleep; a PC without the lock is always read-only.
