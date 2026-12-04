#!/usr/bin/env bash
# Build the Lingua Tungga compiler at the commit the gates expect and install
# it as the repo-local `lt` (`.lt/bin/lt`), which the CLI already prefers after
# LT_BIN and PATH.
#
# Keep LT_COMMIT in sync with the `ref:` used by .github/workflows/*.yml.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

commit="${LT_COMMIT:-13fe9e6c15eb29517ca78c033db307d52bba0998}"
src="$root/.lt/lt-src"
bin="$root/.lt/bin/lt"
marker="$root/.lt/bin/lt.commit"

if [ "${1:-}" != "--force" ] && [ -x "$bin" ] && [ "$(cat "$marker" 2>/dev/null || true)" = "$commit" ]; then
  echo "lt pin ok: $commit ($bin)"
  exit 0
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "lt:pin: cargo is required" >&2
  exit 1
fi

if [ ! -d "$src/.git" ]; then
  echo "lt:pin: cloning gntrees/lingua-tungga into .lt/lt-src" >&2
  git clone --quiet --filter=blob:none --no-checkout https://github.com/gntrees/lingua-tungga.git "$src"
fi

git -C "$src" fetch --quiet origin "$commit"
git -C "$src" checkout --quiet --detach "$commit"

echo "lt:pin: building $commit" >&2
cargo build --release --manifest-path "$src/Cargo.toml" --bin lt

mkdir -p "$(dirname "$bin")"
cp "$src/target/release/lt" "$bin"
printf '%s\n' "$commit" > "$marker"
echo "lt pinned at $commit -> $bin"
