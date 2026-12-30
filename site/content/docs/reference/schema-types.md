---
title: Schema types
summary: How database and Prisma types map to generated Lingua Tungga column types, including nullable wrappers and unsupported columns.
section: Reference
order: 120
audience: developers checking a column mapping
prerequisites:
  - schema IR concepts
stability: experimental
related:
  - title: Schema codegen
    url: /docs/concepts/codegen/
  - title: Operators
    url: /docs/reference/operators/
---

The IR records a small type set. Codegen maps each IR type to a generated column package.

## Mapping

| Prisma / native type | IR type | Generated column |
| --- | --- | --- |
| `Int`, `BigInt` | `Int` | `IntColumn` |
| `Float` | `Float` | `FloatColumn` |
| `String` | `Str` | `StrColumn` |
| `String @db.Uuid` | `Uuid` | `UuidColumn` (string value) |
| `Boolean` | `Bool` | `BoolColumn` |
| `Decimal` | `Decimal` | `DecimalColumn` (string value) |
| `DateTime` | `Temporal` | `TemporalColumn` (ISO string value) |
| enum | `Enum` | `schema_enum_<name>` column |
| `Json`, `Bytes`, list/array | `Unsupported` | `UnsupportedColumn` |
| unknown native type | `Unsupported` | `UnsupportedColumn` |

`Decimal`, `Uuid`, and `Temporal` are distinct from `Str` on purpose. They share string-backed values today, but the separate types leave room for type-specific behavior without changing user code.

## Nullability

A nullable column uses a wrapper from `schema_nullable_<type>`:

```text
age: NullableIntColumn
email: NullableStrColumn
```

Predicates take raw values:

```lt
USERS.email.eq("ana@example.com")
USERS.age.is_null()
```

Assignments take `Option<T>`:

```lt
USERS.email.assign(Some("ana@example.com"))
USERS.email.assign(None)
```

## Unsupported columns

When a column has no mapping, codegen fails by default and lists it. With `--allow-unsupported`, it emits an `UnsupportedColumn` without operators. The feature is still recorded in `unsupported.json`; it is not silently ignored.

## Naming

The accessor name and the SQL name are separate. `name` is the identifier used in Lingua Tungga; `dbName` is written to SQL. Sanitization can add a trailing `_` for a reserved word. A collision after sanitization fails codegen rather than inventing a suffix.

## Generated packages

Generated packages import stdlib dependencies explicitly from `"std"`: `json { Value } :: import "std"` for value payloads, `json { Value, JsonNumber } :: import "std"` for float columns, and `list { List } :: import "std"` for ordered column operators.

| Package | Type |
| --- | --- |
| `schema_int` | `IntColumn`, `NullableIntColumn` |
| `schema_float` | `FloatColumn`, `NullableFloatColumn` |
| `schema_str` | `StrColumn`, `NullableStrColumn` |
| `schema_bool` | `BoolColumn`, `NullableBoolColumn` |
| `schema_decimal` | `DecimalColumn`, nullable variant |
| `schema_uuid` | `UuidColumn`, nullable variant |
| `schema_temporal` | `TemporalColumn`, nullable variant |
| `schema_enum_<name>` | enum, column, and value mapping |
| `schema_unsupported` | operatorless `UnsupportedColumn` |

## Next

- [Operators](/docs/reference/operators/) lists what each column type supports.
- [Schema IR](/docs/concepts/schema-ir/) explains `unsupported.json`.
