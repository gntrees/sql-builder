use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::{Value, json};
use sql_builder_schema::dmmf::{
    BuildSchemaOptions, DmmfDocument, DmmfEnum, DmmfEnumValue, DmmfField, DmmfModel,
    build_schema_ir,
};
use sql_builder_schema::emit::emit_lt;
use sql_builder_schema::types::{ColumnIR, DefaultIR, SchemaBuildResult, SchemaIR, SemanticType};

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn fixture() -> DmmfDocument {
    let path = repo_root().join("schema/test/fixtures/dmmf.json");
    serde_json::from_str(&fs::read_to_string(path).expect("fixture")).expect("parse fixture")
}

fn build(document: &DmmfDocument) -> SchemaBuildResult {
    build_schema_ir(
        document,
        &BuildSchemaOptions {
            prisma_version: "7.10.1".to_string(),
            ignore_tables: Vec::new(),
        },
    )
    .expect("build schema")
}

fn build_with(document: &DmmfDocument, ignore: &[&str]) -> SchemaBuildResult {
    build_schema_ir(
        document,
        &BuildSchemaOptions {
            prisma_version: "7.10.1".to_string(),
            ignore_tables: ignore.iter().map(|item| item.to_string()).collect(),
        },
    )
    .expect("build schema")
}

fn column<'a>(schema: &'a SchemaIR, table: &str, name: &str) -> &'a ColumnIR {
    schema
        .tables
        .iter()
        .find(|item| item.name == table)
        .and_then(|item| item.columns.iter().find(|column| column.name == name))
        .unwrap_or_else(|| panic!("missing column {table}.{name}"))
}

fn scalar(name: &str) -> DmmfField {
    DmmfField {
        name: name.to_string(),
        db_name: None,
        kind: "scalar".to_string(),
        ty: "Int".to_string(),
        is_list: false,
        is_required: true,
        is_unique: false,
        is_id: false,
        has_default_value: false,
        default: None,
        native_type: None,
        relation_name: None,
        relation_from_fields: None,
        relation_to_fields: None,
        relation_on_delete: None,
        relation_on_update: None,
    }
}

fn object(name: &str, ty: &str, from: &[&str], to: &[&str]) -> DmmfField {
    DmmfField {
        name: name.to_string(),
        db_name: None,
        kind: "object".to_string(),
        ty: ty.to_string(),
        is_list: false,
        is_required: false,
        is_unique: false,
        is_id: false,
        has_default_value: false,
        default: None,
        native_type: None,
        relation_name: None,
        relation_from_fields: Some(from.iter().map(|item| item.to_string()).collect()),
        relation_to_fields: Some(to.iter().map(|item| item.to_string()).collect()),
        relation_on_delete: None,
        relation_on_update: None,
    }
}

fn enum_field(name: &str, ty: &str) -> DmmfField {
    DmmfField {
        name: name.to_string(),
        db_name: None,
        kind: "enum".to_string(),
        ty: ty.to_string(),
        is_list: false,
        is_required: true,
        is_unique: false,
        is_id: false,
        has_default_value: false,
        default: None,
        native_type: None,
        relation_name: None,
        relation_from_fields: None,
        relation_to_fields: None,
        relation_on_delete: None,
        relation_on_update: None,
    }
}

fn model(name: &str, fields: Vec<DmmfField>) -> DmmfModel {
    DmmfModel {
        name: name.to_string(),
        db_name: None,
        schema: None,
        fields,
        primary_key: None,
        unique_fields: None,
        unique_indexes: None,
    }
}

fn document(models: Vec<DmmfModel>, enums: Vec<DmmfEnum>) -> DmmfDocument {
    DmmfDocument {
        datamodel: sql_builder_schema::dmmf::DmmfDatamodel {
            models,
            enums,
            indexes: Vec::new(),
        },
    }
}

#[test]
fn keeps_tables_from_every_schema() {
    let result = build(&fixture());
    let names: Vec<&str> = result
        .schema
        .tables
        .iter()
        .map(|table| table.name.as_str())
        .collect();
    assert_eq!(names, ["audit", "organizations", "users"]);
    assert_eq!(
        result
            .schema
            .tables
            .iter()
            .find(|table| table.name == "audit")
            .map(|table| table.schema.as_str()),
        Some("auth")
    );
    assert!(
        !result
            .unsupported
            .entries
            .iter()
            .any(|entry| entry.kind == sql_builder_schema::types::UnsupportedKind::Schema)
    );
}

#[test]
fn maps_columns_defaults_enums_and_unsupported_types() {
    let result = build(&fixture());
    let schema = &result.schema;
    let users = schema
        .tables
        .iter()
        .find(|table| table.name == "users")
        .expect("users");
    assert_eq!(users.primary_key, ["id"]);
    assert_eq!(users.db_name, "users");

    assert_eq!(column(schema, "users", "id").ty, SemanticType::Int);
    assert!(!column(schema, "users", "id").nullable);
    assert!(matches!(
        column(schema, "users", "id").default,
        Some(DefaultIR::Autoincrement)
    ));
    assert_eq!(column(schema, "users", "email").ty, SemanticType::Str);
    assert!(column(schema, "users", "email").unique);
    assert_eq!(
        column(schema, "users", "display_name").ty,
        SemanticType::Str
    );
    assert!(column(schema, "users", "display_name").nullable);
    assert_eq!(column(schema, "users", "role").ty, SemanticType::Enum);
    assert_eq!(
        column(schema, "users", "role").enum_name.as_deref(),
        Some("Role")
    );
    assert!(matches!(
        &column(schema, "users", "role").default,
        Some(DefaultIR::Literal { value }) if value == &json!("USER")
    ));
    assert_eq!(
        column(schema, "users", "created_at").ty,
        SemanticType::Temporal
    );
    assert!(matches!(
        column(schema, "users", "created_at").default,
        Some(DefaultIR::Now)
    ));
    assert_eq!(
        column(schema, "users", "external_id").ty,
        SemanticType::Uuid
    );
    assert!(column(schema, "users", "external_id").nullable);
    assert_eq!(column(schema, "users", "balance").ty, SemanticType::Decimal);
    assert_eq!(
        column(schema, "users", "metadata").ty,
        SemanticType::Unsupported
    );
    assert_eq!(column(schema, "users", "metadata").native_type, "JsonB");
}

#[test]
fn maps_enums_with_database_values() {
    let result = build(&fixture());
    let role = &result.schema.enums[0];
    assert_eq!(role.name, "Role");
    assert_eq!(role.db_name, "role");
    assert_eq!(role.package, "schema_enum_role");
    assert_eq!(
        role.values,
        [
            sql_builder_schema::types::EnumValueIR {
                name: "Admin".to_string(),
                db_name: "admin".to_string()
            },
            sql_builder_schema::types::EnumValueIR {
                name: "User".to_string(),
                db_name: "user".to_string()
            }
        ]
    );
}

#[test]
fn marks_enum_arrays_as_unsupported() {
    let mut source = fixture();
    let user = source
        .datamodel
        .models
        .iter_mut()
        .find(|model| model.name == "User")
        .expect("User");
    let mut roles = enum_field("roles", "Role");
    roles.is_list = true;
    user.fields.push(roles);

    let result = build(&source);
    let roles = column(&result.schema, "users", "roles");
    assert_eq!(roles.ty, SemanticType::Unsupported);
    assert_eq!(roles.native_type, "Role");
    assert!(result.unsupported.entries.iter().any(|entry| {
        entry.kind == sql_builder_schema::types::UnsupportedKind::ColumnType
            && entry.table.as_deref() == Some("users")
            && entry.column.as_deref() == Some("roles")
            && entry.reason == "array/list columns are not supported"
    }));
}

#[test]
fn extracts_foreign_keys_from_the_owning_side() {
    let result = build(&fixture());
    assert_eq!(result.schema.foreign_keys.len(), 1);
    let fk = &result.schema.foreign_keys[0];
    assert_eq!(fk.name, "UserToOrganization");
    assert_eq!(fk.from_table, "users");
    assert_eq!(fk.from_columns, ["org_id"]);
    assert_eq!(fk.to_table, "organizations");
    assert_eq!(fk.to_columns, ["id"]);
    assert_eq!(fk.on_delete.as_deref(), Some("Cascade"));
    assert_eq!(fk.on_update.as_deref(), Some("Cascade"));
}

#[test]
fn emits_composite_uniques_and_indexes_as_metadata() {
    let result = build(&fixture());
    let users = result
        .schema
        .tables
        .iter()
        .find(|table| table.name == "users")
        .expect("users");
    assert!(users.indexes.iter().any(|index| {
        index.name == "users_email_org_id_key"
            && index.columns == ["email", "orgId"]
            && index.unique
    }));
    assert!(users.indexes.iter().any(|index| {
        index.name == "users_email_idx" && index.columns == ["email"] && !index.unique
    }));
    use sql_builder_schema::types::UnsupportedKind;
    assert!(!result.unsupported.entries.iter().any(|entry| {
        entry.kind == UnsupportedKind::Index || entry.kind == UnsupportedKind::UniqueConstraint
    }));
    assert!(result.unsupported.entries.iter().any(|entry| {
        entry.kind == UnsupportedKind::ColumnType
            && entry.table.as_deref() == Some("users")
            && entry.column.as_deref() == Some("metadata")
            && entry.ty.as_deref() == Some("JsonB")
            && entry.reason == "JSON values have no LT value type yet"
    }));
}

#[test]
fn prefixes_accessors_when_two_schemas_share_a_table_name() {
    let mut source = fixture();
    let audit = source
        .datamodel
        .models
        .iter()
        .find(|model| model.name == "Audit")
        .expect("Audit")
        .clone();
    let mut public = audit;
    public.name = "PublicAudit".to_string();
    public.schema = Some("public".to_string());
    public.db_name = Some("audit".to_string());
    source.datamodel.models.push(public);

    let result = build(&source);
    let mut names: Vec<&str> = result
        .schema
        .tables
        .iter()
        .filter(|table| table.db_name == "audit")
        .map(|table| table.name.as_str())
        .collect();
    names.sort();
    assert_eq!(names, ["auth_audit", "public_audit"]);
}

#[test]
fn extracts_composite_foreign_keys_with_aligned_columns() {
    let mut source = fixture();
    let user = source
        .datamodel
        .models
        .iter_mut()
        .find(|model| model.name == "User")
        .expect("User");
    let relation = user
        .fields
        .iter_mut()
        .find(|field| field.kind == "object")
        .expect("relation");
    relation.relation_from_fields = Some(vec!["orgId".to_string(), "email".to_string()]);
    relation.relation_to_fields = Some(vec!["id".to_string(), "name".to_string()]);

    let result = build(&source);
    let fk = &result.schema.foreign_keys[0];
    assert_eq!(fk.from_columns, ["org_id", "email"]);
    assert_eq!(fk.to_columns, ["id", "name"]);
    assert!(
        !result
            .unsupported
            .entries
            .iter()
            .any(|entry| { entry.kind == sql_builder_schema::types::UnsupportedKind::ForeignKey })
    );
}

#[test]
fn can_ignore_internal_tables() {
    let result = build_with(&fixture(), &["users"]);
    let names: Vec<&str> = result
        .schema
        .tables
        .iter()
        .map(|table| table.name.as_str())
        .collect();
    assert_eq!(names, ["audit", "organizations"]);
}

#[test]
fn is_deterministic() {
    let first = serde_json::to_string(&build(&fixture())).expect("json");
    let second = serde_json::to_string(&build(&fixture())).expect("json");
    assert_eq!(first, second);
}

fn files_by_name(document: &DmmfDocument) -> std::collections::BTreeMap<String, String> {
    let result = build(document);
    emit_lt(&result.schema)
        .expect("emit")
        .into_iter()
        .map(|file| (file.name, file.content))
        .collect()
}

#[test]
fn emits_the_expected_package_set() {
    let files = files_by_name(&fixture());
    let names: Vec<&str> = files.keys().map(String::as_str).collect();
    assert_eq!(
        names,
        [
            "schema_all.lt",
            "schema_bool.lt",
            "schema_decimal.lt",
            "schema_enum_role.lt",
            "schema_float.lt",
            "schema_int.lt",
            "schema_meta.lt",
            "schema_nullable_str.lt",
            "schema_nullable_uuid.lt",
            "schema_relations.lt",
            "schema_str.lt",
            "schema_table_audit.lt",
            "schema_table_organizations.lt",
            "schema_table_users.lt",
            "schema_tables.lt",
            "schema_temporal.lt",
            "schema_unsupported.lt",
            "schema_uuid.lt",
        ]
    );
}

#[test]
fn keeps_sql_names_separate_from_accessor_names() {
    let files = files_by_name(&fixture());
    let users = &files["schema_table_users.lt"];
    assert!(users.contains("embed table_info: Table"));
    assert!(users.contains("display_name: NullableStrColumn"));
    assert!(users.contains("column: \"displayName\""));
    assert!(users.contains("column: \"createdAt\""));
    assert!(users.contains("column: \"orgId\""));
    assert!(users.contains("metadata: UnsupportedColumn"));
    assert!(users.contains("sql_type: \"JsonB\""));

    assert!(files["schema_table_audit.lt"].contains("schema: Some(\"auth\""));

    let meta = &files["schema_tables.lt"];
    assert!(meta.contains("export USERS_META: TableMeta"));
    assert!(meta.contains("primary_key: [\"id\"]"));
    assert!(meta.contains("default_sql: \"autoincrement\""));
    assert!(meta.contains("default_sql: \"'USER'\""));
    assert!(meta.contains("export ALL_TABLE_META: List<TableMeta>"));
    assert!(meta.contains("export AUDIT_META: TableMeta"));
}

#[test]
fn emits_typed_operators_and_enum_values() {
    let files = files_by_name(&fixture());
    assert!(files["schema_int.lt"].contains("export gt :: (c: IntColumn, v: I64) -> Expr"));
    assert!(
        files["schema_int.lt"]
            .contains("export is_distinct_from :: (c: IntColumn, v: I64) -> Expr")
    );
    assert!(
        files["schema_enum_role.lt"]
            .contains("export is_not_distinct_from :: (c: RoleColumn, v: Role) -> Expr")
    );
    assert!(files["schema_str.lt"].contains("export ilike :: (c: StrColumn, v: Utf8) -> Expr"));
    assert!(!files["schema_bool.lt"].contains("export gt ::"));
    assert!(files["schema_enum_role.lt"].contains("Role.Admin => \"admin\""));
    assert!(files["schema_enum_role.lt"].contains("export eq :: (c: RoleColumn, v: Role) -> Expr"));
}

fn bindings(document: &DmmfDocument) -> String {
    files_by_name(document)
        .get("schema_relations.lt")
        .cloned()
        .expect("relations")
}

#[test]
fn emits_forward_and_inverse_relation_bindings() {
    let relations = bindings(&fixture());
    assert!(relations.contains("export RelationMeta :: struct"));
    assert!(relations.contains("export USERS_ORGANIZATIONS: RelationMeta"));
    assert!(relations.contains("export ORGANIZATIONS_USERS: RelationMeta"));
    assert!(relations.contains("from_table: \"users\""));
    assert!(relations.contains("from_column: \"orgId\""));
    assert!(relations.contains("to_table: \"organizations\""));
    assert!(relations.contains("on_delete: \"Cascade\""));
    assert!(relations.contains("export ALL_RELATIONS: List<RelationMeta>"));
}

#[test]
fn emits_composite_relation_bindings() {
    let mut source = fixture();
    let user = source
        .datamodel
        .models
        .iter_mut()
        .find(|model| model.name == "User")
        .expect("User");
    let relation = user
        .fields
        .iter_mut()
        .find(|field| field.kind == "object")
        .expect("relation");
    relation.relation_from_fields = Some(vec!["orgId".to_string(), "email".to_string()]);
    relation.relation_to_fields = Some(vec!["id".to_string(), "name".to_string()]);

    let relations = bindings(&source);
    assert!(relations.contains("export CompositeRelationMeta :: struct"));
    assert!(relations.contains("export USERS_ORGANIZATIONS: CompositeRelationMeta"));
    assert!(relations.contains("from_columns: [\"orgId\", \"email\"]"));
    assert!(relations.contains("to_columns: [\"id\", \"name\"]"));
    assert!(relations.contains("export ALL_COMPOSITE_RELATIONS"));
    assert!(!relations.contains("export ALL_RELATIONS"));
}

#[test]
fn emits_index_metadata_and_nullable_packages() {
    let files = files_by_name(&fixture());
    assert!(files["schema_meta.lt"].contains("export IndexMeta :: struct"));
    assert!(files["schema_meta.lt"].contains("indexes: List<IndexMeta>"));
    let tables = &files["schema_tables.lt"];
    assert!(tables.contains("name: \"users_email_org_id_key\""));
    assert!(tables.contains("columns: [\"email\", \"orgId\"]"));
    assert!(tables.contains("name: \"users_email_idx\""));
    assert!(tables.contains("unique: false"));

    let nullable = &files["schema_nullable_str.lt"];
    assert!(nullable.contains("export NullableStrColumn :: struct"));
    assert!(
        nullable.contains("export assign :: (c: NullableStrColumn, v: Option<Utf8>) -> Assignment")
    );
    assert!(nullable.contains("Some(item) => Assignment"));
    assert!(nullable.contains("None => Assignment"));
    assert!(nullable.contains("export like :: (c: NullableStrColumn, v: Utf8) -> Expr"));
    assert!(files["schema_nullable_uuid.lt"].contains("export NullableUuidColumn :: struct"));
    assert!(!files.contains_key("schema_nullable_int.lt"));
}

#[test]
fn emits_typed_assignments_and_alias_helpers() {
    let files = files_by_name(&fixture());
    assert!(
        files["schema_int.lt"].contains("export assign :: (c: IntColumn, v: I64) -> Assignment")
    );
    assert!(
        files["schema_str.lt"].contains("export assign :: (c: StrColumn, v: Utf8) -> Assignment")
    );
    assert!(
        files["schema_bool.lt"].contains("export assign :: (c: BoolColumn, v: Bool) -> Assignment")
    );
    assert!(
        files["schema_decimal.lt"]
            .contains("export assign :: (c: DecimalColumn, v: Utf8) -> Assignment")
    );
    assert!(
        files["schema_enum_role.lt"]
            .contains("export assign :: (c: RoleColumn, v: Role) -> Assignment")
    );
    assert!(files["schema_enum_role.lt"].contains("Assignment(column: c.column, value: param(v))"));
    assert!(files["schema_int.lt"].contains("export assign_null :: (c: IntColumn) -> Assignment"));
    assert!(!files["schema_unsupported.lt"].contains("assign"));
    assert!(
        files["schema_table_users.lt"]
            .contains("export alias :: (t: UsersTable, name: Utf8) -> UsersTable")
    );
    assert!(files["schema_table_users.lt"].contains("alias: Some(name)"));
}

#[test]
fn emits_one_binding_for_a_self_reference() {
    let mut id = scalar("id");
    id.is_id = true;
    let mut parent_id = scalar("parent_id");
    parent_id.is_required = false;
    let source = document(
        vec![model(
            "Category",
            vec![
                id,
                parent_id,
                object("parent", "Category", &["parent_id"], &["id"]),
            ],
        )],
        Vec::new(),
    );
    let result = build(&source);
    let relations = bindings(&source);
    assert!(
        !result
            .unsupported
            .entries
            .iter()
            .any(|entry| { entry.kind == sql_builder_schema::types::UnsupportedKind::ForeignKey })
    );
    assert!(
        result.unsupported.entries.is_empty(),
        "unexpected unsupported entries: {:?}",
        result.unsupported.entries
    );
    assert_eq!(relations.matches("export CATEGORY_CATEGORY:").count(), 1);
}

#[test]
fn disambiguates_two_self_references() {
    let mut id = scalar("id");
    id.is_id = true;
    let mut parent_id = scalar("parent_id");
    parent_id.is_required = false;
    let mut mentor_id = scalar("mentor_id");
    mentor_id.is_required = false;
    let source = document(
        vec![model(
            "Category",
            vec![
                id,
                parent_id,
                mentor_id,
                object("parent", "Category", &["parent_id"], &["id"]),
                object("mentor", "Category", &["mentor_id"], &["id"]),
            ],
        )],
        Vec::new(),
    );
    let relations = bindings(&source);
    assert!(relations.contains("export CATEGORY_CATEGORY_PARENT_ID: RelationMeta"));
    assert!(relations.contains("export CATEGORY_CATEGORY_MENTOR_ID: RelationMeta"));
}

#[test]
fn disambiguates_foreign_keys_in_opposite_directions() {
    let mut user_id = scalar("id");
    user_id.is_id = true;
    let mut deal_id = scalar("deal_id");
    deal_id.is_required = false;
    let mut deal_pk = scalar("id");
    deal_pk.is_id = true;
    let mut user_id_fk = scalar("user_id");
    user_id_fk.is_required = false;
    let source = document(
        vec![
            model(
                "User",
                vec![
                    user_id,
                    deal_id,
                    object("deal", "Deal", &["deal_id"], &["id"]),
                ],
            ),
            model(
                "Deal",
                vec![
                    deal_pk,
                    user_id_fk,
                    object("user", "User", &["user_id"], &["id"]),
                ],
            ),
        ],
        Vec::new(),
    );
    let relations = bindings(&source);
    for name in [
        "user_deal_deal_id",
        "deal_user_deal_id",
        "deal_user_user_id",
        "user_deal_user_id",
    ] {
        assert!(
            relations.contains(&format!(
                "export {}: RelationMeta ::",
                name.to_ascii_uppercase()
            )),
            "missing {name}"
        );
    }
}

#[test]
fn reuses_the_canonical_enum_type_in_nullable_packages() {
    let mut id = scalar("id");
    id.is_id = true;
    let source = document(
        vec![model(
            "User",
            vec![
                id,
                enum_field("role", "Role"),
                enum_field("backup_role", "Role"),
            ],
        )],
        vec![DmmfEnum {
            name: "Role".to_string(),
            db_name: None,
            values: vec![
                DmmfEnumValue {
                    name: "ADMIN".to_string(),
                    db_name: None,
                },
                DmmfEnumValue {
                    name: "USER".to_string(),
                    db_name: None,
                },
            ],
        }],
    );
    let mut source = source;
    source.datamodel.models[0].fields[2].is_required = false;
    let files = files_by_name(&source);
    let canonical = &files["schema_enum_role.lt"];
    let nullable = &files["schema_enum_role_nullable.lt"];
    assert!(canonical.contains("export Role :: enum"));
    assert!(!nullable.contains("export Role :: enum"));
    assert!(nullable.contains("schema_enum_role { Role, role_value } :: import"));
    assert!(nullable.contains("export NullableRoleColumn :: struct"));
}

#[test]
fn imports_an_enum_package_by_its_stored_name() {
    let mut id = scalar("id");
    id.is_id = true;
    let source = document(
        vec![model("User", vec![id, enum_field("role", "Role2fa")])],
        vec![DmmfEnum {
            name: "role_2fa".to_string(),
            db_name: None,
            values: vec![DmmfEnumValue {
                name: "USER".to_string(),
                db_name: None,
            }],
        }],
    );
    let files = files_by_name(&source);
    assert!(files.contains_key("schema_enum_role_2fa.lt"));
    let users = &files["schema_table_user.lt"];
    assert!(users.contains("schema_enum_role_2fa { Role2faColumn } :: import"));
    assert!(!users.contains("schema_enum_role2fa"));
}

#[test]
fn rejects_reserved_generated_names() {
    let mut id = scalar("id");
    id.is_id = true;
    let all_table = document(vec![model("AllTable", vec![id.clone()])], Vec::new());
    let result = build(&all_table);
    let error = emit_lt(&result.schema).expect_err("all_table must fail");
    assert!(
        error
            .to_string()
            .contains("table name \"all_table\" collides")
    );

    let allowed = document(vec![model("AllTableMeta", vec![id.clone()])], Vec::new());
    let result = build(&allowed);
    emit_lt(&result.schema).expect("all_table_meta is harmless");

    let alias = document(vec![model("Alias", vec![id])], Vec::new());
    let result = build(&alias);
    let error = emit_lt(&result.schema).expect_err("alias must fail");
    assert!(
        error
            .to_string()
            .contains("table accessor \"alias\" collides")
    );
}

#[test]
fn prefers_an_explicit_unique_constraint_name() {
    let mut id = scalar("id");
    id.is_id = true;
    let mut a = scalar("a");
    a.ty = "String".to_string();
    let mut b = scalar("b");
    b.ty = "String".to_string();
    let mut user = model("User", vec![id, a, b]);
    user.unique_fields = Some(vec![vec!["a".to_string(), "b".to_string()]]);
    user.unique_indexes = Some(vec![sql_builder_schema::dmmf::DmmfIndexFields {
        name: Some("custom_users_pair_key".to_string()),
        fields: vec!["a".to_string(), "b".to_string()],
    }]);
    let source = document(vec![user], Vec::new());
    let result = build(&source);
    let users = result
        .schema
        .tables
        .iter()
        .find(|table| table.name == "user")
        .expect("user");
    assert!(users.indexes.iter().any(|index| {
        index.name == "custom_users_pair_key" && index.columns == ["a", "b"] && index.unique
    }));
    assert!(
        !users
            .indexes
            .iter()
            .any(|index| index.name == "user_a_b_key")
    );
}

#[test]
fn rejects_duplicate_generated_file_names() {
    let mut id = scalar("id");
    id.is_id = true;
    let source = document(
        vec![model("User", vec![id, enum_field("role", "Role")])],
        vec![
            DmmfEnum {
                name: "role".to_string(),
                db_name: None,
                values: vec![DmmfEnumValue {
                    name: "USER".to_string(),
                    db_name: None,
                }],
            },
            DmmfEnum {
                name: "role_nullable".to_string(),
                db_name: None,
                values: vec![DmmfEnumValue {
                    name: "USER".to_string(),
                    db_name: None,
                }],
            },
        ],
    );
    let mut source = source;
    source.datamodel.models[0].fields[1].is_required = false;
    let result = build(&source);
    let error = emit_lt(&result.schema).expect_err("duplicate file names");
    assert!(
        error
            .to_string()
            .contains("schema_enum_role_nullable.lt\" is emitted twice")
    );
}

fn lt_bin() -> Option<PathBuf> {
    if let Ok(value) = std::env::var("LT_BIN") {
        let path = PathBuf::from(value);
        if path.is_file() {
            return Some(path);
        }
    }
    if let Some(path) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path) {
            let candidate = dir.join("lt");
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    let root = repo_root();
    [
        root.join(".lt/bin/lt"),
        root.join("../gntrees-lingua-tungga/target/release/lt"),
    ]
    .into_iter()
    .find(|candidate| candidate.is_file())
}

#[test]
fn generated_lt_compiles() {
    let Some(lt) = lt_bin() else {
        eprintln!("lt not found; skipping the compile check");
        return;
    };
    let files = files_by_name(&fixture());
    let temp = tempfile::tempdir().expect("temp");
    let generated = temp.path().join("generated");
    fs::create_dir_all(&generated).expect("generated dir");
    for (name, content) in &files {
        fs::write(generated.join(name), content).expect("write generated");
    }
    let root = repo_root();
    for name in [
        "core.lt",
        "sql_core.lt",
        "sql_tag.lt",
        "expr.lt",
        "schema.lt",
        "dialect.lt",
        "relations.lt",
    ] {
        fs::copy(root.join("drizzle/src").join(name), temp.path().join(name)).expect("copy source");
    }
    let use_file = r#"use :: package {
  schema_enum_role { Role } :: import
  schema_relations { USERS_ORGANIZATIONS } :: import
  schema_table_users { USERS } :: import
  expr { Expr } :: import
  list { List } :: import "std"

  export by_id :: () -> Expr {
    USERS.id.eq(1)
  }

  export relation_name :: () -> Utf8 {
    USERS_ORGANIZATIONS.from_table
  }

  export admins :: () -> Expr {
    USERS.role.eq(Role.Admin)
  }

  export names :: () -> Expr {
    USERS.display_name.like("%a%")
  }

  export recent :: () -> Expr {
    USERS.created_at.gt("2020-01-01")
  }

  export balance :: () -> Expr {
    USERS.balance.gte("0")
  }

  export external :: () -> Expr {
    USERS.external_id.eq("00000000-0000-0000-0000-000000000000")
  }

  export columns :: () -> List<Expr> {
    [USERS.id.as_expr, USERS.role.as_expr]
  }
}
"#;
    fs::write(temp.path().join("use.lt"), use_file).expect("write use.lt");
    let output = Command::new(lt)
        .arg("check")
        .arg("use.lt")
        .current_dir(temp.path())
        .output()
        .expect("run lt check");
    assert!(
        output.status.success(),
        "lt check failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(String::from_utf8_lossy(&output.stderr).is_empty());
}

#[test]
fn schema_json_shape_is_stable() {
    let result = build(&fixture());
    let value: Value = serde_json::to_value(&result.schema).expect("json");
    assert_eq!(value["version"], json!(3));
    assert_eq!(value["generator"], json!("prisma-lt"));
    assert_eq!(value["dialect"], json!("postgres"));
    let table = &value["tables"][0];
    assert!(table.get("model").is_some());
    assert!(table.get("primaryKey").is_some());
    let column = &table["columns"][0];
    assert!(column.get("nativeType").is_some());
    assert!(column.get("dbName").is_some());
}
