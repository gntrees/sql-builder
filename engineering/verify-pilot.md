# Formal-verification pilot evidence (D12)

Date: 2026-12-30. Compiler pin: Lingua Tungga `c1505b3e2492647162f677173b6da31c9c094a6c` (`v0.17.3-34`,
34 commits after tag `v0.17.3`; main with import v5 + explicit stdlib; Cargo version still 0.17.3).

## Pilot changes

- New package `drizzle/src/verify_pilot.lt` (kept separate so existing drizzle
  generated outputs are unchanged):
  - 5 `export api` procedures with contracts:
    `clamp_limit`, `is_identifier_start`, `is_identifier_part`,
    `is_optional_placeholder`, `is_quote_byte`. `clamp_limit` clamps to
    [1, 1000] with bounds and endpoint contracts rather than restating its body.
  - 1 `verify.model`: `placeholder_model` over `QuoteState { question, dollar }`
    with `QuoteMode { Question, Dollar }` actions and `set_question`/`set_dollar`
    transitions, checking `s.question != s.dollar`.
- Compiler pin advanced from `6035f662fbf74bbc9b6b89310b82b3219fb8e09a` to `c1505b3e2492647162f677173b6da31c9c094a6c` in `scripts/lt-pin.sh`,
  `.github/workflows/*.yml`, and current pin references. The migration moved all LT
  sources, generated schema packages, pin probe, and playground cases to import v5
  with explicit `std` imports. Probe fingerprint `drizzle/pin/probe.sha256` still
  matches `43560b9b8ea10e019a74a0e7d74a68590237f1ad654cf6f801acde6ce6f25ef0`
  (`43560b9b8ea1...`; re-recording the probe produced the same emitted package).
  Differential oracle fixture re-recorded against drizzle-orm (75 cases, package
  `5ad5df2573bd`; cases SQL/params unchanged, only the package hash moved from
  `f4454bf02f64`). Playground evidence stayed current on refresh (41 cases, 41
  features, 0 failing) and schema playground evidence stayed current (10 cases,
  0 failing).

## Gate D12 measurements

Runs executed on the pilot machine with the new `lt` binary; `drizzle/verify.sh`
now runs the strict all-level pilot gate so it cannot rot on future pin bumps:

| Loop | Command | Result | Time |
|---|---|---|---|
| 1 — Contracts | `lt verify --json --level contracts -t ts --seeds 100 drizzle/src/verify_pilot.lt` | 5 api procedures / 6 clauses `tested`; 0 failed, 0 unknown; receipt consumed | 0.249 s |
| 2 — Model | `lt verify --json --level model drizzle/src/verify_pilot.lt` | `verify_pilot.placeholder_model#model` `proven`; receipt consumed | 0.009 s |
| 3 — Strict all-level | `lt verify --json --level all --solver builtin --strict --seeds 100 drizzle/src/verify_pilot.lt` | all 6 clauses `proven`/`tested` (13 obligations: 7 `proven` incl. model, 6 `tested`), exit 0; receipt consumed | 0.264 s |

Additional loop: after the import-v5 migration the differential gate surfaced a
stale package fingerprint; re-recorded 75 differential cases
(`tools/oracle/record-differential.sh`), then `pnpm run drizzle:verify` passed,
playground evidence refreshed cleanly, schema playground check passed, and
`./scripts/check.sh` (with `LT_BIN` set to the new compiler) passed.

## Gate checklist

- [x] **Bug evidence**: explicit **zero-finding** record — no real production
  defect found in this pilot pass; all contracts/model held under Tier 1,
  model checking, strict all-level verification, and the full
  `sql-builder` local gate (`./scripts/check.sh`).
- [x] **Coverage**: 5 `export api` procedures carry contracts and 1
  `verify.model` covers a validator/state-machine-style invariant.
- [x] **Performance**: Tier 1 `lt verify --level contracts -t ts --seeds 100`
  ran in 0.249 s, well under the 60 s budget.
- [x] **Receipt loops**: three verification loops (contracts, model, strict
  all-level) consumed the JSON receipt during the pilot; all three are
  reproducible with the commands above.

## A10 tuning decision

Measured Tier 1 time is ~0.25 s (0.249 s) and receipts are small; the locked defaults
remain unchanged (`seeds = 1000`, `min_accepted = min(100, max(1, floor(N/10)))`,
`max_states = 100_000`, unlimited `max_depth`) and the pilot gate threshold
remains 60 s. No threshold increase is needed; re-tune only if a later pilot
run approaches the budget (recorded in its PR).
