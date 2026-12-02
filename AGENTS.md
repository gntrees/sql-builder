# AGENTS.md — gntrees-sql-builder

## Gates

The active product is the Lingua Tungga drizzle port in `lt-drizzle-v2/` and the
schema codegen in `schema/`. The old 15-language generator pipeline has been
retired.

| Perubahan pada | Jalankan |
|---|---|
| `schema/**` (IR, emit, codegen) | `bun test schema/test && bun run schema:check` |
| `lt-drizzle-v2/src/**` | `bun run lt-drizzle-v2:verify` |
| `lt-drizzle-v2/playground/**` | `bun run playground` (butuh Docker + Postgres/MySQL) |
| `schema/playground/**` | `bun run schema:playground` |
| Shell script | `bash -n <script>` |

`bun run lt-drizzle-v2:db` menjalankan roundtrip database dan membutuhkan Docker.

## Umum

- `bun run lt-drizzle-v2:verify` sudah menjalankan `tsc` pada paket hasil generate.
- `generated/lt-drizzle-v2/` adalah artefak build (gitignored); jangan commit.
- Jangan commit `__pycache__/`, `*.class`, atau artefak build lain.
