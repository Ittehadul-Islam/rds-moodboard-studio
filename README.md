# RDS Moodboard Studio

Offline Windows desktop app for interior-design moodboards. Work in progress (see CHANGELOG.md); full README comes with M7.

## Develop
```bash
npm install          # also rebuilds native modules for Electron
npm run dev          # launch with hot reload
npm run check        # lint + typecheck + unit tests
npm run test:e2e     # build + Playwright Electron tests (Linux: prefix with xvfb-run -a)
npm run dist:win     # NSIS installer + portable exe (run on Windows / CI)
```
