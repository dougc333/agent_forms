#!/usr/bin/env bash
# Two Vercel projects build from this repo, and both start in this folder. This builds the site of the project that asks.
# A deploy from inside a site's own folder does not use this file, only the vercel.json there.
set -euo pipefail
case "${VERCEL_PROJECT_ID:-}" in
  prj_7kFs16tPhcmDaV3RclWJLhH9cFaI) site=filled_forms/ui ;;  # agent-forms-filled-forms
  prj_M1iDG2xjpSmHkusvjeYI9bJd6Djs) site=onpolicy/ui ;;      # agent-forms-onpolicy
  *) echo "Unknown Vercel project '${VERCEL_PROJECT_ID:-}'. Add it to vercel-build.sh." >&2; exit 1 ;;
esac
echo "Building $site"
(cd "$site" && npm ci && npm run build)
rm -rf dist
cp -R "$site/dist" dist
