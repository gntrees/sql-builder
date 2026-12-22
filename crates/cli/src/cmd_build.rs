//! Emit the drizzle port packages from the LT source.

use anyhow::{Context, Result};
use std::fs;
use std::path::Path;
use std::process::Command;

use crate::lt;

pub fn run() -> Result<()> {
    let root = lt::repo_root();
    let lt_bin = lt::resolve()?;
    crate::pin::check(&lt_bin)?;

    let out = root.join("generated/drizzle");
    let tmp = root.join(".lt/out-drizzle");
    fs::create_dir_all(&out)?;
    if tmp.exists() {
        fs::remove_dir_all(&tmp).context("clear .lt/out-drizzle")?;
    }

    for target in ["ts", "py", "go"] {
        let mut command = Command::new(&lt_bin);
        command
            .arg("build")
            .arg("-t")
            .arg(target)
            .arg(root.join("drizzle/src/index.lt"))
            .arg("--out")
            .arg(&tmp)
            .current_dir(&root);
        lt::run(&mut command)?;
    }

    for (from, to) in [("ts", "typescript"), ("py", "python"), ("go", "go")] {
        let source = tmp.join(from);
        let destination = out.join(to);
        if destination.exists() {
            fs::remove_dir_all(&destination)
                .with_context(|| format!("clear {}", destination.display()))?;
        }
        copy_dir(&source, &destination)?;
    }
    fs::remove_dir_all(&tmp).ok();

    if let Some(gofmt) = lt::which("gofmt") {
        let mut command = Command::new(gofmt);
        command.arg("-w").arg(out.join("go"));
        lt::run(&mut command)?;
    } else {
        eprintln!("warning: gofmt not found; generated Go may fail the gofmt gate");
    }

    println!("wrote {}/{{typescript,python,go}}", out.display());
    Ok(())
}

fn copy_dir(from: &Path, to: &Path) -> Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}
