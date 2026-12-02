//! Canonical schema IR shared by the DMMF importer and the LT emitter.
//!
//! The JSON shape is deterministic: stable ordering, no timestamps, and an
//! explicit format version. Bump [`SCHEMA_IR_VERSION`] only when the shape or
//! the meaning of a field changes.

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const SCHEMA_IR_VERSION: u32 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SemanticType {
    Int,
    Float,
    Str,
    Bool,
    Decimal,
    Uuid,
    Temporal,
    Enum,
    Unsupported,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum DefaultIR {
    Autoincrement,
    Now,
    Uuid {
        #[serde(skip_serializing_if = "Option::is_none")]
        version: Option<String>,
    },
    Cuid {
        #[serde(skip_serializing_if = "Option::is_none")]
        version: Option<String>,
    },
    Dbgenerated {
        value: String,
    },
    Literal {
        value: Value,
    },
    Function {
        name: String,
        args: Vec<String>,
    },
    Unknown {
        value: String,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ColumnIR {
    /// Accessor name (snake_case).
    pub name: String,
    /// SQL column name.
    #[serde(rename = "dbName")]
    pub db_name: String,
    pub nullable: bool,
    pub unique: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub default: Option<DefaultIR>,
    #[serde(rename = "type")]
    pub ty: SemanticType,
    /// Native type reported by Prisma, or the Prisma scalar when absent.
    #[serde(rename = "nativeType")]
    pub native_type: String,
    /// Set when `ty` is [`SemanticType::Enum`].
    #[serde(rename = "enum", skip_serializing_if = "Option::is_none")]
    pub enum_name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct IndexIR {
    /// Index/constraint name from the database.
    pub name: String,
    /// SQL column names, in index order.
    pub columns: Vec<String>,
    /// True for unique constraints/indexes.
    pub unique: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TableIR {
    /// Prisma model name.
    pub model: String,
    /// Accessor/binding name (snake_case).
    pub name: String,
    /// SQL table name.
    #[serde(rename = "dbName")]
    pub db_name: String,
    /// SQL schema name.
    pub schema: String,
    /// Column accessor names.
    #[serde(rename = "primaryKey")]
    pub primary_key: Vec<String>,
    pub columns: Vec<ColumnIR>,
    /// Non-primary indexes and composite unique constraints.
    pub indexes: Vec<IndexIR>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EnumValueIR {
    /// Accessor/variant name (PascalCase).
    pub name: String,
    /// SQL enum value.
    #[serde(rename = "dbName")]
    pub db_name: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EnumIR {
    /// LT enum type name (PascalCase).
    pub name: String,
    /// SQL enum name.
    #[serde(rename = "dbName")]
    pub db_name: String,
    /// Generated package name, e.g. `schema_enum_role`.
    pub package: String,
    pub values: Vec<EnumValueIR>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ForeignKeyIR {
    pub name: String,
    #[serde(rename = "fromTable")]
    pub from_table: String,
    #[serde(rename = "fromColumns")]
    pub from_columns: Vec<String>,
    #[serde(rename = "toTable")]
    pub to_table: String,
    #[serde(rename = "toColumns")]
    pub to_columns: Vec<String>,
    #[serde(rename = "onDelete", skip_serializing_if = "Option::is_none")]
    pub on_delete: Option<String>,
    #[serde(rename = "onUpdate", skip_serializing_if = "Option::is_none")]
    pub on_update: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SchemaIR {
    pub version: u32,
    pub generator: String,
    pub dialect: String,
    #[serde(rename = "prismaVersion")]
    pub prisma_version: String,
    pub tables: Vec<TableIR>,
    pub enums: Vec<EnumIR>,
    #[serde(rename = "foreignKeys")]
    pub foreign_keys: Vec<ForeignKeyIR>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum UnsupportedKind {
    ColumnType,
    Schema,
    Index,
    UniqueConstraint,
    ForeignKey,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct UnsupportedEntry {
    pub kind: UnsupportedKind,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub table: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schema: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fields: Option<Vec<String>>,
    #[serde(rename = "type", skip_serializing_if = "Option::is_none")]
    pub ty: Option<String>,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct UnsupportedIR {
    pub version: u32,
    pub entries: Vec<UnsupportedEntry>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct SchemaBuildResult {
    pub schema: SchemaIR,
    pub unsupported: UnsupportedIR,
}
