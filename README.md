# RDS Moodboard Studio

Offline Windows desktop app for building A3 interior-design moodboards and presenting them to the Chairman and clients. No internet, login or subscription. Everything is stored on your PC or on an office shared drive.

![Art Deco template](docs/screens/m4-Art_Deco.png)

## Install

| File | When to use |
|---|---|
| `RDS-Moodboard-Studio-Setup-<version>.exe` | **Normal install.** One click, no admin rights. It adds a desktop and Start-menu shortcut, links `.rdsmood` and `.rdslib` files to the app, and installs the bundled fonts for your Windows user so exported PowerPoint and Photoshop files look right. |
| `RDS-Moodboard-Studio-Portable-<version>.exe` | Runs without installing (for example from a USB stick). It does not install fonts or file links. If you open PPTX or PSD exports on that PC, install the fonts from `resources\fonts` (right-click, then **Install**). |

Both files are built by GitHub Actions (`.github/workflows/build-windows.yml`, on `windows-latest`). Download them from the workflow run's **Artifacts**. To build them yourself on Windows, run `npm ci` and then `npm run dist:win`. The files land in `release/<version>/`.

Windows SmartScreen may warn the first time, because the app is not code-signed. Click **More info**, then **Run anyway**.

## Using the app

1. **Dashboard.** Click **New project** and fill in the name, client, location, code and date. Search and filter by client, style, status or date. Right-click a card (or use **⋯**) to duplicate, rename, archive or delete it. Deleted projects stay in **Trash** for 30 days.
2. **Spaces and moodboards.** Inside a project, add spaces (Whole Apartment, Living, Master Bed and so on). Each space can hold several moodboards (options or versions), each with a status of Draft, Presented or Approved.
3. **Editor.** It has three panes:
   - **Left:** the segment library (Room type, Theme, Palette, Materials, Furniture, Lighting, Decor, Inspiration, Elements, Template). Click an item to add it, or drag it onto the canvas.
   - **Centre:** the A3 canvas, portrait or landscape.
   - **Right:** Properties and Layers. Layers are grouped by segment, the same way they are in the PSD export.
4. **Theme and templates.** Picking a design theme suggests a palette, materials, fonts and a layout template, and can fill the template's slots from your library. Every suggestion can be changed.
   - **Filling the template.** With a template applied, clicking a library item puts it straight into its section: an empty slot first, otherwise it replaces a sample or the selected item. Drop it on a slot to choose the slot. Colours and palettes go into the palette area ("Replace board palette").
   - **Replace with…** Select an image and click **Replace with…** (or right-click it). A pop-up shows that segment's items with thumbnails, names and codes; the new item takes the old one's place and size.
   - **Custom segments.** In **Custom segments** on the left, click **New custom segment** (for example "Sanitary Ware") and import its items. Add it to the page with the layout button next to its name, or from **Template → Add a section**. The template narrows one of its own groups to make room, so the rest of the page stays as it is. Up to 3 per moodboard.
   - **Removing a mistaken import.** Click **Undo import** on the toast, or **Remove an import…** at the bottom of any picker, or use **Recent imports** in the Library Manager. Single items can be deleted from the trash icon on their tile; in the Library Manager, Ctrl/Shift-click to select several.
5. **Branding.** Go to **Settings → Brand kit** to add the office logo, its position, the title block (designer, revision and so on), the footer and the watermark. New moodboards get the brand kit automatically.
6. **Saving.** The app autosaves every 10 seconds, after each change, and when you close the window. **Ctrl+S** saves immediately. **Save version** in the editor toolbar keeps a named snapshot, and changing a board's status keeps one too. To see versions with thumbnails and restore one, open the board's **⋯ → Version history…** in the project view. After a crash, the app offers to recover unsaved work. If a board cannot be read (for example, it was damaged on a network drive), the original is kept as a version before anything is changed.
7. **Export.** Use **Export** in the editor or the project header. Formats:
   - **PDF:** A3, text kept as text, fonts embedded. You can export one board or the whole project.
   - **PNG/JPEG:** 3508 × 4961 px (A3 at 300 DPI), with a JPEG quality slider.
   - **PSD:** layered, with folders per segment.
   - **PPTX:** an A3 slide with every element as its own object, so it can be edited.

   Each export is checked automatically (page size, pixels, layers, objects), and the result shows **Open folder**.
8. **Present.** Click **Present** for a full-screen slideshow. Use → or Space to go forward, ← to go back, Home/End to jump, and Esc to leave.
9. **Back up and share.** Use **Back up** in the project header to save one `.rdsmood` file with boards, versions and images. On another PC, double-click the file or use **Import** on the dashboard.

### Keyboard shortcuts

| Keys | Action |
|---|---|
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+C / Ctrl+X / Ctrl+V | Copy, cut, paste (Ctrl+V also pastes images from the clipboard) |
| Ctrl+D | Duplicate |
| Delete | Delete selection |
| Arrows / Shift+Arrows | Nudge 1 mm / 10 mm |
| Ctrl+G / Ctrl+Shift+G | Group / ungroup |
| Ctrl+L, Ctrl+] / Ctrl+[ | Lock, bring forward / send backward (with Shift: to front / back) |
| Ctrl+S | Save now |
| Ctrl+wheel, Ctrl+0 | Zoom, fit to screen |
| Right-click | Context menu (align, order, lock, and more) |

### Data folder and shared drive

By default, data lives in `%APPDATA%\RDSMoodboard`. It contains `rds.sqlite`, `library\` (original images), `thumbs\` and `recovery\`.

To change it, go to **Settings → Data folder** and choose **Move data to…** (copies your data) or **Open existing data folder…** (for example, a folder on the office shared drive). Only one PC can edit the shared folder at a time. Other PCs open it read-only and see a banner explaining why.

## Library import guide

Every category ships with placeholder art, so the app works on day one. You can hide the placeholders with **Hide samples** in the Library manager.

**Quick import:** in any sidebar pop-up, click **+ Import**, drag files from Explorer onto the pop-up, or press Ctrl+V. The images go into the category that is open. PNG, JPG/JPEG, WEBP and SVG are supported.

**Bulk import a folder tree:** go to **Library → Import Library → Choose folder**. Folder names are matched to segments and categories, singular or plural and in any case. Anything a folder name doesn't match is listed so you can fix it before importing. Duplicates, detected by file hash, are skipped.

```
Office Library/
├── Materials/
│   ├── Marble/
│   │   ├── Floor/
│   │   │   ├── Carrara/            → Materials › Marble › Floor, type Carrara
│   │   │   │   └── carrara-honed.jpg
│   │   │   └── botticino.jpg
│   │   └── Feature wall/
│   ├── Tiles/Kitchen backsplash/
│   ├── Wood/Walnut/
│   ├── Glass/Fluted/
│   └── Fabrics/Velvet/
├── Furniture/
│   ├── Sofa/
│   │   ├── Modern/                 → Furniture › Sofa, style Modern
│   │   │   ├── cloud-3-seater.png
│   │   │   └── boucle-curve.png
│   │   └── Art Deco/
│   └── Accent chair/
├── Lighting/
│   ├── Pendant/
│   └── Wall sconce/
├── Decor/
│   ├── Vase/
│   └── Planter/
├── Inspiration/                    → hero / inspiration images
└── Logos/
```

- The **file name** becomes the item name ("cloud-3-seater.png" becomes "Cloud 3 Seater"). You can edit the name, code, supplier, colour, finish, size, tags and optional price afterwards in the Library manager.
- **Background removal:** turn on **Remove bg** before importing JPG product photos, or click **Remove background** on an item. This makes a plain white or grey studio backdrop transparent, offline.
- **Replace image** updates every moodboard that uses the item. **Delete** warns you if the item is in use.
- **Sync between PCs:** use **Export library (.rdslib)** and **Import library**. This carries your own items, saved palettes and the brand kit.

## Develop

```bash
npm install          # also rebuilds native modules for Electron
npm run dev          # launch with hot reload
npm run gate         # lint + typecheck + unit tests + build + Playwright E2E (Linux: needs xvfb)
npm run test:cov     # unit tests with coverage
npm run dist:win     # NSIS installer + portable exe (on Windows / CI)
```

Architecture decisions and assumptions are recorded in [DECISIONS.md](DECISIONS.md), test results in [TEST_REPORT.md](TEST_REPORT.md), and changes in [CHANGELOG.md](CHANGELOG.md).

## Licences

The app is MIT. All runtime dependencies are MIT, ISC, BSD, Apache-2.0 or Zlib, and the fonts (Playfair Display, Cormorant Garamond, Montserrat, Great Vibes, Noto Sans Bengali) are SIL OFL 1.1. No GPL or AGPL code ships with the app (see DECISIONS D-1 and D-39).
