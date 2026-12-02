# AGENTS.md — gntrees-sql-builder

## Gates

The active product is the Lingua Tungga drizzle port in `drizzle/` and the
schema codegen in `schema/`. The old 15-language generator pipeline has been
retired.

| Perubahan pada | Jalankan |
|---|---|
| `crates/schema/**`, `schema/schema.json` | `cargo test -p sql-builder-schema && bun run schema:check` |
| `drizzle/src/**` | `bun run drizzle:verify` |
| `drizzle/playground/**` | `bun run playground` (butuh Docker + Postgres/MySQL) |
| `schema/playground/**` | `bun run schema:playground` |
| `crates/**`, `Cargo.toml` | `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace` |
| `site/**` | `bun run site:verify` (butuh `generated/drizzle/typescript`; jalankan `bun run drizzle:build` dulu) |
| Shell script | `bash -n <script>` |

`bun run drizzle:db` menjalankan roundtrip database dan membutuhkan Docker.

Gate tidak menjalankan Bun, kecuali situs publik di `site/` dan boundary oracle
(`tools/oracle/**`) serta Prisma. Re-record dengan `bun run oracle:differential`
atau `bun run oracle:db`.

## Umum

- `bun run drizzle:verify` sudah menjalankan `tsc` pada paket hasil generate.
- `generated/drizzle/` adalah artefak build (gitignored); jangan commit.
- Jangan commit `__pycache__/`, `*.class`, atau artefak build lain.
