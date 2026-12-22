# Releasing `sql-builder`

A pushed `v*` tag is the normal release path. `.github/workflows/release.yml`
builds every published target, then attaches the archives and their `.sha256`
files to the GitHub Release for the tag, creating the release when it is absent.
The release title is `sql-builder X.Y.Z`, and the notes come from the matching
`CHANGELOG.md` section. CI is the only publisher: `scripts/release.sh --finish`
only creates and pushes the tag. `--local-upload` is the explicit fallback when
Actions is unavailable or when you need to rebuild a single host target. No npm
package is published.

`Cargo.toml` `[workspace.package].version` is the single source of truth for
the version; `package.json` is synced to it by the release script.

## Published targets

| Target | Runner | Archive |
|---|---|---|
| `x86_64-unknown-linux-gnu` | `ubuntu-latest` | `sql-builder-<target>.tar.gz` |
| `aarch64-unknown-linux-gnu` | `ubuntu-24.04-arm` (native) | `sql-builder-<target>.tar.gz` |
| `x86_64-pc-windows-msvc` | `windows-latest` | `sql-builder-<target>.zip` |
| `aarch64-apple-darwin` | `macos-15-intel` | `sql-builder-<target>.tar.gz` |
| `x86_64-apple-darwin` | `macos-15-intel` | `sql-builder-<target>.tar.gz` |

Each archive contains the `sql-builder` binary (`sql-builder.exe` on Windows),
`README.md`, and `LICENSE`. The adjacent `.sha256` file holds the digest of the
archive. The file name is `sql-builder-<target>.<ext>`, the same naming
`scripts/release.sh` uses.

The arm64 Linux job runs natively on GitHub's arm64 runner. This repository is
public, where that runner is free, so no `cross`, `cargo-zigbuild`, Docker, or
cross linker is involved, and the binary links against the runner's own glibc.
If the repository moves to a plan without arm64 runners, remove that matrix entry
until a reproducible cross toolchain exists. Shipping a Darwin-built or
glibc-mismatched binary is worse than omitting the target.

## Workflow triggers

- **Tag push** (`v*`) — the normal path. Phase two of `scripts/release.sh`
  pushes the tag, which starts this workflow.
- **Manual dispatch** — rebuilds the full matrix for an existing tag, for
  example after a runner outage or a failed upload. The tag must already exist.
  `scripts/release.sh vX.Y.Z --finish --no-bump` dispatches it for you.

The `attach` job downloads all build artifacts and then either uploads them with
`gh release upload --clobber` or creates the release with `gh release create`,
taking notes from the matching `CHANGELOG.md` section. A failed build prevents
the release step, so a partial matrix is not published silently.

## Commands

```sh
./scripts/release.sh v0.2.0              # bump on a branch, open a PR
./scripts/release.sh v0.2.0 --dry-run    # print the plan, touch nothing
./scripts/release.sh v0.2.0 --finish     # after the PR merges: tag and push
./scripts/release.sh v0.2.0 --finish --no-bump   # dispatch CI for an existing tag
./scripts/release.sh v0.2.0 --finish --local-upload   # fallback: build/upload locally
./scripts/release.sh v0.2.0 --quick      # phase one, gate without --full
SQL_BUILDER_TARGET=x86_64-pc-windows-msvc ./scripts/release.sh v0.2.0 --finish --local-upload
```

## Two phases

`main` only accepts changes through PRs, so a version bump cannot be a direct
push. A release is split in two:

1. **Phase one** (no flag) — runs on a clean `main` identical to
   `origin/main`. The script bumps
   `Cargo.toml` `[workspace.package].version` and `package.json` to `X.Y.Z`,
   moves `## Unreleased` in `CHANGELOG.md` to `## X.Y.Z — date`, updates the
   command examples in `README.md` and `engineering/release.md`, runs the local
   gate (`./scripts/check.sh --full`; `--quick` uses the default gate), commits
   on the `chore/release-vX.Y.Z` branch, then opens a PR.
2. **Phase two** (`--finish`) — runs on `main` after that PR merges. The script
   verifies `Cargo.toml` is already `X.Y.Z`, creates an annotated tag at the
   merge commit, pushes the tag, and exits. The tag starts the CI workflow,
   which builds the full matrix, takes the release notes from `CHANGELOG.md`,
   and creates or updates the GitHub release.

`--no-bump` only applies to phase two: it skips the version check and
re-dispatches `release.yml` for an existing tag (`gh workflow run release.yml
-f tag=vX.Y.Z`), or prints the manual dispatch command when `gh` is absent.
`--local-upload` is the explicit fallback: it builds the host target (or
`SQL_BUILDER_TARGET`), pushes the tag when it is new, and creates or updates the
release with the same asset names and note format as CI, limited to the target
it uploads. Phase one always runs the gate unless `--dry-run`.

The output in `dist/`:

```
sql-builder-<target>.tar.gz          (Windows: sql-builder-<target>.zip)
sql-builder-<target>.tar.gz.sha256
```

The target name follows the Rust triple, e.g. `x86_64-unknown-linux-gnu`.

## Local cross-compile limits

CI builds every published target natively, so cross-compiling is only relevant
if you are rebuilding by hand with `SQL_BUILDER_TARGET`.

| Target | Local `--local-upload` | CI |
|---|---|---|
| `x86_64-unknown-linux-gnu` | Any Linux | `ubuntu-latest` |
| `aarch64-unknown-linux-gnu` | Linux + cross linker (`gcc-aarch64-linux-gnu`) | native `ubuntu-24.04-arm` |
| `x86_64-pc-windows-msvc` | Windows, or Linux with `cargo-xwin`/mingw | native `windows-latest` |
| `aarch64-apple-darwin`, `x86_64-apple-darwin` | macOS only; the Apple SDK may not be redistributed | `macos-15-intel` |

The local script never cross-compiles on its own. Set `SQL_BUILDER_TARGET` only
when the toolchain for that target is installed.
