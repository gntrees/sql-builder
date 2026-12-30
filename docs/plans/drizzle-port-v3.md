# Plan: Port Drizzle v3 (fluent API di atas LT 0.17.3)

Status: **selesai** — core fluent, codegen, differential, playground, dan DB roundtrip hijau.
Gate Go belum dijalankan lokal (toolchain tidak ada di PATH).
Branch: `experiment/drizzle-port-v3` (base: `playground/schema-cases`)
Direktori: `drizzle/` (in-place; nama dipertahankan)
Compiler: **Lingua Tungga 0.17.3**, commit `c1505b3e2492647162f677173b6da31c9c094a6c` (0.17.3 + verification build, 30 commits after tag `v0.17.3`)
Referensi perilaku: `drizzle-orm@0.44.4`

Plan v2 ([`drizzle-port-v2.md`](./drizzle-port-v2.md)) tetap berlaku sebagai
sejarah kontrak parity. Dokumen ini menggantikannya untuk API.

---

## 1. Tujuan

1. Source `.lt` port terbaca seperti drizzle:
   `db.select().from(users).where(users.id.eq(1))`.
2. SQL + params tetap byte-identik dengan `drizzle-orm@0.44.4`.
3. Tiga target tetap hijau: `tsc`, `mypy --strict`, `go vet`/`gofmt`.
4. Codegen tabel memakai fitur compiler v0.6.0: `embed` + widening satu langkah.

Bukan tujuan: driver/IO, relational query, type-level inference.

---

## 2. Keputusan yang Dikunci

| # | Keputusan |
|---|---|
| V1 | Compiler dipin ke **0.17.3** (commit `c1505b3e2492647162f677173b6da31c9c094a6c`, 30 commits setelah tag `v0.17.3`), bukan v0.3.0. |
| V2 | API fluent hanya di **source `.lt`**. Host TS/Py/Go tetap fungsi bebas (`from_(select_(db), users.tableInfo)`), karena receiver sugar LT tidak di-emit sebagai method. |
| V3 | `Db` adalah pabrik query murni (dialect saja), bukan koneksi: `db.select()`, `db.insert(t)`, `db.update(t)`, `db.delete(t)`. |
| V4 | Nilai memakai enum prelude `Value` (`Null`, `Bool`, `Int`, `Float`, `Str`, `Array`, `Object`). Paket `value` dan enum `SqlArg` dihapus. |
| V5 | Satu AST: `expr.Expr`. `Sql` hanya representasi chunk untuk renderer dan tag. |
| V6 | AST dibungkus `struct Expr { node: ExprNode }`; setiap kolom bertipe `embed as_expr: Expr`, sehingga `.fields([users.id, users.name])` dan `.returning([users.id])` menerima kolom langsung. |
| V7 | Tabel generated memakai `embed table_info: Table`; widening membuat `from(users)`, `insert(users)`, `update(users)`, `delete(users)` sah. Metadata tetap di `users.table_info.*`. |
| V7b | Satu paket per tabel (`schema_table_users.lt`) supaya tiap tabel punya `alias(t, name)` sendiri; LT menolak dua `alias` dalam satu paket. `schema_all.lt` mengimpor semuanya untuk entry build. |
| V8 | Operator ditulis sebagai method kolom: `users.id.eq(1)`, `users.name.ilike("%a%")`, `users.age.is_null()`, `posts.user_id.eq_col(users.id)`. Fungsi bebas `expr.eq/and/or/not` hanya untuk operand `Expr` mentah. |
| V9 | Select subset: `db.select().fields([users.id, users.name])`; select semua: `db.select().from(users)`. |
| V10 | DML: `.values([users.name.assign("Dan")])`, `.values_many([[...]])`, `.set([...])`, `.returning([users.id])`, `.returning_all_columns()`, `.on_conflict_*()`, `.on_duplicate_key_update(...)`. |
| V11 | Nama host mengikuti emitter: Python `from_`, TypeScript `delete_`. Tidak dilawan. |
| V12 | Paket tag bernama `sql_tag` dengan fungsi `sql`, supaya `sql\`...\`` bisa diimpor. Paket chunk berganti nama `sql_core`. |
| V13 | API v2 lama (`select.create`, `from_table`, `fields` berisi `Sql`) diganti total, tanpa alias. |
| V14 | Playground/parity dimigrasikan setelah core beku; fixture drizzle tetap oracle. |

---

## 3. Bentuk API

```lt
import db { create } "./db.lt"
import dialect { postgres } "./dialect.lt"
import schema_table_users { users } "./generated/schema_table_users.lt"
import schema_table_posts { posts } "./generated/schema_table_posts.lt"
import insert "./insert.lt"
import update "./update.lt"
import delete "./delete.lt"

let d = create(postgres())

// select semua + filter + order + limit
let q = d.select()
  .from(users)
  .where(users.active.eq(true))
  .order_by([users.name.asc()])
  .limit(10)

// subset kolom
let q2 = d.select().fields([users.id, users.name]).from(users)

// join
let u = users.alias("u")
let q4 = d.select().fields([u.id]).from(u).where(u.id.eq(1))

let q3 = d.select()
  .fields([users.id, posts.title])
  .from(users)
  .left_join(posts, posts.user_id.eq_col(users.id))

// DML
let i = d.insert(users).values([users.name.assign("Dan"), users.active.assign(true)])
let u = d.update(users).set([users.name.assign("X")]).where(users.id.eq(1))
let r = d.delete(users).where(users.id.eq(1)).returning([users.id])
```

`build(q)` mengembalikan `Result<Rendered, BuildError>`; `sql_to_query(dialect, sql)`
tetap tersedia untuk chunk mentah.

---

## 4. Struktur Paket

```
drizzle/src/
  core.lt        # Rendered, BuildError
  sql_core.lt    # Sql, SqlChunk, constructor chunk, operator Sql
  sql_tag.lt     # fn sql(parts, values) -> Sql  (tag `sql`)
  expr.lt        # ColumnRef, ExprNode, struct Expr, render to_sql/to_select_sql
  schema.lt      # Column, Table, Assignment{value: Expr}, helper from_ref/ref
  dialect.lt     # postgres/mysql/sqlite, sql_to_query
  select.lt      # Select + from/fields/where/order/join/cte/set/build
  insert.lt      # Insert + values/values_many/conflict/returning/build
  update.lt      # Update + set/where/returning/build
  delete.lt      # Delete + where/returning/build
  db.lt          # Db{ dialect } + select/insert/update/delete
  index.lt       # entry build
  generated/     # hasil schema codegen (jangan diedit)
    schema_table_<tabel>.lt   # struct + binding + alias() per tabel
    schema_all.lt             # import semua paket tabel untuk entry build
    schema_tables.lt          # hanya TableMeta + all_table_meta
    schema_relations.lt       # metadata relasi
```

Codegen (`crates/schema/src/emit.rs`) sekarang:

- mengimpor AST inti (`../expr.lt`, `../schema.lt`) bukan menghasilkan `schema_expr.lt`;
- menghasilkan struct kolom `{ embed as_expr: Expr, table, column, nullable }`;
- menghasilkan tabel `{ embed table_info: Table, <kolom...> }` + binding `Table(...)`;
- menghasilkan `eq_col`/`ne_col` untuk join;
- memakai `Value.*` dari prelude;
- memilih nama field embed yang tidak bertabrakan dengan nama kolom (`table_info`, `table_info_`, ...);
- memecah tabel menjadi satu paket per tabel dan menghasilkan `alias(t, name)` yang meng-clone `table_info` + setiap kolom ke nama alias baru.

`schema_expr.lt` dan `schema_adapter.lt` dihapus.

---

## 5. Perbedaan yang Disengaja / Tersisa

| Hal | Drizzle | Port v3 | Alasan |
|---|---|---|---|
| API host | method chain | fungsi bebas (`from_`, `delete_`) | receiver sugar LT source-only |
| Nilai operator | `eq(col, 1)` | `col.eq(1)` | LT tidak punya overloading by receiver |
| Metadata tabel | properti tabel | `users.table_info.*` | widening tanpa field promotion |
| Select field | `select({ id: users.id })` | `.fields([users.id])` | tidak ada object literal |
| Multi-row insert | `.values([{...}, {...}])` | `.values_many([[...], [...]])` | tidak ada anonymous record |
| `limit`/`offset` | parameter | parameter (`$n`) | sudah sama dengan drizzle |

---

## 6. Status dan Gate

| Tahap | Status | Bukti |
|---|---|---|
| Core (`core`/`sql_core`/`sql_tag`/`expr`/`schema`) | selesai | `lt check src/index.lt` |
| Codegen baru (`embed`, `Expr`, `eq_col`) | selesai | `bun run schema:generate` |
| Fluent select + DML + alias | selesai | `drizzle/src/api_test.lt` (10 test) |
| Emit 3 target | selesai | `bash drizzle/build.sh` |
| `tsc` + `mypy --strict` | selesai | bersih pada paket generated |
| Migrasi differential (64 kasus + 3 regresi) | selesai | `bun test drizzle/parity/differential.test.ts` 67 pass |
| Migrasi playground (41 kasus) | selesai | `playground.sh`: 41/41; output TS/Py/Go dibandingkan; Go skipped lokal |
| Kolom tabel ber-schema | selesai | `"auth"."audit"."id"` di runtime schema test |
| Roundtrip DB | selesai | `verify-db.sh`: 20 pass (Postgres + MySQL) |
| Review independen | selesai | set-op/CTE/alias-schema, aggregate, and/or, CI pin, validasi |
| Gate akhir | selesai | `verify.sh` exit 0; `playground.sh` 41/41; `verify-db.sh` 20/20 |

Gate slice berikutnya:

```sh
lt check drizzle/src/index.lt
bash drizzle/build.sh
lt test -t ts drizzle/src/api_test.lt
lt test -t py drizzle/src/api_test.lt
bun test drizzle/parity/differential.test.ts
bash drizzle/playground.sh
bash drizzle/verify-db.sh
```
