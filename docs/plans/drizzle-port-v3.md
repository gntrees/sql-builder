# Plan: Port Drizzle v3 (fluent API di atas LT 0.17.3)

Status: **selesai** — core fluent, codegen, differential, playground, dan DB roundtrip hijau.
Gate Go belum dijalankan lokal (toolchain tidak ada di PATH).
Branch: `experiment/drizzle-port-v3` (base: `playground/schema-cases`)
Direktori: `drizzle/` (in-place; nama dipertahankan)
Compiler: **Lingua Tungga 0.17.3**, commit `c1505b3e2492647162f677173b6da31c9c094a6c` (0.17.3 + verification build, 34 commits after tag `v0.17.3`; import v5 + explicit stdlib packages)
Referensi perilaku: `drizzle-orm@0.44.4`

Plan v2 ([`drizzle-port-v2-legacy-2026-12-02.md`](./drizzle-port-v2-legacy-2026-12-02.md)) tetap berlaku sebagai
sejarah kontrak parity. Dokumen ini menggantikannya untuk API.

---

## 1. Tujuan

1. Source `.lt` port terbaca seperti drizzle:
   `db.select().from(USERS).where(USERS.id.eq(1))`.
2. SQL + params tetap byte-identik dengan `drizzle-orm@0.44.4`.
3. Tiga target tetap hijau: `tsc`, `mypy --strict`, `go vet`/`gofmt`.
4. Codegen tabel memakai fitur compiler v0.6.0: `embed` + widening satu langkah.

Bukan tujuan: driver/IO, relational query, type-level inference.

---

## 2. Keputusan yang Dikunci

| # | Keputusan |
|---|---|
| V1 | Compiler dipin ke **0.17.3** (commit `c1505b3e2492647162f677173b6da31c9c094a6c`, 34 commits setelah tag `v0.17.3`, dengan import v5 + stdlib eksplisit), bukan v0.3.0. |
| V2 | API fluent hanya di **source `.lt`**. Host TS/Py/Go tetap fungsi bebas (`from_(select_(db), USERS.tableInfo)`), karena receiver sugar LT tidak di-emit sebagai method. |
| V3 | `Db` adalah pabrik query murni (dialect saja), bukan koneksi: `db.select()`, `db.insert(t)`, `db.update(t)`, `db.delete(t)`. |
| V4 | Nilai memakai enum `Value` dari `json { Value } :: import "std"` (`Null`, `Bool`, `Int`, `Number`, `Str`, `Array`, `Object`). Prelude `value` dan enum `SqlArg` dihapus. |
| V5 | Satu AST: `expr.Expr`. `Sql` hanya representasi chunk untuk renderer dan tag. |
| V6 | AST dibungkus `struct Expr { node: ExprNode }`; setiap kolom bertipe `embed as_expr: Expr`, sehingga `.fields([USERS.id, USERS.name])` dan `.returning([USERS.id])` menerima kolom langsung. |
| V7 | Tabel generated memakai `embed table_info: Table`; widening membuat `from(USERS)`, `insert(USERS)`, `update(USERS)`, `delete(USERS)` sah. Metadata tetap di `USERS.table_info.*`. |
| V7b | Satu paket per tabel (`schema_table_users.lt`) supaya tiap tabel punya `alias(t, name)` sendiri; LT menolak dua `alias` dalam satu paket. `schema_all.lt` mengimpor semuanya untuk entry build. |
| V8 | Operator ditulis sebagai method kolom: `USERS.id.eq(1)`, `USERS.name.ilike("%a%")`, `USERS.age.is_null()`, `POSTS.user_id.eq_col(USERS.id)`. Fungsi bebas `expr.eq/and/or/not` hanya untuk operand `Expr` mentah. |
| V9 | Select subset: `db.select().fields([USERS.id, USERS.name])`; select semua: `db.select().from(USERS)`. |
| V10 | DML: `.values([USERS.name.assign("Dan")])`, `.values_many([[...]])`, `.set([...])`, `.returning([USERS.id])`, `.returning_all_columns()`, `.on_conflict_*()`, `.on_duplicate_key_update(...)`. |
| V11 | Nama host mengikuti emitter: Python `from_`, TypeScript `delete_`. Tidak dilawan. |
| V12 | Paket tag bernama `sql_tag` dengan fungsi `sql`, supaya `sql\`...\`` bisa diimpor. Paket chunk berganti nama `sql_core`. |
| V13 | API v2 lama (`select.create`, `from_table`, `fields` berisi `Sql`) diganti total, tanpa alias. |
| V14 | Playground/parity dimigrasikan setelah core beku; fixture drizzle tetap oracle. |
| V15 | Import memakai sintaks import v5: source-first, alias `as`, multi-import koma, per-item `export`, dan trailing dependency key (`:: import "std"`). `List`/`Value`/`JsonNumber` dan receiver stdlib diimpor eksplisit dari `"std"`; core (`Option`, `Result`, `Some`, `None`, `Ok`, `Err`) tetap implisit. Tidak ada wildcard import. |

---

## 3. Bentuk API

```lt
example_api :: package {
  db { create } :: import
  dialect { postgres } :: import
  delete :: import
  insert :: import
  schema_table_posts { POSTS } :: import
  schema_table_users { USERS } :: import
  select { build } :: import
  update :: import

  DB :: create(postgres())

  // select semua + filter + order + limit
  QUERY_ALL :: DB.select()
    .from(USERS)
    .where(USERS.active.eq(true))
    .order_by([USERS.name.asc()])
    .limit(10)

  // subset kolom
  QUERY_SUBSET :: DB.select().fields([USERS.id, USERS.name]).from(USERS)

  // join
  ALIASED :: USERS.alias("u")
  QUERY_ALIAS :: DB.select().fields([ALIASED.id]).from(ALIASED).where(ALIASED.id.eq(1))

  QUERY_JOIN :: DB.select()
    .fields([USERS.id, POSTS.title])
    .from(USERS)
    .left_join(POSTS, POSTS.user_id.eq_col(USERS.id))

  // DML
  INSERT_QUERY :: DB.insert(USERS).values([USERS.name.assign("Dan"), USERS.active.assign(true)])
  UPDATE_QUERY :: DB.update(USERS).set([USERS.name.assign("X")]).where(USERS.id.eq(1))
  DELETE_QUERY :: DB.delete(USERS).where(USERS.id.eq(1)).returning([USERS.id])

  RESULT :: build(QUERY_ALL)
}
```

`build(QUERY)` mengembalikan `Result<Rendered, BuildError>`; `sql_to_query(dialect, sql)`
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

- mengimpor AST inti lewat paket (`expr { ColumnRef, Expr } :: import`, `schema { Column, Table } :: import`) bukan file path atau `schema_expr.lt`;
- menghasilkan struct kolom `{ embed as_expr: Expr, table, column, nullable }`;
- menghasilkan tabel `{ embed table_info: Table, <kolom...> }` + binding `Table(...)`;
- menghasilkan `eq_col`/`ne_col` untuk join;
- memakai `Value.*` dari `json { Value } :: import "std"` (atau `json { Value, JsonNumber } :: import "std"` untuk tipe float) dan `List` dari `list { List } :: import "std"`; bukan prelude `value`;
- memilih nama field embed yang tidak bertabrakan dengan nama kolom (`table_info`, `table_info_`, ...);
- memecah tabel menjadi satu paket per tabel dan menghasilkan `alias(t, name)` yang meng-clone `table_info` + setiap kolom ke nama alias baru.

`schema_expr.lt` dan `schema_adapter.lt` dihapus.

---

## 5. Perbedaan yang Disengaja / Tersisa

| Hal | Drizzle | Port v3 | Alasan |
|---|---|---|---|
| API host | method chain | fungsi bebas (`from_`, `delete_`) | receiver sugar LT source-only |
| Nilai operator | `eq(col, 1)` | `col.eq(1)` | LT tidak punya overloading by receiver |
| Metadata tabel | properti tabel | `USERS.table_info.*` | widening tanpa field promotion |
| Select field | `select({ id: USERS.id })` | `.fields([USERS.id])` | tidak ada object literal |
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

---

## 7. Catatan migrasi import v5 + stdlib

- Pin compiler naik ke `c1505b3e2492647162f677173b6da31c9c094a6c` (main 34 commits setelah tag `v0.17.3`; Cargo version tetap 0.17.3), mencakup import v5 dan stdlib eksplisit.
- Semua import di `drizzle/src/**`, `schema` codegen, playground cases, dan `drizzle/pin/probe.lt` memakai bentuk v5 source-first (`pkg { Item } :: import`, `pkg { export Item } :: import`, `pkg { export Item as Alias, item as alias } :: import "key"`, atau `pkg { Item } :: import "std"`), menggantikan bentuk lama `import pkg { ... } from "..."`.
- Stdlib diimpor eksplisit dari `"std"`: `list { List } :: import "std"`, `json { Value, JsonNumber } :: import "std"`, `option :: import "std"`, `result :: import "std"`, `expect :: import "std"`. Core (`Option`, `Result`, `Some`, `None`, `Ok`, `Err`) tetap implisit.
- `schema_all.lt` memakai per-item export: `schema_table_users { export USERS } :: import`.
- Bukti verifikasi (differential oracle fixture, playground evidence, dan verification pilot) di-refresh pada pin ini; detail gate ada di slice verifikasi.
