//! Generate Lingua Tungga schema packages from the schema IR.

use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};

use crate::emit::emit_lt;
use crate::types::{SCHEMA_IR_VERSION, SchemaIR, UnsupportedIR};

pub struct Options {
    pub command: Command,
    pub schema_path: PathBuf,
    pub unsupported_path: PathBuf,
    pub out_dir: PathBuf,
    pub allow_unsupported: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Command {
    Generate,
    Check,
}

fn read_json<T: serde::de::DeserializeOwned>(path: &Path) -> Result<T> {
    let text = fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
    serde_json::from_str(&text).with_context(|| format!("parse {}", path.display()))
}

fn generated_files(dir: &Path) -> Result<Vec<String>> {
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut names: Vec<String> = fs::read_dir(dir)
        .with_context(|| format!("read {}", dir.display()))?
        .filter_map(|entry| entry.ok())
        .filter_map(|entry| entry.file_name().to_str().map(str::to_string))
        .filter(|name| is_schema_lt(name))
        .collect();
    names.sort();
    Ok(names)
}

fn is_schema_lt(name: &str) -> bool {
    let Some(rest) = name.strip_prefix("schema_") else {
        return false;
    };
    let Some(stem) = rest.strip_suffix(".lt") else {
        return false;
    };
    stem.chars()
        .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '_')
}

fn unsupported_columns(schema: &SchemaIR) -> Vec<String> {
    let mut found = Vec::new();
    for table in &schema.tables {
        for column in &table.columns {
            if column.ty == crate::types::SemanticType::Unsupported {
                found.push(format!(
                    "{}.{} ({})",
                    table.name, column.name, column.native_type
                ));
            }
        }
    }
    found
}

fn column_type_key(table: &str, column: &str, ty: &str) -> String {
    format!("{table}\u{0}{column}\u{0}{ty}")
}

fn expected_column_type_keys(schema: &SchemaIR) -> Vec<String> {
    let mut keys = Vec::new();
    for table in &schema.tables {
        for column in &table.columns {
            if column.ty == crate::types::SemanticType::Unsupported {
                keys.push(column_type_key(
                    &table.name,
                    &column.name,
                    &column.native_type,
                ));
            }
        }
    }
    keys
}

pub fn run(options: &Options) -> Result<()> {
    let schema: SchemaIR = read_json(&options.schema_path)?;
    if schema.version != SCHEMA_IR_VERSION {
        bail!(
            "schema IR version {} is not supported by this codegen (expected {})",
            schema.version,
            SCHEMA_IR_VERSION
        );
    }

    let unsupported: UnsupportedIR = if options.unsupported_path.exists() {
        read_json(&options.unsupported_path)?
    } else {
        UnsupportedIR {
            version: SCHEMA_IR_VERSION,
            entries: Vec::new(),
        }
    };

    let unsupported_list = unsupported_columns(&schema);
    if !unsupported_list.is_empty() && !options.allow_unsupported {
        eprintln!(
            "refusing to emit {} unsupported column(s); pass --allow-unsupported to emit UnsupportedColumn",
            unsupported_list.len()
        );
        for item in &unsupported_list {
            eprintln!("  - {item}");
        }
        std::process::exit(1);
    }

    let files = emit_lt(&schema)?;
    let names: std::collections::HashSet<&str> =
        files.iter().map(|file| file.name.as_str()).collect();

    if options.command == Command::Check {
        let mut problems: Vec<String> = Vec::new();

        for file in &files {
            let path = options.out_dir.join(&file.name);
            if !path.exists() {
                problems.push(format!("missing: {}", file.name));
                continue;
            }
            let current =
                fs::read_to_string(&path).with_context(|| format!("read {}", path.display()))?;
            if current != file.content {
                problems.push(format!("stale: {}", file.name));
            }
        }

        for name in generated_files(&options.out_dir)? {
            if !names.contains(name.as_str()) {
                problems.push(format!("unexpected: {name}"));
            }
        }

        if unsupported.version != SCHEMA_IR_VERSION {
            problems.push(format!(
                "unsupported.json version {} does not match {}",
                unsupported.version, SCHEMA_IR_VERSION
            ));
        }
        let expected = expected_column_type_keys(&schema);
        let actual: std::collections::HashSet<String> = unsupported
            .entries
            .iter()
            .filter(|entry| entry.kind == crate::types::UnsupportedKind::ColumnType)
            .map(|entry| {
                column_type_key(
                    entry.table.as_deref().unwrap_or(""),
                    entry.column.as_deref().unwrap_or(""),
                    entry.ty.as_deref().unwrap_or(""),
                )
            })
            .collect();
        let expected_set: std::collections::HashSet<&String> = expected.iter().collect();
        for key in &expected {
            if !actual.contains(key) {
                problems.push(format!(
                    "unsupported.json is missing a column-type entry for {}",
                    key.split('\u{0}').collect::<Vec<_>>().join(".")
                ));
            }
        }
        for key in &actual {
            if !expected_set.contains(key) {
                problems.push(format!(
                    "unsupported.json has a stale column-type entry for {}",
                    key.split('\u{0}').collect::<Vec<_>>().join(".")
                ));
            }
        }

        if !problems.is_empty() {
            eprintln!("schema codegen is not up to date:");
            for problem in problems {
                eprintln!("  - {problem}");
            }
            std::process::exit(1);
        }

        println!(
            "schema codegen is up to date ({} file(s), {} unsupported entr(ies))",
            files.len(),
            unsupported.entries.len()
        );
        return Ok(());
    }

    fs::create_dir_all(&options.out_dir)
        .with_context(|| format!("create {}", options.out_dir.display()))?;
    for name in generated_files(&options.out_dir)? {
        if !names.contains(name.as_str()) {
            fs::remove_file(options.out_dir.join(&name))
                .with_context(|| format!("remove {}", name))?;
        }
    }
    for file in &files {
        fs::write(options.out_dir.join(&file.name), &file.content)
            .with_context(|| format!("write {}", file.name))?;
    }

    println!(
        "generated {} file(s) to {} ({} unsupported entr(ies))",
        files.len(),
        options.out_dir.display(),
        unsupported.entries.len()
    );
    Ok(())
}
