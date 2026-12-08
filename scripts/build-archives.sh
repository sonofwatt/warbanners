#!/usr/bin/env bash
# Builds each rules copy listed in archive/rules.json into dist/rules/<n>/ (see src/app/archive.ts).
# Each copy comes from its own branch: the last commit of that rules version plus the archive mode commit.
# Run after the main build, from the repository root, with GITHUB_PAGES_BASE set to the site's base (/warbanners/).
set -euo pipefail
base="${GITHUB_PAGES_BASE:-/}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
for n in $(node -e "for (const k of Object.keys(require('./archive/rules.json'))) if (/^\d+$/.test(k)) console.log(k)"); do
  branch="$(node -e "console.log(require('./archive/rules.json')['$n'])")"
  echo "rules $n from branch $branch"
  src="$work/$n"
  git init -q "$src"
  git -C "$src" fetch -q --depth=1 "$(git remote get-url origin)" "refs/heads/$branch"
  git -C "$src" checkout -q FETCH_HEAD
  (cd "$src" && npm ci --no-audit --no-fund --loglevel=error && GITHUB_PAGES_BASE="${base}rules/$n/" VITE_ARCHIVE="$n" npx vite build)
  rm -rf "dist/rules/$n"
  mkdir -p dist/rules
  cp -r "$src/dist" "dist/rules/$n"
  # The copy never registers its service worker; leave no worker file for anything to find.
  rm -f "dist/rules/$n/sw.js" "dist/rules/$n"/workbox-*.js
done
