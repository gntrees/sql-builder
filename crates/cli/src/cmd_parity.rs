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
}

pub fn run(command: ParityCommand) -> Result<()> {
    match command {
        ParityCommand::Differential => differential(),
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
