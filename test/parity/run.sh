#!/usr/bin/env bash
# Opt-in: requires npm registry access. Nothing is installed in the repository.
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fixture="${1:-esm}"
if [[ ! -d "$repo/test/fixtures/$fixture" ]]; then
  echo "Unknown fixture: $fixture" >&2
  exit 2
fi
if [[ ! -f "$repo/dist/cli.js" ]]; then
  echo 'Build ts-resolve-paths first: pnpm build' >&2
  exit 2
fi
work="$(mktemp -d "${TMPDIR:-/tmp}/ts-resolve-paths-parity.XXXXXX")"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/tools" "$work/ts6" "$work/ts7"
printf '{"private":true}\n' > "$work/tools/package.json"
npm install --prefix "$work/tools" --no-audit --no-fund --ignore-scripts typescript@6 resolve-tspaths
cp -R "$repo/test/fixtures/$fixture/." "$work/ts6/"
cp -R "$repo/test/fixtures/$fixture/." "$work/ts7/"
(
  cd "$work/ts6"
  "$work/tools/node_modules/.bin/tsc" -p .
  "$work/tools/node_modules/.bin/resolve-tspaths"
)
(
  cd "$work/ts7"
  "$repo/node_modules/.bin/tsc" -p .
  node "$repo/dist/cli.js"
)
echo "Differences for $fixture (TS 6 + resolve-tspaths versus TS 7 + ts-resolve-paths):"
status=0
diff -ru "$work/ts6/dist" "$work/ts7/dist" || status=$?
if [[ "$status" -eq 0 ]]; then
  echo 'No differences.'
fi
exit "$status"
