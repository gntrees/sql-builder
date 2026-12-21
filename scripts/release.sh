#!/usr/bin/env bash
# Cut a release in two phases.
#
#   ./scripts/release.sh v0.2.0             # bump on a branch and open the PR
#   ./scripts/release.sh v0.2.0 --dry-run   # show the edits, touch nothing
#   ./scripts/release.sh v0.2.0 --finish    # after the PR merges: tag and push
#   ./scripts/release.sh v0.2.0 --quick     # phase one, gate without --full
#   ./scripts/release.sh v0.2.0 --finish --no-bump   # dispatch CI for an existing tag
#   ./scripts/release.sh v0.2.0 --finish --local-upload   # build/upload locally (fallback)
#   SQL_BUILDER_TARGET=x86_64-pc-windows-msvc ./scripts/release.sh v0.2.0 --finish --local-upload
#
# `main` is protected, so the bump cannot land as a direct push. Phase one edits
# Cargo.toml, package.json, CHANGELOG.md, README.md and engineering/release.md,
# moves `## Unreleased` to `## X.Y.Z — <date>`, runs the local gate, commits on
# `chore/release-vX.Y.Z` and opens the PR. Phase two runs on `main` after that PR
# merges: it creates the annotated tag and pushes it, starting
# `.github/workflows/release.yml`, which builds every published target and
# publishes the GitHub Release. `--no-bump` re-dispatches that workflow for an
# existing tag. `--local-upload` is the fallback when Actions is unavailable: it
# builds the host target and uploads it from this machine. Cross-compiling is not
# attempted.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

version=""
finish=0
dry_run=0
quick=0
bump=1
checks=1
allow_dirty=0
local_upload=0
target="${SQL_BUILDER_TARGET:-}"

while [ $# -gt 0 ]; do
  case "$1" in
    --finish) finish=1 ;;
    --publish) finish=1 ;; # kept so older notes keep working
    --dry-run) dry_run=1 ;;
    --quick) quick=1 ;;
    --no-bump) bump=0 ;;
    --skip-checks) checks=0 ;;
    --allow-dirty) allow_dirty=1 ;;
    --local-upload) local_upload=1 ;;
    --target)
      if [ $# -lt 2 ]; then
        echo "release: --target needs a value" >&2
        exit 2
      fi
      shift
      target="${1:-}"
      ;;
    -h|--help)
      awk 'NR == 1 { next } /^#/ { sub(/^# ?/, ""); print; next } { exit }' "$0"
      exit 0
      ;;
    -*) echo "release: unknown flag $1" >&2; exit 2 ;;
    *)
      if [ -n "$version" ]; then
        echo "release: unexpected argument $1" >&2
        exit 2
      fi
      version="$1"
      ;;
  esac
  shift
done

if [ -z "$version" ]; then
  echo "release: pass a version, e.g. ./scripts/release.sh v0.2.0" >&2
  exit 2
fi

version="${version#v}"
if ! printf '%s' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then
  echo "release: \`$version\` is not X.Y.Z" >&2
  exit 2
fi
tag="v$version"
branch="chore/release-$tag"

if [ "$bump" -eq 0 ] && [ "$finish" -eq 0 ]; then
  echo "release: --no-bump only makes sense with --finish" >&2
  exit 2
fi

resolve_target() {
  if [ -z "$target" ]; then
    target="$(rustc -vV | sed -n 's/^host: //p')"
  fi
}

if [ -n "$(git status --porcelain)" ] && [ "$allow_dirty" -eq 0 ] && [ "$dry_run" -eq 0 ]; then
  echo "release: working tree is dirty; commit first or pass --allow-dirty" >&2
  exit 1
fi

current_branch="$(git rev-parse --abbrev-ref HEAD)"
if [ "$current_branch" != "main" ] && [ "$dry_run" -eq 0 ]; then
  echo "release: run this on main, not on $current_branch" >&2
  exit 1
fi

git fetch -q origin || true
if [ "$dry_run" -eq 0 ] && [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  echo "release: main is not at origin/main; pull or reset before releasing" >&2
  exit 1
fi

# Rewrite the version in the files the release owns. Cargo.lock follows from the
# gate or the build, so it is not edited here.
edit_version() {
  python3 - "$version" "$dry_run" <<'PY'
import datetime, json, pathlib, re, sys

version, dry = sys.argv[1], sys.argv[2] == "1"
today = datetime.date.today().isoformat()

cargo = pathlib.Path("Cargo.toml")
text = cargo.read_text()
match = re.search(r'(?ms)^\[workspace\.package\].*?^version = "([^"]+)"', text)
if not match:
    print("Cargo.toml       no [workspace.package] version", file=sys.stderr)
    sys.exit(1)
old = match.group(1)
updated = re.sub(
    r'(?ms)(^\[workspace\.package\].*?^version = ")[^"]+(")',
    lambda m: f"{m.group(1)}{version}{m.group(2)}",
    text,
    count=1,
)
if updated != text and not dry:
    cargo.write_text(updated)
print(f"Cargo.toml       {old} -> {version}")

package = pathlib.Path("package.json")
text = package.read_text()
pkg_old = json.loads(text)["version"]
updated = re.sub(
    r'(?m)^(  "version": ")[^"]+(")',
    lambda m: f"{m.group(1)}{version}{m.group(2)}",
    text,
    count=1,
)
if updated == text and pkg_old != version:
    print("package.json     could not find the top-level version line", file=sys.stderr)
    sys.exit(1)
if updated != text and not dry:
    package.write_text(updated)
print(f"package.json     {pkg_old} -> {version}")

changelog = pathlib.Path("CHANGELOG.md")
text = changelog.read_text()
if not re.search(r"(?m)^## Unreleased$", text):
    print("CHANGELOG.md     no `## Unreleased` section", file=sys.stderr)
    sys.exit(1)
updated = re.sub(r"(?m)^## Unreleased$", f"## {version} — {today}", text, count=1)
if not dry:
    changelog.write_text(updated)
print(f"CHANGELOG.md     Unreleased -> {version} — {today}")

for name in ("README.md", "engineering/release.md"):
    path = pathlib.Path(name)
    if not path.exists():
        continue
    text = path.read_text()
    updated, count = re.subn(rf"v{re.escape(old)}\b", f"v{version}", text)
    if count and not dry:
        path.write_text(updated)
    if count:
        print(f"{name:<16} {count} example command(s) -> v{version}")
PY
}

# Release notes for this version, taken from CHANGELOG.md.
release_notes() {
  awk -v v="## $version " 'index($0, v) == 1 { on = 1; next } on && /^## / { exit } on' CHANGELOG.md
}

build_artifact() {
  echo "==> building sql-builder $version for $target"
  cargo build --release --bin sql-builder --target "$target"

  bin="target/$target/release/sql-builder"
  if [ -f "$bin.exe" ]; then
    bin="$bin.exe"
  fi
  if [ ! -f "$bin" ]; then
    echo "release: $bin not found" >&2
    exit 1
  fi

  dist="$root/dist"
  name="sql-builder-$target"
  stage="$dist/$name"
  rm -rf "$stage"
  mkdir -p "$stage"
  cp "$bin" "$stage/"
  if [ -f README.md ]; then cp README.md "$stage/"; fi
  if [ -f LICENSE ]; then cp LICENSE "$stage/"; fi

  case "$target" in
    *windows*)
      archive="$dist/$name.zip"
      rm -f "$archive"
      python3 - "$stage" "$archive" <<'PY'
import os, sys, zipfile
stage, archive = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as zf:
    for entry in sorted(os.listdir(stage)):
        zf.write(os.path.join(stage, entry), os.path.join(os.path.basename(stage), entry))
PY
      ;;
    *)
      archive="$dist/$name.tar.gz"
      tar -C "$dist" -czf "$archive" "$name"
      ;;
  esac

  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$dist" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
  else
    (cd "$dist" && shasum -a 256 "$(basename "$archive")" > "$(basename "$archive").sha256")
  fi

  echo "==> wrote $archive"
  echo "    $(cat "$archive.sha256")"
}

if [ "$finish" -eq 1 ]; then
  # ---------------------------------------------------------------- phase two
  if [ "$bump" -eq 1 ]; then
    have="$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)"
    if [ "$have" != "$version" ]; then
      echo "release: Cargo.toml is $have, not $version; merge the release PR first" >&2
      exit 1
    fi
  fi

  tag_exists=0
  if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
    tag_exists=1
    if [ "$bump" -eq 1 ]; then
      echo "release: tag $tag already exists; pass --no-bump to rebuild its artifacts" >&2
      exit 1
    fi
  fi

  if [ "$bump" -eq 0 ] && [ "$tag_exists" -eq 0 ]; then
    echo "release: tag $tag does not exist; omit --no-bump to create and push it" >&2
    exit 1
  fi

  if [ "$dry_run" -eq 1 ]; then
    if [ "$local_upload" -eq 1 ]; then
      resolve_target
      if [ "$tag_exists" -eq 1 ]; then
        echo "dry run: would rebuild $target for the existing tag $tag and upload"
      else
        echo "dry run: would tag $tag at HEAD, build $target, push the tag and upload"
      fi
    elif [ "$bump" -eq 0 ]; then
      echo "dry run: would dispatch the release workflow for the existing tag $tag"
    elif [ "$tag_exists" -eq 1 ]; then
      echo "dry run: would push the existing tag $tag"
    else
      echo "dry run: would tag $tag at HEAD and push it"
    fi
    exit 0
  fi

  if [ "$local_upload" -eq 0 ]; then
    if [ "$bump" -eq 0 ]; then
      if command -v gh >/dev/null 2>&1; then
        echo "==> dispatching release workflow for $tag"
        gh workflow run release.yml -f "tag=$tag"
        echo "==> workflow dispatched; follow the run in the Actions tab"
      else
        echo "gh is not installed; dispatch the release workflow by hand:"
        echo "  gh workflow run release.yml -f tag=$tag"
      fi
      exit 0
    fi
    if [ "$tag_exists" -eq 0 ]; then
      git tag -a "$tag" -m "v$version"
      echo "==> tagged $tag at $(git rev-parse --short HEAD)"
    fi
    echo "==> pushing $tag"
    git push origin "$tag"
    echo
    echo "==> the release workflow now builds every target and publishes the GitHub Release"
    echo "    follow it in the Actions tab; if Actions is unavailable, rerun with --local-upload"
    exit 0
  fi

  if [ "$tag_exists" -eq 0 ]; then
    git tag -a "$tag" -m "v$version"
    echo "==> tagged $tag at $(git rev-parse --short HEAD)"
  fi

  resolve_target
  build_artifact

  echo "==> pushing $tag"
  git push origin "$tag"

  if command -v gh >/dev/null 2>&1; then
    notes="$(mktemp)"
    {
      echo "# sql-builder $version"
      echo
      release_notes
      echo
      echo "Target: \`$target\`."
      echo
      echo "The archive contains \`sql-builder\` (Windows: \`sql-builder.exe\`), \`README.md\`, and"
      echo "\`LICENSE\`; a matching \`.sha256\` file is attached."
    } > "$notes"
    if gh release view "$tag" >/dev/null 2>&1; then
      gh release upload "$tag" "$archive" "$archive.sha256" --clobber
      gh release edit "$tag" --title "sql-builder $version" --notes-file "$notes"
    else
      gh release create "$tag" "$archive" "$archive.sha256" \
        --title "sql-builder $version" \
        --notes-file "$notes"
    fi
    rm -f "$notes"
    echo "==> published $tag"
  else
    echo
    echo "gh is not installed; upload by hand with:"
    echo "  gh release create $tag dist/$(basename "$archive") dist/$(basename "$archive").sha256"
  fi
  exit 0
fi

# ------------------------------------------------------------------ phase one
if ! grep -qx '## Unreleased' CHANGELOG.md; then
  echo "release: CHANGELOG.md has no \`## Unreleased\` section to turn into $version" >&2
  exit 1
fi

if git rev-parse -q --verify "refs/heads/$branch" >/dev/null; then
  echo "release: branch $branch already exists; delete it first" >&2
  exit 1
fi

echo "==> bumping to $version on $branch"
edit_version

if [ "$checks" -eq 1 ] && [ "$dry_run" -eq 0 ]; then
  echo "==> local gate"
  if [ "$quick" -eq 1 ]; then
    ./scripts/check.sh
  else
    ./scripts/check.sh --full
  fi
fi

if [ "$dry_run" -eq 1 ]; then
  echo
  echo "dry run: would create $branch, commit the bump and open the PR"
  exit 0
fi

git switch -q -c "$branch"
for owned in Cargo.toml Cargo.lock CHANGELOG.md package.json README.md engineering/release.md; do
  if [ -e "$owned" ]; then
    git add "$owned"
  fi
done
for generated in drizzle/playground/evidence.json drizzle/playground/usage.json; do
  if [ -f "$generated" ]; then
    git add "$generated"
  fi
done
if git diff --cached --quiet; then
  echo "release: the bump produced no changes" >&2
  exit 1
fi
git commit -q -m "release: $version"

echo "==> pushing $branch"
git push -q -u origin "$branch"

if command -v gh >/dev/null 2>&1; then
  body="$(mktemp)"
  {
    echo "Bumps the workspace to $version and moves \`## Unreleased\` in \`CHANGELOG.md\`"
    echo "to \`## $version — $(date +%F)\`. The local gate passed before this commit."
    echo
    echo "After this merges, run \`./scripts/release.sh $tag --finish\` on \`main\` to"
    echo "tag the merge commit and let the release workflow publish the artifacts."
  } > "$body"
  gh pr create --base main --head "$branch" --title "release: $version" --body-file "$body"
  rm -f "$body"
  echo
  echo "==> next: merge the PR, then ./scripts/release.sh $tag --finish"
else
  echo
  echo "gh is not installed; open the PR by hand, then run:"
  echo "  ./scripts/release.sh $tag --finish"
fi
