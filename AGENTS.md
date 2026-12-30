# AGENTS.md — gntrees-sql-builder

## Gates

The active product is the Lingua Tungga drizzle port in `drizzle/` and the
schema codegen in `schema/`. The old 15-language generator pipeline has been
retired.

| Perubahan pada | Jalankan |
|---|---|
| Gate lokal default | `./scripts/check.sh` (fmt, clippy, workspace tests, `schema:check`, `drizzle:verify`) |
| Gate penuh | `./scripts/check.sh --full` (default + database roundtrip, playground, schema playground, `site:verify`; butuh Docker, Go, dan `pnpm run lt:pin` sekali) |
| Refresh evidence | `./scripts/check.sh --refresh` (`--full`, tetapi meregenerasi `drizzle/playground/evidence.json` + `usage.json` dan schema playground tanpa `--check`) |
| `crates/schema/**`, `schema/schema.json` | `cargo test -p sql-builder-schema && pnpm run schema:check` |
| `drizzle/src/**` | `pnpm run drizzle:verify` |
| `drizzle/playground/**` | `pnpm run playground` (butuh Docker + Postgres/MySQL) |
| `schema/playground/**` | `pnpm run schema:playground` |
| `crates/**`, `Cargo.toml` | `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace` |
| `site/**` | `pnpm run site:verify` (butuh `generated/drizzle/typescript`; jalankan `pnpm run drizzle:build` dulu) |
| Semua gate | `./scripts/check.sh --full` (butuh Docker, Go, dan `pnpm run lt:pin` sekali) |
| Sebelum push | `./scripts/check.sh`, atau `pnpm run hooks:install` untuk hook pre-push yang menjalankan `scripts/check.sh` |
| Shell script | `bash -n <script>` |

`pnpm run verify:all` adalah alias untuk `./scripts/check.sh --full`;
`pnpm run gates:fast` adalah alias untuk `./scripts/check.sh`.
`pnpm run drizzle:db` menjalankan roundtrip database dan membutuhkan Docker.

Gate tidak memakai Bun sama sekali. Boundary oracle (`tools/oracle/**`) dan
Prisma berjalan di Node; re-record oracle tetap eksplisit dengan
`pnpm run oracle:differential` atau `pnpm run oracle:db`.

Gate memeriksa ketersediaan compiler `lt` yang dipin dan memberi tahu untuk
menjalankan `pnpm run lt:pin` bila belum ada. Compiler dipin ke 0.17.3
(`c1505b3e2492647162f677173b6da31c9c094a6c`, 34 commits setelah tag `v0.17.3`;
mencakup import v5 dan stdlib eksplisit).

## Workflow

- Setiap perubahan masuk lewat PR; `main` mewajibkan PR, linear history,
  squash merge, dan branch dihapus otomatis. Prefix branch: `feat/`, `fix/`,
  `docs/`, `chore/`, `ci/` (`experiment/` untuk spike). Judul PR menjadi pesan
  commit: `area: sentence` dengan area huruf kecil (mis. `schema:`, `drizzle:`,
  `playground:`, `docs:`, `ci:`, `chore:`).
- **Docs/site-only fast path:** jika SEMUA file yang berubah hanya di `docs/**`
  dan/atau `site/**`, JANGAN jalankan `sol-loop`, reviewer, maupun
  `./scripts/check.sh`; tidak perlu baris `sol-loop:` atau entri `CHANGELOG.md`.
  Cek daftar path dulu (`git diff --name-only <base>...HEAD`); cukup pastikan
  semua required check lulus lalu squash merge; sebutkan di deskripsi PR bahwa perubahan hanya docs/site. Satu file saja di luar `docs/**`
  dan `site/**` berarti bukan fast path dan memakai jalur penuh di bawah.
- PR di luar fast path wajib melewati review `sol-loop` sebelum merge, termasuk
  perubahan `README.md`, `AGENTS.md`, `engineering/**`, `CHANGELOG.md`, dan
  `.github/**`. Perubahan `*.md` saja di luar `docs/**`/`site/**` boleh melewati
  gate lokal (sebutkan alasannya di deskripsi PR), tetapi review tetap wajib.
  Untuk jalur kode (`crates/**`, `drizzle/**`, `schema/**`, `tools/**`,
  `scripts/**`), PR wajib menambah entri di `CHANGELOG.md` di bawah
  `## Unreleased` dan mencantumkan baris penanda `sol-loop:` di body PR (dicek
  oleh `pr policy`).
- Detail lengkap: `engineering/agent-skills.md` (kebijakan PR, review, branch
  protection), `engineering/release.md` (rilis dua fase), dan
  `engineering/audit/README.md` (unit code audit).

## Umum

- `pnpm run drizzle:verify` sudah menjalankan `tsc` pada paket hasil generate.
- Source `.lt` memakai import v5 (source-first, `as`, per-item `export`, dependency
  key string) dan stdlib eksplisit dari `"std"` (`list`, `json`, `option`, `result`,
  `expect`, `utf8`, ...). Tidak ada prelude `value` atau wildcard import.
- `generated/drizzle/` adalah artefak build (gitignored); jangan commit.
- Jangan commit `__pycache__/`, `*.class`, atau artefak build lain.
