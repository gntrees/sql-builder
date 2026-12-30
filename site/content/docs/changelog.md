---
title: Changelog
summary: Public-surface changes before 1.0. The package is experimental; entries should name the fixture that motivated a breaking change.
section: Operations
order: 160
audience: developers tracking pre-1.0 changes
prerequisites:
  - none
stability: experimental
related:
  - title: Compatibility and limits
    url: /docs/compatibility/
---

The package is pre-1.0. The schema IR has its own `version` field; the public host APIs follow the package version.

## 0.0.1

Current surface:

- SQL builder with `Select`, `Insert`, `Update`, and `Delete`.
- Postgres, MySQL, and SQLite rendering.
- Free-function APIs in emitted TypeScript, Python, and Go packages.
- Prisma DMMF → `schema.json` (IR v3) → typed table modules.
- Relation metadata, aliases, composite foreign keys, and `on` / `on_alias` / `on_composite`.
- Frozen parity fixtures against `drizzle-orm@0.44.4`.
- Static parity and schema-codegen galleries.
- Lingua Tungga source on import v5 with explicit `std` packages (`list { List } :: import "std"`, `json { Value, JsonNumber } :: import "std"`), pinned to 0.17.3 (commit `c1505b3e2492647162f677173b6da31c9c094a6c`, 34 commits after tag `v0.17.3`).
- Documentation site aligned with the Lingua Tungga docs stack (Solid 2, Vite 8, Tailwind CSS v4, `filesystem-routing` 0.5.0, `@ui-sdk`, `marked` + `highlight.js`).

Known limits at this version:

- no driver, transactions, relational loading, or migrations;
- no result-type inference from the database;
- Python and Go packages have fewer human users than TypeScript;
- `unsupported.json` still records schema features outside the IR.

## Versioning

- The package uses semantic versioning after 1.0.
- Before 1.0, a breaking change is allowed but must be recorded here with the fixture or case that exposed the need.
- The schema IR `version` changes only when the IR shape or meaning changes, not when a database schema changes.

## Next

- [Compatibility and limits](/docs/compatibility/) for the current boundary.
- [Dialects and parity](/docs/concepts/dialects-and-parity/) for the pinned oracle.
