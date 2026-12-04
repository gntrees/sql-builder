# AGENTS.md — gntrees-sql-builder

## Gates

The active product is the Lingua Tungga drizzle port in `drizzle/` and the
schema codegen in `schema/`. The old 15-language generator pipeline has been
retired.

| Perubahan pada | Jalankan |
|---|---|
| `crates/schema/**`, `schema/schema.json` | `cargo test -p sql-builder-schema && pnpm run schema:check` |
| `drizzle/src/**` | `pnpm run drizzle:verify` |
| `drizzle/playground/**` | `pnpm run playground` (butuh Docker + Postgres/MySQL) |
| `schema/playground/**` | `pnpm run schema:playground` |
| `crates/**`, `Cargo.toml` | `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace` |
| `site/**` | `pnpm run site:verify` (butuh `generated/drizzle/typescript`; jalankan `pnpm run drizzle:build` dulu) |
| Semua gate | `pnpm run verify:all` (butuh Docker, Go, dan `pnpm run lt:pin` sekali) |
| Sebelum push | `pnpm run gates:fast`, atau `pnpm run hooks:install` untuk hook pre-push |
| Shell script | `bash -n <script>` |

`pnpm run drizzle:db` menjalankan roundtrip database dan membutuhkan Docker.

Gate tidak memakai Bun sama sekali. Boundary oracle (`tools/oracle/**`) dan
Prisma berjalan di Node; re-record dengan `pnpm run oracle:differential` atau
`pnpm run oracle:db`.

## Umum

- `pnpm run drizzle:verify` sudah menjalankan `tsc` pada paket hasil generate.
- `generated/drizzle/` adalah artefak build (gitignored); jangan commit.
- Jangan commit `__pycache__/`, `*.class`, atau artefak build lain.
