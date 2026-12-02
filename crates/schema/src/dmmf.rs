//! Convert a Prisma DMMF document into the schema IR.
//!
//! This module is free of Prisma runtime imports so it can be tested with a
//! plain JSON fixture. The generator wrapper in `schema/prisma-generator.mjs`
//! passes `options.dmmf` here.

use std::collections::{HashMap, HashSet};

use anyhow::{Result, bail};
use serde::Deserialize;
use serde_json::Value;

use crate::naming::{
    compare_identifiers, enum_package_name, table_type_name, to_pascal_case, to_snake_case,
};
use crate::types::{
    ColumnIR, DefaultIR, EnumIR, EnumValueIR, ForeignKeyIR, IndexIR, SCHEMA_IR_VERSION,
    SchemaBuildResult, SchemaIR, SemanticType, TableIR, UnsupportedEntry, UnsupportedIR,
    UnsupportedKind,
};

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfDocument {
    pub datamodel: DmmfDatamodel,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfDatamodel {
    #[serde(default)]
    pub models: Vec<DmmfModel>,
    #[serde(default)]
    pub enums: Vec<DmmfEnum>,
    #[serde(default)]
    pub indexes: Vec<DmmfIndex>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfModel {
    pub name: String,
    #[serde(rename = "dbName", default)]
    pub db_name: Option<String>,
    #[serde(default)]
    pub schema: Option<String>,
    #[serde(default)]
    pub fields: Vec<DmmfField>,
    #[serde(rename = "primaryKey", default)]
    pub primary_key: Option<DmmfPrimaryKey>,
    #[serde(rename = "uniqueFields", default)]
    pub unique_fields: Option<Vec<Vec<String>>>,
    #[serde(rename = "uniqueIndexes", default)]
    pub unique_indexes: Option<Vec<DmmfIndexFields>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfPrimaryKey {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub fields: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfIndexFields {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub fields: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfField {
    pub name: String,
    #[serde(rename = "dbName", default)]
    pub db_name: Option<String>,
    pub kind: String,
    #[serde(rename = "type")]
    pub ty: String,
    #[serde(rename = "isList", default)]
    pub is_list: bool,
    #[serde(rename = "isRequired", default)]
    pub is_required: bool,
    #[serde(rename = "isUnique", default)]
    pub is_unique: bool,
    #[serde(rename = "isId", default)]
    pub is_id: bool,
    #[serde(rename = "hasDefaultValue", default)]
    pub has_default_value: bool,
    #[serde(default)]
    pub default: Option<Value>,
    #[serde(rename = "nativeType", default)]
    pub native_type: Option<Vec<Value>>,
    #[serde(rename = "relationName", default)]
    pub relation_name: Option<String>,
    #[serde(rename = "relationFromFields", default)]
    pub relation_from_fields: Option<Vec<String>>,
    #[serde(rename = "relationToFields", default)]
    pub relation_to_fields: Option<Vec<String>>,
    #[serde(rename = "relationOnDelete", default)]
    pub relation_on_delete: Option<String>,
    #[serde(rename = "relationOnUpdate", default)]
    pub relation_on_update: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfEnum {
    pub name: String,
    #[serde(rename = "dbName", default)]
    pub db_name: Option<String>,
    #[serde(default)]
    pub values: Vec<DmmfEnumValue>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfEnumValue {
    pub name: String,
    #[serde(rename = "dbName", default)]
    pub db_name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfIndex {
    pub model: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(rename = "dbName", default)]
    pub db_name: Option<String>,
    #[serde(rename = "type", default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub fields: Option<Vec<DmmfIndexField>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmmfIndexField {
    pub name: String,
}

#[derive(Debug, Clone, Default)]
pub struct BuildSchemaOptions {
    pub prisma_version: String,
    pub ignore_tables: Vec<String>,
}

fn native_name(field: &DmmfField) -> String {
    field
        .native_type
        .as_ref()
        .and_then(|items| items.first())
        .and_then(Value::as_str)
        .unwrap_or(&field.ty)
        .to_string()
}

fn map_scalar(field: &DmmfField) -> (SemanticType, Option<String>) {
    if field.is_list {
        return (
            SemanticType::Unsupported,
            Some("array/list columns are not supported".to_string()),
        );
    }
    if field.kind == "unsupported" {
        return (
            SemanticType::Unsupported,
            Some("Prisma reports an unsupported column type".to_string()),
        );
    }

    let native = native_name(field);
    if native == "Uuid" {
        return (SemanticType::Uuid, None);
    }
    if native == "Json" || native == "JsonB" {
        return (
            SemanticType::Unsupported,
            Some("JSON values have no LT value type yet".to_string()),
        );
    }
    if native == "ByteA" {
        return (
            SemanticType::Unsupported,
            Some("binary values have no LT value type yet".to_string()),
        );
    }

    match field.ty.as_str() {
        "Int" | "BigInt" => (SemanticType::Int, None),
        "Float" => (SemanticType::Float, None),
        "Decimal" => (SemanticType::Decimal, None),
        "String" => (SemanticType::Str, None),
        "Boolean" => (SemanticType::Bool, None),
        "DateTime" => (SemanticType::Temporal, None),
        "Json" => (
            SemanticType::Unsupported,
            Some("JSON values have no LT value type yet".to_string()),
        ),
        "Bytes" => (
            SemanticType::Unsupported,
            Some("binary values have no LT value type yet".to_string()),
        ),
        other => (
            SemanticType::Unsupported,
            Some(format!("no LT mapping for Prisma scalar \"{other}\"")),
        ),
    }
}

fn js_string(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Number(number) => number.to_string(),
        Value::Bool(flag) => flag.to_string(),
        Value::Null => "null".to_string(),
        Value::Array(items) => items.iter().map(js_string).collect::<Vec<_>>().join(","),
        Value::Object(_) => "[object Object]".to_string(),
    }
}

fn normalize_default(field: &DmmfField) -> Option<DefaultIR> {
    if !field.has_default_value {
        return None;
    }
    let Some(value) = field.default.as_ref() else {
        return Some(DefaultIR::Unknown {
            value: "undefined".to_string(),
        });
    };

    if value.is_null() || value.is_string() || value.is_number() || value.is_boolean() {
        return Some(DefaultIR::Literal {
            value: value.clone(),
        });
    }

    if let Value::Object(map) = value
        && let Some(name) = map.get("name").and_then(Value::as_str)
    {
        let args = map
            .get("args")
            .and_then(Value::as_array)
            .map(|items| items.iter().map(js_string).collect::<Vec<_>>())
            .unwrap_or_default();
        return Some(match name {
            "autoincrement" => DefaultIR::Autoincrement,
            "now" => DefaultIR::Now,
            "uuid" => DefaultIR::Uuid {
                version: args.first().cloned(),
            },
            "cuid" => DefaultIR::Cuid {
                version: args.first().cloned(),
            },
            "dbgenerated" => DefaultIR::Dbgenerated {
                value: args.first().cloned().unwrap_or_default(),
            },
            other => DefaultIR::Function {
                name: other.to_string(),
                args,
            },
        });
    }

    Some(DefaultIR::Unknown {
        value: serde_json::to_string(value).unwrap_or_default(),
    })
}

fn kind_key(kind: UnsupportedKind) -> &'static str {
    match kind {
        UnsupportedKind::ColumnType => "column-type",
        UnsupportedKind::Schema => "schema",
        UnsupportedKind::Index => "index",
        UnsupportedKind::UniqueConstraint => "unique-constraint",
        UnsupportedKind::ForeignKey => "foreign-key",
    }
}

fn entry_key(entry: &UnsupportedEntry) -> String {
    [
        kind_key(entry.kind).to_string(),
        entry.schema.clone().unwrap_or_default(),
        entry.table.clone().unwrap_or_default(),
        entry.column.clone().unwrap_or_default(),
        entry.name.clone().unwrap_or_default(),
        entry.fields.clone().unwrap_or_default().join(","),
        entry.ty.clone().unwrap_or_default(),
        entry.reason.clone(),
    ]
    .join("\u{0}")
}

fn entry_identity(entry: &UnsupportedEntry) -> String {
    [
        kind_key(entry.kind).to_string(),
        entry.schema.clone().unwrap_or_default(),
        entry.table.clone().unwrap_or_default(),
        entry.column.clone().unwrap_or_default(),
        entry.name.clone().unwrap_or_default(),
        entry.fields.clone().unwrap_or_default().join(","),
        entry.ty.clone().unwrap_or_default(),
    ]
    .join("\u{0}")
}

fn sort_entries(mut entries: Vec<UnsupportedEntry>) -> Vec<UnsupportedEntry> {
    entries.sort_by(|left, right| compare_identifiers(&entry_key(left), &entry_key(right)));
    let mut seen = HashSet::new();
    entries.retain(|entry| seen.insert(entry_identity(entry)));
    entries
}

fn assert_unique(values: impl Iterator<Item = String>, context: &str) -> Result<()> {
    let mut seen = HashSet::new();
    for value in values {
        if !seen.insert(value.to_ascii_lowercase()) {
            bail!("{context}: identifier collision after sanitising \"{value}\"");
        }
    }
    Ok(())
}

fn add_table_index(table: &mut TableIR, name: String, columns: Vec<String>, unique: bool) {
    let key = format!("{unique}\u{0}{}", columns.join(","));
    if table
        .indexes
        .iter()
        .any(|index| format!("{}\u{0}{}", index.unique, index.columns.join(",")) == key)
    {
        return;
    }
    table.indexes.push(IndexIR {
        name,
        columns,
        unique,
    });
}

fn to_db_columns(
    columns: &[ColumnIR],
    by_field: &HashMap<String, String>,
    fields: &[String],
) -> Vec<String> {
    fields
        .iter()
        .map(|field| {
            let accessor = by_field.get(field).map(String::as_str).unwrap_or(field);
            columns
                .iter()
                .find(|column| column.name == accessor)
                .map(|column| column.db_name.clone())
                .unwrap_or_else(|| accessor.to_string())
        })
        .collect()
}

struct ModelInfo {
    table_index: usize,
    column_by_field: HashMap<String, String>,
}

pub fn build_schema_ir(
    dmmf: &DmmfDocument,
    options: &BuildSchemaOptions,
) -> Result<SchemaBuildResult> {
    let models = &dmmf.datamodel.models;
    let dmmf_enums = &dmmf.datamodel.enums;
    let ignored: HashSet<&str> = options.ignore_tables.iter().map(String::as_str).collect();
    let mut unsupported: Vec<UnsupportedEntry> = Vec::new();

    let mut enums: Vec<EnumIR> = Vec::new();
    for item in dmmf_enums {
        if item.values.is_empty() {
            bail!(
                "enum {}: database enums must have at least one value",
                item.name
            );
        }
        let values: Vec<EnumValueIR> = item
            .values
            .iter()
            .map(|value| EnumValueIR {
                name: to_pascal_case(&value.name),
                db_name: value.db_name.clone().unwrap_or_else(|| value.name.clone()),
            })
            .collect();
        assert_unique(
            values.iter().map(|value| value.name.clone()),
            &format!("enum {}", item.name),
        )?;
        enums.push(EnumIR {
            name: to_pascal_case(&item.name),
            db_name: item.db_name.clone().unwrap_or_else(|| item.name.clone()),
            package: enum_package_name(&item.name),
            values,
        });
    }
    assert_unique(enums.iter().map(|item| item.name.clone()), "enums")?;
    assert_unique(
        enums.iter().map(|item| item.package.clone()),
        "enum packages",
    )?;

    let enum_by_name: HashMap<String, &EnumIR> =
        enums.iter().map(|item| (item.name.clone(), item)).collect();

    let mut table_name_counts: HashMap<String, usize> = HashMap::new();
    for model in models {
        let db_name = model.db_name.clone().unwrap_or_else(|| model.name.clone());
        if ignored.contains(db_name.as_str()) {
            continue;
        }
        let base = to_snake_case(&db_name);
        *table_name_counts.entry(base).or_insert(0) += 1;
    }

    let mut tables: Vec<TableIR> = Vec::new();
    let mut model_infos: HashMap<String, ModelInfo> = HashMap::new();

    for model in models {
        let schema = model.schema.clone().unwrap_or_else(|| "public".to_string());
        let db_name = model.db_name.clone().unwrap_or_else(|| model.name.clone());
        if ignored.contains(db_name.as_str()) {
            continue;
        }
        let base = to_snake_case(&db_name);
        let table_name = if table_name_counts.get(&base).copied().unwrap_or(0) > 1 {
            to_snake_case(&format!("{schema}_{db_name}"))
        } else {
            base
        };

        let mut columns: Vec<ColumnIR> = Vec::new();
        let mut column_by_field: HashMap<String, String> = HashMap::new();
        let mut column_names: Vec<String> = Vec::new();

        for field in &model.fields {
            if field.kind == "object" {
                continue;
            }
            let column_name = to_snake_case(&field.name);
            if column_by_field.contains_key(&field.name) {
                bail!("table {table_name}: duplicate field {}", field.name);
            }
            column_by_field.insert(field.name.clone(), column_name.clone());
            column_names.push(column_name.clone());

            let default = normalize_default(field);
            let base = ColumnIR {
                name: column_name.clone(),
                db_name: field.db_name.clone().unwrap_or_else(|| field.name.clone()),
                nullable: !field.is_required,
                unique: field.is_unique,
                default,
                ty: SemanticType::Unsupported,
                native_type: native_name(field),
                enum_name: None,
            };

            if field.kind == "enum" {
                if field.is_list {
                    columns.push(ColumnIR {
                        ty: SemanticType::Unsupported,
                        ..base
                    });
                    unsupported.push(UnsupportedEntry {
                        kind: UnsupportedKind::ColumnType,
                        table: Some(table_name.clone()),
                        column: Some(column_name),
                        schema: None,
                        name: None,
                        fields: None,
                        ty: Some(native_name(field)),
                        reason: "array/list columns are not supported".to_string(),
                    });
                    continue;
                }
                let enum_ir = enum_by_name.get(&to_pascal_case(&field.ty));
                match enum_ir {
                    Some(item) => columns.push(ColumnIR {
                        ty: SemanticType::Enum,
                        enum_name: Some(item.name.clone()),
                        ..base
                    }),
                    None => {
                        columns.push(ColumnIR {
                            ty: SemanticType::Unsupported,
                            ..base
                        });
                        unsupported.push(UnsupportedEntry {
                            kind: UnsupportedKind::ColumnType,
                            table: Some(table_name.clone()),
                            column: Some(column_name),
                            schema: None,
                            name: None,
                            fields: None,
                            ty: Some(native_name(field)),
                            reason: format!(
                                "enum \"{}\" was not present in the DMMF enum list",
                                field.ty
                            ),
                        });
                    }
                }
                continue;
            }

            let (ty, reason) = map_scalar(field);
            columns.push(ColumnIR { ty, ..base });
            if ty == SemanticType::Unsupported {
                unsupported.push(UnsupportedEntry {
                    kind: UnsupportedKind::ColumnType,
                    table: Some(table_name.clone()),
                    column: Some(column_name),
                    schema: None,
                    name: None,
                    fields: None,
                    ty: Some(native_name(field)),
                    reason: reason.unwrap_or_else(|| "unsupported column type".to_string()),
                });
            }
        }

        assert_unique(column_names.iter().cloned(), &format!("table {table_name}"))?;

        let mut primary_key: Vec<String> = Vec::new();
        match &model.primary_key {
            Some(pk) if !pk.fields.is_empty() => {
                for field_name in &pk.fields {
                    match column_by_field.get(field_name) {
                        Some(column) => primary_key.push(column.clone()),
                        None => unsupported.push(UnsupportedEntry {
                            kind: UnsupportedKind::UniqueConstraint,
                            table: Some(table_name.clone()),
                            column: None,
                            schema: None,
                            name: pk.name.clone(),
                            fields: Some(pk.fields.clone()),
                            ty: None,
                            reason: format!(
                                "primary key references unknown field \"{field_name}\""
                            ),
                        }),
                    }
                }
            }
            _ => {
                for field in &model.fields {
                    if field.is_id
                        && let Some(column) = column_by_field.get(&field.name)
                    {
                        primary_key.push(column.clone());
                    }
                }
            }
        }

        let mut table = TableIR {
            model: model.name.clone(),
            name: table_name,
            db_name: db_name.clone(),
            schema,
            primary_key,
            columns,
            indexes: Vec::new(),
        };

        for index in model.unique_indexes.iter().flatten() {
            if index.fields.len() > 1 {
                let db_columns = to_db_columns(&table.columns, &column_by_field, &index.fields);
                let name = index.name.clone().unwrap_or_else(|| {
                    to_snake_case(&format!("{db_name}_{}_key", db_columns.join("_")))
                });
                add_table_index(&mut table, name, db_columns, true);
            } else if index.fields.len() == 1 {
                let accessor = column_by_field.get(&index.fields[0]);
                if let Some(column) = table
                    .columns
                    .iter_mut()
                    .find(|column| Some(&column.name) == accessor)
                {
                    column.unique = true;
                }
            }
        }

        for fields in model.unique_fields.iter().flatten() {
            if fields.len() > 1 {
                let db_columns = to_db_columns(&table.columns, &column_by_field, fields);
                let name = to_snake_case(&format!("{db_name}_{}_key", db_columns.join("_")));
                add_table_index(&mut table, name, db_columns, true);
            } else if fields.len() == 1 {
                let accessor = column_by_field.get(&fields[0]);
                if let Some(column) = table
                    .columns
                    .iter_mut()
                    .find(|column| Some(&column.name) == accessor)
                {
                    column.unique = true;
                }
            }
        }

        let table_index = tables.len();
        tables.push(table);
        model_infos.insert(
            model.name.clone(),
            ModelInfo {
                table_index,
                column_by_field,
            },
        );
    }

    assert_unique(tables.iter().map(|table| table.name.clone()), "tables")?;
    assert_unique(
        tables.iter().map(|table| table_type_name(&table.name)),
        "table type names",
    )?;

    for index in &dmmf.datamodel.indexes {
        if matches!(index.kind.as_deref(), Some("id" | "unique")) {
            continue;
        }
        let Some(info) = model_infos.get(&index.model) else {
            continue;
        };
        let table_index = info.table_index;
        let db_columns: Vec<String> = index
            .fields
            .iter()
            .flatten()
            .map(|field| {
                let accessor = info
                    .column_by_field
                    .get(&field.name)
                    .cloned()
                    .unwrap_or_else(|| to_snake_case(&field.name));
                tables[table_index]
                    .columns
                    .iter()
                    .find(|column| column.name == accessor)
                    .map(|column| column.db_name.clone())
                    .unwrap_or(accessor)
            })
            .collect();
        if db_columns.is_empty() {
            continue;
        }
        let name = index
            .db_name
            .clone()
            .or_else(|| index.name.clone())
            .unwrap_or_else(|| {
                to_snake_case(&format!(
                    "{}_{}_idx",
                    tables[table_index].db_name,
                    db_columns.join("_")
                ))
            });
        add_table_index(&mut tables[table_index], name, db_columns, false);
    }

    for table in &mut tables {
        table.indexes.sort_by(|left, right| {
            let left_key = format!(
                "{}\u{0}{}\u{0}{}",
                left.name,
                left.columns.join(","),
                left.unique
            );
            let right_key = format!(
                "{}\u{0}{}\u{0}{}",
                right.name,
                right.columns.join(","),
                right.unique
            );
            compare_identifiers(&left_key, &right_key)
        });
    }

    let mut foreign_keys: Vec<ForeignKeyIR> = Vec::new();
    let mut seen_foreign_keys: HashSet<String> = HashSet::new();

    for model in models {
        let Some(info) = model_infos.get(&model.name) else {
            continue;
        };
        for field in &model.fields {
            if field.kind != "object" {
                continue;
            }
            let Some(from_fields) = field.relation_from_fields.as_ref() else {
                continue;
            };
            let Some(to_fields) = field.relation_to_fields.as_ref() else {
                continue;
            };
            if from_fields.is_empty() || to_fields.is_empty() {
                continue;
            }
            let Some(target) = model_infos.get(&field.ty) else {
                unsupported.push(UnsupportedEntry {
                    kind: UnsupportedKind::ForeignKey,
                    table: Some(tables[info.table_index].name.clone()),
                    column: None,
                    schema: None,
                    name: field.relation_name.clone(),
                    fields: None,
                    ty: None,
                    reason: format!("relation target \"{}\" is not an emitted table", field.ty),
                });
                continue;
            };

            let from_columns: Vec<String> = from_fields
                .iter()
                .map(|name| {
                    info.column_by_field
                        .get(name)
                        .cloned()
                        .unwrap_or_else(|| name.clone())
                })
                .collect();
            let to_columns: Vec<String> = to_fields
                .iter()
                .map(|name| {
                    target
                        .column_by_field
                        .get(name)
                        .cloned()
                        .unwrap_or_else(|| name.clone())
                })
                .collect();

            let from_table = tables[info.table_index].name.clone();
            let to_table = tables[target.table_index].name.clone();
            let key = format!(
                "{}({})->{}({})",
                from_table,
                from_columns.join(","),
                to_table,
                to_columns.join(",")
            );
            if !seen_foreign_keys.insert(key) {
                continue;
            }

            foreign_keys.push(ForeignKeyIR {
                name: field.relation_name.clone().unwrap_or_else(|| {
                    format!("{}_{}_{}", from_table, from_columns.join("_"), to_table)
                }),
                from_table,
                from_columns,
                to_table,
                to_columns,
                on_delete: field.relation_on_delete.clone(),
                on_update: field.relation_on_update.clone(),
            });
        }
    }

    tables.sort_by(|left, right| compare_identifiers(&left.name, &right.name));
    enums.sort_by(|left, right| compare_identifiers(&left.package, &right.package));
    foreign_keys.sort_by(|left, right| {
        let left_key = format!(
            "{}\u{0}{}\u{0}{}",
            left.from_table,
            left.from_columns.join(","),
            left.to_table
        );
        let right_key = format!(
            "{}\u{0}{}\u{0}{}",
            right.from_table,
            right.from_columns.join(","),
            right.to_table
        );
        compare_identifiers(&left_key, &right_key)
    });

    Ok(SchemaBuildResult {
        schema: SchemaIR {
            version: SCHEMA_IR_VERSION,
            generator: "prisma-lt".to_string(),
            dialect: "postgres".to_string(),
            prisma_version: options.prisma_version.clone(),
            tables,
            enums,
            foreign_keys,
        },
        unsupported: UnsupportedIR {
            version: SCHEMA_IR_VERSION,
            entries: sort_entries(unsupported),
        },
    })
}
