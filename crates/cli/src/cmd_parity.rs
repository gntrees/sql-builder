//! Frozen-oracle parity gates.

use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

use anyhow::{Context, Result, bail};
use sha2::{Digest, Sha256};

use crate::lt;

#[derive(clap::Subcommand)]
pub enum ParityCommand {
    /// Check the frozen drizzle differential fixture against the generated package.
    Differential,
    /// Replay the frozen DB statements against Postgres and MySQL.
    Db,
}

pub fn run(command: ParityCommand) -> Result<()> {
    match command {
        ParityCommand::Differential => differential(),
        ParityCommand::Db => db(),
    }
}

fn differential() -> Result<()> {
    let root = lt::repo_root();
    let fixture_path = root.join("drizzle/parity/differential.fixtures.json");
    let fixture: serde_json::Value = serde_json::from_str(
        &fs::read_to_string(&fixture_path)
            .with_context(|| format!("read {}", fixture_path.display()))?,
    )?;
    let expected_hash = fixture["hash"].as_str().context("fixture hash")?;
    let actual_hash = hash_dir(&root.join("generated/drizzle/typescript"))?;
    if actual_hash != expected_hash {
        bail!(
            "differential fixture is stale for the generated package\n  expected {expected_hash}\n  actual   {actual_hash}\n  re-record: bash tools/oracle/record-differential.sh"
        );
    }

    let cases = fixture["cases"].as_array().context("fixture cases")?;
    for case in cases {
        if case["expected"] != case["actual"] {
            bail!("differential fixture case is not green: {}", case["name"]);
        }
    }
    println!(
        "differential: {} frozen case(s) match (package {})",
        cases.len(),
        &expected_hash[..12]
    );
    Ok(())
}

fn hash_dir(dir: &Path) -> Result<String> {
    let mut files = Vec::new();
    collect(dir, dir, &mut files)?;
    files.sort();
    let mut hash = Sha256::new();
    for rel in files {
        hash.update(rel.as_bytes());
        hash.update([0u8]);
        let mut file = File::open(dir.join(&rel))?;
        let mut contents = Vec::new();
        file.read_to_end(&mut contents)?;
        hash.update(&contents);
        hash.update([0u8]);
    }
    Ok(format!("{:x}", hash.finalize()))
}

fn collect(base: &Path, dir: &Path, out: &mut Vec<String>) -> Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if path.is_dir() {
            collect(base, &path, out)?;
        } else {
            out.push(
                path.strip_prefix(base)?
                    .to_string_lossy()
                    .replace('\\', "/"),
            );
        }
    }
    Ok(())
}

fn db() -> Result<()> {
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .context("build tokio runtime")?;
    runtime.block_on(db_inner())
}

async fn db_inner() -> Result<()> {
    let root = lt::repo_root();
    let fixture_path = root.join("drizzle/parity/db.fixtures.json");
    let fixture: serde_json::Value = serde_json::from_str(
        &fs::read_to_string(&fixture_path)
            .with_context(|| format!("read {}", fixture_path.display()))?,
    )?;
    let expected_hash = fixture["hash"].as_str().context("fixture hash")?;
    let actual_hash = hash_dir(&root.join("generated/drizzle/typescript"))?;
    if actual_hash != expected_hash {
        bail!(
            "db fixture is stale for the generated package\n  expected {expected_hash}\n  actual   {actual_hash}\n  re-record: bash tools/oracle/record-db.sh"
        );
    }

    let statements = fixture["statements"]
        .as_array()
        .context("fixture statements")?;
    let pg_url = std::env::var("LT_DRIZZLE_PG_URL")
        .unwrap_or_else(|_| "postgres://gntrees:gntrees@127.0.0.1:5433/gntrees_test".to_string());
    let my_url = std::env::var("LT_DRIZZLE_MYSQL_URL")
        .unwrap_or_else(|_| "mysql://gntrees:gntrees@127.0.0.1:3307/gntrees_test".to_string());
    let pg = sqlx::postgres::PgPoolOptions::new()
        .max_connections(1)
        .connect(&pg_url)
        .await
        .with_context(|| format!("connect {pg_url}"))?;
    let my = sqlx::mysql::MySqlPoolOptions::new()
        .max_connections(1)
        .connect(&my_url)
        .await
        .with_context(|| format!("connect {my_url}"))?;

    for (index, statement) in statements.iter().enumerate() {
        let adapter = statement["adapter"].as_str().unwrap_or_default();
        let sql = statement["sql"].as_str().context("statement sql")?;
        let params = statement["params"].as_array().cloned().unwrap_or_default();
        let sql = interpolate(sql, &params, adapter)
            .with_context(|| format!("statement {index}: interpolate"))?;
        match adapter {
            "postgres" => {
                sqlx::raw_sql(&sql)
                    .execute(&pg)
                    .await
                    .with_context(|| format!("statement {index} (postgres): {sql}"))?;
            }
            "mysql" => {
                sqlx::raw_sql(&sql)
                    .execute(&my)
                    .await
                    .with_context(|| format!("statement {index} (mysql): {sql}"))?;
            }
            other => bail!("statement {index}: unknown adapter {other}"),
        }
    }

    println!(
        "db: {} frozen statement(s) executed (package {})",
        statements.len(),
        &expected_hash[..12]
    );
    Ok(())
}

fn interpolate(sql: &str, params: &[serde_json::Value], adapter: &str) -> Result<String> {
    let chars: Vec<char> = sql.chars().collect();
    let mut out = String::new();
    let mut index = 0;
    let mut next_param = 0usize;
    let mut quote: Option<char> = None;
    while index < chars.len() {
        let ch = chars[index];
        if let Some(active) = quote {
            out.push(ch);
            if ch == active {
                quote = None;
            }
            index += 1;
            continue;
        }
        if ch == '\'' || ch == '"' || (adapter == "mysql" && ch == '`') {
            quote = Some(ch);
            out.push(ch);
            index += 1;
            continue;
        }
        if adapter == "postgres" && ch == '$' {
            let mut end = index + 1;
            while end < chars.len() && chars[end].is_ascii_digit() {
                end += 1;
            }
            if end > index + 1 {
                let number: usize = chars[index + 1..end].iter().collect::<String>().parse()?;
                let value = params
                    .get(number - 1)
                    .with_context(|| format!("missing parameter ${number}"))?;
                out.push_str(&literal(value, adapter));
                index = end;
                continue;
            }
        }
        if adapter == "mysql" && ch == '?' {
            let value = params
                .get(next_param)
                .with_context(|| format!("missing parameter {}", next_param + 1))?;
            out.push_str(&literal(value, adapter));
            next_param += 1;
            index += 1;
            continue;
        }
        out.push(ch);
        index += 1;
    }
    Ok(out)
}

fn literal(value: &serde_json::Value, adapter: &str) -> String {
    match value {
        serde_json::Value::Null => "null".to_string(),
        serde_json::Value::Bool(flag) => flag.to_string(),
        serde_json::Value::Number(number) => number.to_string(),
        serde_json::Value::String(text) => {
            let mut text = text.replace('\'', "''");
            if adapter == "mysql" {
                text = text.replace('\\', "\\\\");
            }
            format!("'{text}'")
        }
        other => format!("'{other}'"),
    }
}
