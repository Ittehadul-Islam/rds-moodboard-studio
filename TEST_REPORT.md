# Test report — RDS Moodboard Studio 0.1.0

Run on 2026-12-10 in a Linux CI-style VM (xvfb, software rendering) with `npm run gate`: lint → typecheck → unit tests → build → Playwright E2E. All gates are green.

| Gate | Result |
|---|---|
| 1. ESLint (`--max-warnings=0`) + TypeScript strict (main, renderer, tests) | 0 errors, 0 warnings |
| 2. Unit tests (Vitest, under Electron's Node so better-sqlite3 matches) | **145 passed**, 17 files |
| 2. Coverage on core modules (`npm run test:cov`: DB, library, backup, storage, IPC, shared, stores) | **96.9 % lines**, 94.0 % functions, 86.8 % branches |
| 3. E2E (Playwright for Electron) | **12 passed**, 1.5 min |
| 4. Export validators | All 5 formats pass, in tests and in the app after every export |
| 5. Performance | Drag on 80 items: **55 fps**; slowest export 6.5 s (PDF); 2,000-item library search < 50 ms |
| 6. Robustness | Covered (see below) |
| 7. Independent QA review | 4 rounds by a separate reviewer. Rounds 1–3 found 27 issues (1 critical, 1 high, 9 medium), all fixed with regression tests. **Round 4: CLEAN** (no critical/high/medium) |

## Coverage by module (lines)
| Module | Lines | Branches |
|---|---|---|
| main/db/repos (projects, spaces, boards, versions, trash, assets, brand) | 99.7 % | 95.5 % |
| main/library (import, thumbnails, dedupe) | 96.1 % | 89.2 % |
| shared (scene schema, geometry, templates, themes, brand, palette, mapper, bg removal) | 96.9 % | 88.9 % |
| shared/export (PDF, PSD, PPTX builders + validators) | 96.8 % | 75.6 % |
| shared/slots + main/db/repos/imports (feedback round 1) | 100 % | 86–89 % |
| shared/placeholders (procedural art) | 100 % | 97.7 % |
| renderer/stores (board store with undo/redo) | 86.6 % | 83.8 % |

## Unit tests (what they prove)
- **Store / undo:** add, update, coalesced drags, group/ungroup, z-order, align/distribute, copy/paste, undo/redo across every action, history cap.
- **DB CRUD + migrations:** projects → spaces → boards → versions, duplicate, archive, 30-day trash purge, filters; migration from v1 to latest on a populated DB, idempotent re-run, `user_version`, rollback on failure.
- **Template layout:** 6 templates, slot fitting by role, aspect-aware fill, bottom reserve, theme suggestions.
- **Library import / mapping:** folder-tree mapping (segment, category, sub-category, style, facets), synonyms, plural forms, Unicode names, SHA-256 dedupe, thumbnails, replace and delete-in-use.
- **Export builders:** PDF (A3 page size, embedded fonts, vector text, Bangla rasterised), PSD (re-read with ag-psd: layer count, names, segment folders), PPTX (unzipped: A3 slide size, object count and names), raster pixel sizes.
- **Backup:** `.rdsmood` round-trip, copy-on-conflict with new ids, `.rdslib` merge, zip-slip protection; crafted asset ids, non-image files and unknown SQL columns in archives are refused or ignored; deletion never leaves the data folder.
- **Shared-drive lock:** exclusive create, mtime staleness despite clock skew, takeover detected on refresh.
- **Slots and custom sections (feedback round 1):** placement priority (drop target, selected, empty, sample, oldest), replace keeps id/slot, palette replace, custom sections for all 6 templates × 2 orientations × 1–3 sections (inside the page, no overlaps, only one group changed), removal restores the layout, legacy boards.
- **Import batches and custom segments:** batch listing and removal, segment create/dedupe/rename/merge/delete-when-empty, migration v3.
- **Performance / robustness:** 2,000 assets search and filter (< 50 ms each), corrupt scene JSON, 600-character Bangla names, read-only mode.

## E2E (Playwright, real Electron app)
1. Dashboard: create project → space → board → versions → trash → restore; persists across a restart.
2. Editor: every element type, edit, undo/redo, nudge, group, layers, autosave + reopen.
3. Library: placeholders; picker add; import PNG and JPG as single file, multi-select, whole folder, drag-drop from Explorer and Ctrl+V paste; corrupt and huge images; replace and delete an in-use asset; missing asset on reopen.
4. Folder-tree import with auto-mapping preview and fix-up.
5. Brand kit with logo, theme suggestions, templates with auto-arrange, title block.
6. Export of all 5 formats at A3 with validators, plus the multi-board project PDF.
7. Presentation mode, `.rdsmood` backup/import (including file association), `.rdslib` sync.
8. Performance: 80-item board drag ≥ 45 fps (measured 55).
9. Onboarding tour: steps, back, finish, never shown again, replay from Settings.
10. Offline background removal (JPG → transparent PNG), library file deleted from disk, Bangla text, PDF + PNG export still valid, **zero network attempts** during the session.

11. Edits made just before closing the window are saved.
12. Feedback round 1: a marble fills the template's materials slot; palette replace in its area; Replace with… keeps the element's place; custom segment created, imported into and added to the page within the template; a whole import batch and a single in-use tile deleted; section removed again.

## Export timings (single A3 board, 300 DPI)
| PDF | PNG | JPEG | PSD | PPTX |
|---|---|---|---|---|
| 6.5 s | 0.6 s | 0.4 s | 1.9 s | 5.0 s |

## Robustness checklist
| Case | Behaviour | Test |
|---|---|---|
| Corrupt image | Import skips it with a clear message; others continue | E2E 3 |
| Huge image (9000 × 6000 px) | Downscaled preview + thumbnail; original kept for export | E2E 3 |
| Missing image file | Board opens, placeholder frame shown, export succeeds | E2E 3, 10 |
| Corrupt board JSON | Opens a blank page with a warning to restore a version from history | unit |
| Long names / Bangla / emoji | Stored, searched, rendered, exported; file names truncated safely | unit, E2E 2, 10 |
| Fully offline | Every non-local request blocked and logged; none attempted | E2E 10 |
| DB migration | v1 database upgraded with data intact | unit |

## Packaging
- Configuration verified with an unpacked build (`electron-builder --linux dir`): the app starts, creates its database (native module OK) and ships the 15 font files.
- The Windows NSIS installer and portable exe are built by `.github/workflows/build-windows.yml` on `windows-latest`. They cannot be cross-built in this sandbox (DECISIONS D-38).

## Known limits
- If another PC holds the shared data folder and is still creating a brand-new database, this PC waits up to 10 s at startup before opening read-only (rare: first launch on two PCs at once).
- A read-only PC can briefly show "Missing image" for an item another PC just replaced, until it reloads the library.
- PPTX/PSD exports use the bundled fonts by name. The installer installs them; the portable build does not (D-37).
- Bangla text is rasterised in PDF because pdf-lib cannot shape Bengali (D-27).
