//! `sql-builder schema ...`: DMMF import and LT schema codegen.

use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use clap::{Args, Subcommand};
use sql_builder_schema::codegen::Command as CodegenCommand;
use sql_builder_schema::{
    BuildSchemaOptions, CodegenOptions, DmmfDocument, build_schema_ir, run_codegen,
};

use crate::lt;

#[derive(Subcommand)]
pub enum SchemaCommand {
    /// Emit the LT schema packages from the committed IR.
    Generate(SchemaArgs),
    /// Check that the emitted LT schema packages are current.
    Check(SchemaArgs),
    /// Convert a Prisma DMMF document into `schema.json` + `unsupported.json`.
    FromDmmf(DmmfArgs),
}

#[derive(Args)]
pub struct SchemaArgs {
    /// Schema IR file (default `schema/schema.json`).
    #[arg(long)]
    schema: Option<PathBuf>,
    /// Unsupported report (default `schema/unsupported.json`).
    #[arg(long)]
    unsupported: Option<PathBuf>,
    /// Output directory (default `drizzle/src/generated`).
    #[arg(long)]
    out: Option<PathBuf>,
    /// Emit `UnsupportedColumn` instead of failing.
    #[arg(long)]
    allow_unsupported: bool,
}

#[derive(Args)]
pub struct DmmfArgs {
    /// Prisma DMMF document as JSON.
    #[arg(long)]
    dmmf: PathBuf,
    /// Output directory (default `schema`).
    #[arg(long)]
    out: Option<PathBuf>,
    #[arg(long)]
    prisma_version: String,
    /// SQL table names to skip, comma separated.
    #[arg(long, value_delimiter = ',')]
    ignore_tables: Vec<String>,
}

fn resolve(root: &Path, path: Option<PathBuf>, default: &str) -> PathBuf {
    match path {
        Some(path) if path.is_absolute() => path,
        Some(path) => root.join(path),
        None => root.join(default),
    }
}

pub fn run(command: SchemaCommand) -> Result<()> {
    let root = lt::repo_root();
    match command {
        SchemaCommand::Generate(args) => codegen(&root, CodegenCommand::Generate, args),
        SchemaCommand::Check(args) => codegen(&root, CodegenCommand::Check, args),
        SchemaCommand::FromDmmf(args) => from_dmmf(&root, args),
    }
}

fn codegen(root: &Path, command: CodegenCommand, args: SchemaArgs) -> Result<()> {
    run_codegen(&CodegenOptions {
        command,
        schema_path: resolve(root, args.schema, "schema/schema.json"),
        unsupported_path: resolve(root, args.unsupported, "schema/unsupported.json"),
        out_dir: resolve(root, args.out, "drizzle/src/generated"),
        allow_unsupported: args.allow_unsupported,
    })
}

fn from_dmmf(root: &Path, args: DmmfArgs) -> Result<()> {
    let text =
        fs::read_to_string(&args.dmmf).with_context(|| format!("read {}", args.dmmf.display()))?;
    let document: DmmfDocument =
        serde_json::from_str(&text).with_context(|| format!("parse {}", args.dmmf.display()))?;
    let result = build_schema_ir(
        &document,
        &BuildSchemaOptions {
            prisma_version: args.prisma_version,
            ignore_tables: args.ignore_tables,
        },
    )?;

    let out = resolve(root, args.out, "schema");
    fs::create_dir_all(&out).with_context(|| format!("create {}", out.display()))?;
    fs::write(
        out.join("schema.json"),
        format!("{}\n", serde_json::to_string_pretty(&result.schema)?),
    )
    .with_context(|| format!("write {}", out.join("schema.json").display()))?;
    fs::write(
        out.join("unsupported.json"),
        format!("{}\n", serde_json::to_string_pretty(&result.unsupported)?),
    )
    .with_context(|| format!("write {}", out.join("unsupported.json").display()))?;
    eprintln!(
        "prisma-lt: wrote {} table(s), {} enum(s), {} unsupported entr(ies)",
        result.schema.tables.len(),
        result.schema.enums.len(),
        result.unsupported.entries.len()
    );
    Ok(())
}
