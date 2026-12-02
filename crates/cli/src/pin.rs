//! Behavioural `lt` compiler pin.
//!
//! `lt` has no version command, so the pin hashes the package emitted from a
//! small probe that exercises the compiler features the port relies on.

use anyhow::{Context, Result, bail};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::lt;

pub fn run(write: bool) -> Result<()> {
    let lt_bin = lt::resolve()?;
    if write {
        write_pin(&lt_bin)
    } else {
        check(&lt_bin)
    }
}

/// Verify the resolved compiler against the committed fingerprint.
pub fn check(lt_bin: &Path) -> Result<()> {
    let digest = digest(lt_bin)?;
    let pin_file = pin_file();
    let expected = fs::read_to_string(&pin_file)
        .with_context(|| {
            format!(
                "missing {}; run `sql-builder pin --write`",
                pin_file.display()
            )
        })?
        .trim()
        .to_string();
    if digest != expected {
        bail!(
            "pin: {} does not match the pinned compiler\n  expected {expected} (drizzle/pin/probe.sha256)\n  actual   {digest}\n  bump the pin deliberately: sql-builder pin --write",
            lt_bin.display()
        );
    }
    println!("pin: {} matches {}", lt_bin.display(), &digest[..12]);
    Ok(())
}

fn write_pin(lt_bin: &Path) -> Result<()> {
    let digest = digest(lt_bin)?;
    let pin_file = pin_file();
    fs::write(&pin_file, format!("{digest}\n"))
        .with_context(|| format!("write {}", pin_file.display()))?;
    println!("pin: recorded {digest} for {}", lt_bin.display());
    Ok(())
}

fn pin_file() -> PathBuf {
    lt::repo_root().join("drizzle/pin/probe.sha256")
}

fn digest(lt_bin: &Path) -> Result<String> {
    let root = lt::repo_root();
    let probe = root.join("drizzle/pin/probe.lt");
    let out = tempfile::tempdir().context("create temp dir for the compiler probe")?;
    let mut command = Command::new(lt_bin);
    command
        .arg("build")
        .arg("-t")
        .arg("ts")
        .arg(&probe)
        .arg("--out")
        .arg(out.path())
        .current_dir(&root);
    let output = command
        .output()
        .with_context(|| format!("failed to run {command:?}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        bail!(
            "pin: `{} build` failed on the probe\n{stdout}{stderr}",
            lt_bin.display()
        );
    }

    let mut files = Vec::new();
    collect(out.path(), out.path(), &mut files)?;
    files.sort();
    let mut hash = Sha256::new();
    for rel in files {
        hash.update(rel.as_bytes());
        hash.update([0u8]);
        let mut file = File::open(out.path().join(&rel))?;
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
