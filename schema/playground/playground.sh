#!/usr/bin/env bash
# Build the schema codegen playground locally. This is intentionally not wired
# into the automatic CI jobs: it is static and cheap, but still a developer
# artifact.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

if [ ! -x .lt/venv/bin/python ]; then
  python3 -m venv .lt/venv
fi

bun schema/playground/build.ts "$@"

git diff --exit-code -- schema/playground/evidence.json || {
  echo "schema playground: evidence changed; commit the regenerated file" >&2
  exit 1
}
