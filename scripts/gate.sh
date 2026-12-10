#!/usr/bin/env bash
# Milestone gate: lint + typecheck + unit tests + build + E2E. Exits non-zero on any failure.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run lint
npm run typecheck
npm run test
npm run build >/dev/null
if [ "$(uname)" = "Linux" ] && [ -z "${DISPLAY:-}" ]; then xvfb-run -a npx playwright test; else npx playwright test; fi
