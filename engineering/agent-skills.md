# Agent skills & PR flow

Agent skills used when working on this repo. The skills live in
`~/.agents/skills/` (user level), **not** in the repo: they are not built,
they do not affect the package, and they are not needed to use the CLI or the
generated builders.

They are recorded here so the next person (or the next session) knows what is
available, which models are used, and what is deliberately not installed.

## Installed

| Skill | Trigger | Contents |
|---|---|---|
| `sol-loop` | "sol loop" | Reviews **changes** in a bounded loop (3 rounds, at most 5) by one cheap reviewer, with a finding ledger of `blocker`/`should`/`nit`. |
| `code-audit` | "audit kode" | Audits **existing code** (no diff), one unit per session, using the same cheap reviewer as `sol-loop`. Results go to `engineering/audit/<YYYY-MM>.md`. |
| `file-pr` | "file a PR" | Opens a concise PR: the problem first, not an inventory of changes. |
| `babysit-pr` | "babysit" | Waits on a PR's CI and review, then fixes the real findings. |
| `leaving-pr-comments` | automatic | Formats comments an agent leaves on your behalf. |
| `takeover` | "takeover …" | Takes over another PR, branch, or agent thread without removing the original author's credit. |
| `modernize` | "modernize" | Keeps an old PR/branch relevant: rebase, check whether the idea is still needed, then `MODERNIZE` / `REWORK` / `CLOSE`. |
| `research` | research requests | Researches one topic against primary sources and saves the result as Markdown in the repo. |
| `grilling` | "grill me" | Repeated interviewing to test a plan or decision before it is built. |
| `karpathy-guidelines` | writing/reviewing code | Behavioral rules so changes stay small, assumptions are explicit, and success criteria are clear. |
| `agent-browser` | web automation | Drives a browser to test web apps, take screenshots, or inspect pages. |

## Model policy

Reviewer work — `sol-loop` and `code-audit` — uses the
**`opencode-go`** subscription with cheap models: not free models, not flagship models.

| Order | Model | USD per 1M tokens (in/out) |
|---|---|---|
| Primary | `opencode-go/deepseek-v4.1-flash` | 0.15 / 0.60 |
| Fallback 1 | `opencode-go/mimo-v2.6-flash` | 0.14 / 0.28 |
| Fallback 2 | `opencode-go/qwen3.8-flash` | 0.15 / 0.47 |

The rules:

- The reviewer runs as a **read-only** subagent; it may not edit, commit, push,
  or start another subagent.
- Do not use `-free` models, contributor/alpha variants, or flagship models.
  If all three models above cannot run, report the blockage — do not move up to
  an expensive model without permission.
- Skills never change the main session's model.
- These models are cheap but **not free**, so the round cap (3, at most 5)
  limits cost as well as time and noise.

## Workflow: every change goes through a PR

`main` only accepts changes through pull requests.

| Step | Rule |
|---|---|
| Branch | `feat/…`, `fix/…`, `docs/…`, `chore/…`, `ci/…` — short, single-purpose. `experiment/…` is for spikes that may not land. |
| PR title | Commit style: `area: sentence`, e.g. `schema: reject enum arrays in DMMF`, `drizzle: fix set-op operand wrapping`. The title becomes the commit message on squash. Areas include `schema:`, `drizzle:`, `playground:`, `docs:`, `ci:`, `chore:`. |
| Local gate | `./scripts/check.sh` (default) for code changes; `--full` adds the database roundtrip, playgrounds, schema playground, and site verify; `--refresh` is `--full` but regenerates the playground evidence (`drizzle/playground/evidence.json` + `usage.json`, schema playground without `--check`). See the gates table below. A Markdown-only change (`*.md` only) may skip the local gate, and say so in the PR description. **Fast path:** docs/site-only changes (only `docs/**` and/or `site/**`) skip both the local gate and the mandatory review; say so in the PR description. The Markdown-only exception above skips the local gate only; it does not exempt review unless every path is docs/site-only. |
| Review (mandatory) | Every PR that is **not** docs/site-only (only `docs/**` and/or `site/**`) must pass the review flow below before merge, including `crates/**`, `drizzle/**`, `schema/**`, `tools/**`, `scripts/**`, `.github/**`, and Markdown changes outside `docs/**`/`site/**` (e.g. `README.md`, `AGENTS.md`, `engineering/**`, `CHANGELOG.md`). **Docs/site-only PRs are exempt from review**; all required checks still apply. For `crates/**`, `drizzle/**`, `schema/**`, `tools/**`, and `scripts/**`, the PR body also needs the `sol-loop:` marker and a `CHANGELOG.md` entry checked by `pr policy`. |
| Merge | Squash merge, branch deleted automatically. `main` stays linear. Required checks must always pass. Non-docs/site PRs: only merge after the mandatory review is complete, an `APPROVE` verdict is recorded for the reviewed head, and every `blocker`/`should` finding is resolved. Docs/site-only PRs: merge once all required checks pass; no review or `APPROVE` required. |
| Required checks | `schema`, `parity`, `rust (ubuntu)`, `rust (windows-latest)`, `site`, `pr policy`, `actionlint`. All run on every PR (including docs-only); heavy jobs detect touched paths inside the job and skip heavy steps when nothing relevant changed, so no required check stays "Expected". |
| Ad-hoc / scheduled | `playground` runs nightly (cron `0 19 * * *` UTC) and on manual dispatch; `database (postgres + mysql)` is manual `workflow_dispatch`; `release` runs on pushed `v*` tags and manual dispatch. |
| Release | Two phases, see [release.md](release.md): `scripts/release.sh vX.Y.Z` opens the bump PR; after merge `scripts/release.sh vX.Y.Z --finish` tags and pushes, and CI publishes the release. `--local-upload` is the fallback. |
| Docs site | GitHub Actions Pages is the primary deploy path: `site.yml` builds on every PR and deploys on push to `main` (and `workflow_dispatch`). Custom domain `sql-builder.gntrees.com` via a generated CNAME in `site/dist/client`. |

Because every PR runs at least one job, the workflows deliberately do not use
`paths-ignore`: a documentation PR that triggers no job would hang in
"Expected" status forever. Each job that backs a required check is marked
`continue-on-error: true` so a failing job does not fail the workflow run or
email the actor; the job's own check run still reports failure and branch
protection blocks merge. Non-required jobs such as `deploy site` and
`database (postgres + mysql)` stay unmarked.

## Gates

The local gate is `scripts/check.sh`. It never uses npm, yarn, or Bun; the
oracle boundary (`tools/oracle/**`) and Prisma run on Node. The gate checks that
the pinned Lingua Tungga compiler is available and tells you to run
`pnpm run lt:pin` when it is missing.

| Change | Run |
|---|---|
| Default local gate | `./scripts/check.sh` — `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`, `pnpm run schema:check`, `pnpm run drizzle:verify` |
| Full local gate | `./scripts/check.sh --full` — default plus `drizzle/verify-db.sh`, `pnpm run playground`, schema playground (`cargo run --quiet --bin sql-builder -- playground schema --check`), `pnpm run site:verify` (needs Docker, Go, Node.js 22.12+) |
| Refresh evidence | `./scripts/check.sh --refresh` — `--full` but regenerates `drizzle/playground/evidence.json` + `usage.json` and runs the schema playground without `--check` |
| Schema pipeline (`crates/schema/**`, `schema/schema.json`) | `cargo test -p sql-builder-schema` and `pnpm run schema:check` |
| Drizzle port (`drizzle/**`) | `pnpm run drizzle:verify` |
| Database roundtrip | `drizzle/verify-db.sh` (or `pnpm run drizzle:db`; needs Docker) |
| Playground / evidence | `pnpm run playground`, `pnpm run schema:playground` |
| Rust workspace (`crates/**`) | `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace` |
| Public site (`site/**`) | `pnpm run site:verify` (needs `generated/drizzle/typescript`; run `pnpm run drizzle:build` first) |
| Frozen oracle refresh | `pnpm run oracle:differential`, `pnpm run oracle:db` (explicit re-record, Node + tsx, oracle boundary only) |
| Aliases | `pnpm run gates:fast` = default; `pnpm run verify:all` = `--full` |
| Before a release | `./scripts/check.sh --full` (unless `--quick`) |
| Before a push | `./scripts/check.sh` (default), or `pnpm run hooks:install` to enable `.githooks/pre-push`, which runs `scripts/check.sh` |
| Shell script | `bash -n <script>` |

`pnpm run lt:pin` runs `scripts/lt-pin.sh` and builds the compiler pin into
`.lt/bin/lt`; run it once per checkout (or after the pin changes).

The LT compiler is pinned to 0.17.3 (`c1505b3e2492647162f677173b6da31c9c094a6c`,
34 commits after tag `v0.17.3`, with import v5 and explicit `std` packages).
The Rust CLI resolves `LT_BIN`, then `lt` on `PATH`, then `.lt/bin/lt`, then a
sibling `gntrees-lingua-tungga` checkout.

Generated schema files are canonical codegen output, not `lt fmt` output. The
pinned 0.17.3 formatter and newer local builds disagree on line breaking, so
the gate compares codegen output byte-for-byte instead of formatting it.

Oracle fixtures are only re-recorded explicitly with `pnpm run oracle:differential`
or `pnpm run oracle:db`; they are never refreshed implicitly by the gate.

## Review before merge

### Docs/site fast path (no review)

A PR whose diff touches **only** `docs/**` and/or `site/**` is a docs/site-only
change and skips the mandatory review below:

- Before starting a reviewer, run `git diff --name-only <base>...<head>`; if
  every path starts with `docs/` or `site/`, stop—do not run `sol-loop`.
- No `sol-loop`, no reviewer, no `APPROVE` verdict, no round budget.
- No local `./scripts/check.sh`; run `pnpm run site:verify` only as a quick local
  sanity check if it helps.
- Squash merge once all required checks pass. Do not wait on review or on the
  long local gate.
- Every other path — including `crates/**`, `drizzle/**`, `schema/**`,
  `tools/**`, `scripts/**`, `.github/**`, `engineering/**`, `README.md`,
  `AGENTS.md`, and `CHANGELOG.md` — is **not** docs/site-only and uses the full
  path below.

### Non-docs/site changes (mandatory)

Every PR that is not docs/site-only must be reviewed before it is merged —
there is no CI-only merge:

1. Run the `sol-loop` skill (trigger: `sol loop`) on the PR diff
   (`git diff <base>...<head>`) with the cheap `opencode-go` reviewer from the
   Model policy table above, in order: primary
   `opencode-go/deepseek-v4.1-flash`, fallback 1
   `opencode-go/mimo-v2.6-flash`, fallback 2
   `opencode-go/qwen3.8-flash`. The reviewer is read-only and gets the base,
   intent, and check results. Capped at 3 rounds per PR (5 for security, data
   loss, or concurrency).
2. A `blocker` or `should` finding is resolved only when it is fixed in the
   diff or the reviewer explicitly accepts the disagreement backed by concrete
   evidence. An unresolved dispute after two replies, or the end of the round
   budget, blocks merge until the user explicitly decides. Nits may be declined
   and listed as follow-up.
3. Record the review in the PR description or a PR comment before merge:
   reviewer model, rounds, verdict, and any declined findings. Merge requires a
   recorded `APPROVE` verdict for the reviewed head with no open `blocker` or
   `should` findings.
4. If the PR head changes after review, re-review the new head. If the review
   cannot run, report the blocker and do not merge.

## PR policy check

`.github/workflows/pr-policy.yml` (job name `pr policy`) enforces the
machine-checkable rules for PRs that touch `crates/**`, `drizzle/**`,
`schema/**`, `tools/**`, or `scripts/**`:

- **sol-loop marker** — the PR body contains a line matching `sol-loop: clean`,
  `sol-loop: fixed — …`, or `sol-loop: skipped — …`. The `no-sol-loop` label is
  the escape hatch.
- **Changelog** — the PR touches `CHANGELOG.md`; the entry goes under
  `## Unreleased`. The `no-changelog` label is the escape hatch.

PRs that touch only `docs/**` and/or `site/**` do not trigger either check.
`.github/**` changes still require review by policy but do not trigger the
marker/changelog check. The PR template records the marker and the gate.

## Branch protection

Apply the required checks to `main` with:

```sh
gh api -X PUT repos/gntrees/sql-builder/branches/main/protection \
  -H "Accept: application/vnd.github+json" \
  --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "schema",
      "parity",
      "rust (ubuntu)",
      "rust (windows-latest)",
      "site",
      "pr policy",
      "actionlint"
    ]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null
}
JSON
```

No required PR review count: review is enforced through the policy marker above.
The names match the job names in `.github/workflows/*.yml`; update the list when
a required job is renamed.

## Recommended usage

- **When there is no diff but you want certainty**: `audit kode` on one unit from
  `engineering/audit/README.md`; the order is already arranged by risk.
- **When work is parallel**: `takeover` when another thread has already started
  something that must be finished here.
- **When a branch/PR is behind**: `modernize` before redoing anything.

## Parallel threads

This repo has at times been worked on by several sessions/threads at once. The
rules:

- Before committing, run `git status --short` and `git log --oneline -5`.
  Commit only the files **you** created or modified in this session.
- Changes in the working tree that are not yours: do not commit them, do not
  stash them, do not discard them. Report them and let their owner handle it.
- Do not `push --force` to `main`. Rebase only on your own branch, with
  `--force-with-lease` against the head you observed.
- One PR per change. Do not stack several goals on one branch.
- If a tag or release appears that you did not create, check
  `git ls-remote --tags origin` and `gh release view <tag>` before publishing
  anything — a local tag may not have been pushed yet.

## Code audit

`code-audit` reads `engineering/audit/README.md` for the unit order, runs that
unit's covering gate, and appends findings to `engineering/audit/<YYYY-MM>.md`.
It is a reading of unchanged code, not a substitute for the gates above. Audit
sessions record findings; fixes are separate changes with their own PR.

## Deliberately not installed

| Skill | Reason |
|---|---|
| `council` | Needs three different providers (Claude, GPT, Gemini); conflicts with the decision to use "a single `opencode-go` subscription only". |
| `full-send`, `full-stop` | Give blanket permission to merge without the mandatory review rule for non-docs/site changes (the docs/site fast path is already exempt). |

## Maintenance

- Original source: <https://github.com/t3dotgg/tstack/tree/main/skills>
- The files are in `~/.agents/skills/<name>/SKILL.md`. New sessions load them
  automatically; nothing needs a restart other than starting a session.
- Adaptations made during installation: `sol-loop` and `code-audit` use the three
  cheap `opencode-go` models above (not GPT Sol); `code-audit` was written for
  this repo; `file-pr`/`babysit-pr` are adjusted to the required checks and
  squash workflow here. Update this file when triggers, required checks, or
  gates change.
