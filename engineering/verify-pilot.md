# Formal-verification pilot evidence (D12)

Date: 2026-12-30. Compiler pin: Lingua Tungga `c1505b3e2492647162f677173b6da31c9c094a6c` (main 30 commits after
tag `v0.17.3`, verification build; Cargo version still 0.17.3).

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
- Compiler pin bumped from `af5c4d3` to `c1505b3e2492647162f677173b6da31c9c094a6c` in `scripts/lt-pin.sh`,
  `.github/workflows/*.yml`, and current pin references; probe fingerprint
  `drizzle/pin/probe.sha256` updated (`43560b9b8ea1...`). Differential oracle
  fixture re-recorded against drizzle-orm (75 cases, package `f4454bf02f64`).

## Gate D12 measurements

Runs executed on the pilot machine with the new `lt` binary; `drizzle/verify.sh`
now runs the strict all-level pilot gate so it cannot rot on future pin bumps:

| Loop | Command | Result | Time |
|---|---|---|---|
| 1 — Contracts | `lt verify --json --level contracts -t ts --seeds 100 drizzle/src/verify_pilot.lt` | 5 api procedures / 6 clauses `tested`; 0 failed, 0 unknown; receipt consumed | 0.312 s |
| 2 — Model | `lt verify --json --level model drizzle/src/verify_pilot.lt` | `verify_pilot.placeholder_model#model` `proven`; receipt consumed | 0.014 s |
| 3 — Strict all-level | `lt verify --json --level all --solver builtin --strict --seeds 100 drizzle/src/verify_pilot.lt` | all 6 clauses `proven`/`tested`, model `proven`, exit 0; receipt consumed | 0.252 s |

Additional loop: pin/differential gate surfaced stale differential fixture after
the compiler pin bump; re-recorded 75 differential cases (`tools/oracle/record-differential.sh`),
then `./scripts/check.sh` (with `LT_BIN` set to the new compiler) passed.

## Gate checklist

- [x] **Bug evidence**: explicit **zero-finding** record — no real production
  defect found in this pilot pass; all contracts/model held under Tier 1,
  model checking, strict all-level verification, and the full
  `sql-builder` local gate (`./scripts/check.sh`).
- [x] **Coverage**: 5 `export api` procedures carry contracts and 1
  `verify.model` covers a validator/state-machine-style invariant.
- [x] **Performance**: Tier 1 `lt verify --level contracts -t ts --seeds 100`
  ran in 0.312 s, well under the 60 s budget.
- [x] **Receipt loops**: three verification loops (contracts, model, strict
  all-level) consumed the JSON receipt during the pilot; all three are
  reproducible with the commands above.

## A10 tuning decision

Measured Tier 1 time is ~0.3 s and receipts are small; the locked defaults
remain unchanged (`seeds = 1000`, `min_accepted = min(100, max(1, floor(N/10)))`,
`max_states = 100_000`, unlimited `max_depth`) and the pilot gate threshold
remains 60 s. No threshold increase is needed; re-tune only if a later pilot
run approaches the budget (recorded in its PR).
