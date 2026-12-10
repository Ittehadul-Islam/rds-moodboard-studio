# Decisions & assumptions

Logged as they are made. "D-n" ids match PLAN.md where applicable.

| # | Decision | Why |
|---|---|---|
| D-1 | No `@imgly/background-removal` (AGPL-3.0). Optional background removal uses `onnxruntime` (MIT) + U²-Netp model (Apache-2.0). Off by default. | Keep the shipped app free of copyleft obligations. |
| D-2 | PSD text = real ag-psd text layers **plus** a raster preview in each layer. | Photoshop re-renders text on open; other viewers show the raster. |
| D-3 | SQLite in DELETE journal mode (single file) + `.lock` file refreshed every 30 s; 2nd PC opens read-only with a banner. Stale lock (>2 min) is taken over. | SQLite over SMB is unsafe with concurrent writers. |
| D-4 | Raster work (PNG/JPEG/PSD layer pixels) happens in a hidden offscreen renderer; file assembly in main via async jobs with progress events. | Konva needs a browser canvas; keeps the UI responsive. |
| D-5 | Develop/test on Linux (xvfb); Windows NSIS + portable built by GitHub Actions `windows-latest`. | Native Windows build host is the reliable path for NSIS + native modules. |
| D-6 | Placeholder art is generated procedurally (code), fonts are SIL OFL via `@fontsource` packages, bundled offline. | No stock-image licence risk; works offline day 1. |
| D-7 | Unit tests run under Electron's Node (`ELECTRON_RUN_AS_NODE=1 electron vitest`). | One `better-sqlite3` binary (Electron ABI) serves the app, unit tests and E2E. |
| D-8 | electron-vite 6 + Vite 8 + React 19 + Tailwind 4 + TypeScript 6 (latest stable at build time). shadcn/ui pattern: Radix primitives + cva + tailwind-merge, components owned in `src/renderer/components/ui`. | Current versions; shadcn is a copy-in pattern, not a runtime dependency. |
| D-9 | Lightweight in-app routing via Zustand (`uiStore.route`) instead of react-router. | Desktop app has no URLs; fewer dependencies. |
| D-10 | Scene stored as versioned JSON (`schemaVersion`) in `boards.scene_json`; image elements reference `assets.id`. `asset_usage` table is rebuilt on every save. | Replace-image updates all boards; delete-asset can warn when in use. |
| D-11 | Trash = soft delete (`deleted_at`); purge of items older than 30 days runs at startup. Deleting forever cascades via foreign keys. | Matches the 30-day bin requirement without a background service. |
| D-12 | Autosave: debounced 1.5 s after a change and every 10 s while dirty; a recovery journal file is written before every DB save and cleared after. Startup offers recovery if a journal is newer than the DB copy. | Crash/power-loss recovery. |
| D-13 | Chromium component updater and background networking disabled. | "Fully offline" requirement: the app makes no network calls. |
| D-14 | Canvas units are millimetres (Konva layer scaled by px/mm × zoom); rotation is about the element's top-left. | One coordinate system for canvas, PDF (pt), PPTX (EMU) and PSD (px) conversions. |
| D-15 | Layer groups = segments, ordered by each segment's top-most element. PSD folders and PPTX groups follow the same order; if segments interleave in z-order, exported stacking follows the folder order. | Spec asks for layers "grouped by segment" mirroring PSD structure. |
| D-16 | Images default to "cover" fit inside their frame; crop is stored as fractions of the source image. | Resolution-independent; survives "replace image". |
| D-17 | No `sharp`. Image decoding, thumbnails (320 px), canvas previews (1600 px) and hashing run in Chromium (renderer + Web Worker: `createImageBitmap`, `OffscreenCanvas`, `crypto.subtle`). Main only copies files and writes DB rows. | sharp's bundled glib conflicts with Electron's on Linux (GLib-CRITICAL warnings); Chromium already decodes every format we support, including huge images, off the UI thread. |
| D-18 | Placeholder art ships as procedurally generated **SVG** (feTurbulence for stone/wood/fabric, vector line illustrations for furniture/lighting/decor), seeded so it is identical on every PC. Rasterised only at export time like any other image. | Zero binary assets, crisp at any zoom, no licences. |
| D-19 | Canvas uses a 1600 px "preview" rendition; exports use the original file. | Keeps an 80-image board responsive while exports stay at full 300 DPI quality. |
