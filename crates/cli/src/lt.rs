//! Locating and running the pinned `lt` compiler.

use anyhow::{Context, Result, bail};
use std::env;
use std::path::{Path, PathBuf};
use std::process::Command;

/// Repository root, derived from the crate location so the binary works from
/// any working directory.
pub fn repo_root() -> PathBuf {
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
    manifest
        .join("../..")
        .canonicalize()
        .unwrap_or_else(|_| manifest.join("../.."))
}

/// Resolve `lt`: `LT_BIN`, then `PATH`, then the repo-local copy, then a
/// sibling checkout.
pub fn resolve() -> Result<PathBuf> {
    if let Ok(value) = env::var("LT_BIN")
        && !value.is_empty()
    {
        let path = PathBuf::from(&value);
        if path.is_file() {
            return Ok(path);
        }
        bail!("LT_BIN does not point to a file: {value}");
    }
    if let Some(path) = which("lt") {
        return Ok(path);
    }
    let root = repo_root();
    for candidate in [
        root.join(".lt/bin/lt"),
        root.join("../gntrees-lingua-tungga/target/release/lt"),
    ] {
        if candidate.is_file() {
            return Ok(candidate);
        }
    }
    bail!("lt not found: put it on PATH, set LT_BIN, or build ../gntrees-lingua-tungga")
}

pub fn which(name: &str) -> Option<PathBuf> {
    let path = env::var_os("PATH")?;
    env::split_paths(&path)
        .map(|dir| dir.join(name))
        .find(|candidate| candidate.is_file())
}

/// Run a command and turn a non-zero status into an error.
pub fn run(command: &mut Command) -> Result<()> {
    let status = command
        .status()
        .with_context(|| format!("failed to run {command:?}"))?;
    if !status.success() {
        bail!("command failed with {status}: {command:?}");
    }
    Ok(())
}
