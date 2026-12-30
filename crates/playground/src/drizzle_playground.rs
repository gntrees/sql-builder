//! Playground for the drizzle port: stage the LT sources + cases, run them on
//! TypeScript/Python/Go, compare with drizzle, and render one static page.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, bail};
use serde_json::Value;

const DIALECTS: [&str; 3] = ["postgres", "mysql", "sqlite"];
const TARGETS: [&str; 3] = ["ts", "py", "go"];

const STYLE: &str = r##"
:root {
  color-scheme: light dark;
  --fg:#11161c; --muted:#5b6672; --bg:#f7f8fa; --panel:#ffffff; --panel-2:#f2f4f7;
  --line:#dce1e7; --ok:#177a3b; --bad:#c62828; --accent:#0b62d6;
  --tok-com:#6a737d; --tok-str:#0a7d4f; --tok-num:#a35a00; --tok-kw:#8b2fc9;
  --tok-typ:#0b62d6; --tok-fn:#a23b00; --tok-dim:#7b8794;
}
@media (prefers-color-scheme: dark) {
  :root {
    --fg:#e7edf4; --muted:#9aa8b6; --bg:#0b0f14; --panel:#131a22; --panel-2:#0f151c;
    --line:#26303a; --ok:#4ad07a; --bad:#ff6b6b; --accent:#69a9ff;
    --tok-com:#7d8895; --tok-str:#7cd6a3; --tok-num:#e0a35c; --tok-kw:#c58ef5;
    --tok-typ:#7fb6ff; --tok-fn:#ffb07a; --tok-dim:#7d8895;
  }
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin:0; background:var(--bg); color:var(--fg);
  font:15px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
}
.wrap { max-width: 1240px; margin: 0 auto; padding: 2.2rem clamp(1rem,3.5vw,2.5rem) 4rem; }
.hero { margin-bottom: 1.4rem; }
h1 { margin:0 0 .35rem; font-size: clamp(1.5rem, 2.4vw, 2rem); letter-spacing:-.01em; }
.lede { margin:0; color:var(--muted); max-width: 78ch; }
.stats { display:flex; flex-wrap:wrap; gap:.45rem; margin:1rem 0 0; }
.stat { border:1px solid var(--line); background:var(--panel); border-radius:999px;
        padding:.2rem .65rem; font-size:.8rem; color:var(--muted); }
.stat strong { color:var(--fg); }
.toolbar {
  position: sticky; top: 0; z-index: 10;
  display:flex; flex-wrap:wrap; gap:.6rem; align-items:center;
  margin: 1.2rem 0 1.6rem; padding:.75rem 0;
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--line);
}
input, select {
  padding:.5rem .75rem; border:1px solid var(--line); border-radius:9px;
  background:var(--panel); color:var(--fg); font:inherit; font-size:.9rem;
}
input[type=search] { flex:1 1 20rem; min-width:14rem; }
input:focus, select:focus, .tab:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
.check { display:flex; gap:.4rem; align-items:center; color:var(--muted); font-size:.9rem; }
.case {
  scroll-margin-top: 6rem;
  background:var(--panel); border:1px solid var(--line); border-radius:14px;
  padding:1.1rem 1.2rem 1.2rem; margin:0 0 1.35rem;
  box-shadow: 0 1px 2px rgb(0 0 0 / .04);
}
.case.fail { border-color: var(--bad); }
.case header { display:flex; justify-content:space-between; gap:1rem; align-items:flex-start; }
.headline { display:flex; gap:.8rem; align-items:flex-start; min-width:0; }
.index { font:600 .75rem/1 ui-monospace, monospace; color:var(--muted);
         border:1px solid var(--line); border-radius:7px; padding:.3rem .45rem; margin-top:.15rem; }
.case h2 { margin:0 0 .15rem; font-size:1.05rem; letter-spacing:-.01em; }
.meta { margin:.05rem 0 .1rem; color:var(--muted); font-size:.8rem; }
.meta code { background:var(--panel-2); border:1px solid var(--line); border-radius:5px; padding:0 .3rem; }
.dot { margin: 0 .4rem; }
.why { margin:.15rem 0 0; color:var(--muted); font-size:.9rem; max-width: 90ch; }
.badge { flex:none; padding:.2rem .6rem; border-radius:999px; font-size:.75rem; font-weight:700;
         text-transform:uppercase; letter-spacing:.04em; }
.badge.pass { background:color-mix(in srgb, var(--ok) 16%, transparent); color:var(--ok); }
.badge.fail { background:color-mix(in srgb, var(--bad) 16%, transparent); color:var(--bad); }
.grid { display:grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap:1rem; margin:1rem 0 .9rem; }
.col { min-width:0; }
.block { min-width:0; margin-bottom:.7rem; }
.block-head {
  font-size:.72rem; text-transform:uppercase; letter-spacing:.06em; color:var(--muted);
  margin-bottom:.35rem; display:flex; gap:.5rem; align-items:center;
}
.block-head.ok { color: var(--ok); }
.block-head.bad { color: var(--bad); }
pre.code {
  margin:0; padding:.8rem .9rem; background:var(--panel-2);
  border:1px solid var(--line); border-radius:10px; overflow:auto;
  max-height: 26rem; font:12.8px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre; tab-size: 2;
}
pre.stdout { white-space: pre-wrap; word-break: break-word; }
.tabs { display:flex; gap:.4rem; margin-bottom:.55rem; }
.tab {
  border:1px solid var(--line); background:var(--panel); color:var(--fg);
  border-radius:8px; padding:.32rem .7rem; cursor:pointer;
  font:inherit; font-size:.82rem;
}
.tab.active { border-color:var(--accent); color:var(--accent); background:color-mix(in srgb, var(--accent) 9%, transparent); }
.panel { display:none; }
.panel.active { display:block; }
.parity-wrap { margin-top:.8rem; }
table.parity { width:100%; border-collapse:collapse; table-layout:fixed; font-size:.82rem; }
.parity th, .parity td { border:1px solid var(--line); padding:.45rem .55rem; vertical-align:top; text-align:left; }
.parity thead th { background:var(--panel-2); font-weight:600; color:var(--muted); font-size:.75rem;
                   text-transform:uppercase; letter-spacing:.05em; }
.parity th:first-child { width:6.5rem; }
.parity th:last-child, .parity td:last-child { width:4.6rem; text-align:center; }
.parity pre { margin:0; font:12px/1.5 ui-monospace, monospace; white-space:pre-wrap; word-break:break-word; }
.parity tr.ok .mark { color:var(--ok); font-weight:700; }
.parity tr.bad .mark { color:var(--bad); font-weight:700; }
.dialect { font-weight:600; }
.parity td em { color: var(--muted); }
.tok-com { color: var(--tok-com); font-style: italic; }
.tok-str { color: var(--tok-str); }
.tok-num { color: var(--tok-num); }
.tok-kw  { color: var(--tok-kw); font-weight:600; }
.tok-typ { color: var(--tok-typ); }
.tok-fn  { color: var(--tok-fn); }
.tok-dim { color: var(--tok-dim); }
footer { margin-top:2.2rem; padding-top:1rem; border-top:1px solid var(--line);
         color:var(--muted); font-size:.82rem; }
.hidden { display:none !important; }
@media (max-width: 900px) {
  .grid { grid-template-columns: minmax(0,1fr); }
  .parity { table-layout:auto; }
  .parity th:first-child { width:auto; }
}
"##;

const SCRIPT: &str = r##"
const search = document.getElementById("search");
const group = document.getElementById("group");
const onlyFail = document.getElementById("only-fail");
const cards = [...document.querySelectorAll(".case")];
function apply() {
  const needle = search.value.trim().toLowerCase();
  for (const card of cards) {
    const matchesText = needle === "" || card.dataset.search.includes(needle);
    const matchesGroup = group.value === "" || card.dataset.group === group.value;
    const matchesFail = !onlyFail.checked || card.dataset.status !== "pass";
    card.classList.toggle("hidden", !(matchesText && matchesGroup && matchesFail));
  }
}
search.addEventListener("input", apply);
group.addEventListener("change", apply);
onlyFail.addEventListener("change", apply);
for (const card of cards) {
  const tabs = [...card.querySelectorAll(".tab")];
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const other of tabs) {
        other.classList.toggle("active", other === tab);
        other.setAttribute("aria-selected", other === tab ? "true" : "false");
      }
      for (const panel of card.querySelectorAll(".panel")) {
        panel.classList.toggle("active", panel.dataset.panel === tab.dataset.tab);
      }
    });
  }
}
"##;

struct Meta {
    title: String,
    feature: String,
    why: String,
    dialects: Vec<String>,
}

struct CaseFile {
    id: String,
    group: String,
    meta: Meta,
    module: String,
    source: String,
}

struct TargetRun {
    status: &'static str,
    lines: Vec<String>,
    source: String,
    stderr: String,
}

struct CaseResult {
    id: String,
    group: String,
    meta: Meta,
    source: String,
    actual: BTreeMap<String, Option<String>>,
    expected: BTreeMap<String, Option<String>>,
    usage: Vec<(&'static str, TargetRun)>,
    status: &'static str,
}

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn esc(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn resolve_bin(name: &str, env: &str) -> Option<PathBuf> {
    if let Ok(value) = std::env::var(env) {
        let path = PathBuf::from(value);
        if path.is_file() {
            return Some(path);
        }
    }
    if let Some(path) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path) {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn resolve_lt(root: &Path) -> Option<PathBuf> {
    resolve_bin("lt", "LT_BIN").or_else(|| {
        [
            root.join(".lt/bin/lt"),
            root.join("../gntrees-lingua-tungga/target/release/lt"),
        ]
        .into_iter()
        .find(|candidate| candidate.is_file())
    })
}

fn parse_meta(path: &Path) -> Result<Meta> {
    let text = fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
    let mut values = BTreeMap::new();
    for raw in text.lines() {
        let row = raw.trim();
        if row.is_empty() || row.starts_with('#') {
            continue;
        }
        let Some((key, value)) = row.split_once('=') else {
            continue;
        };
        let mut value = value.trim().to_string();
        if value.starts_with('"') && value.ends_with('"') && value.len() >= 2 {
            value = value[1..value.len() - 1].to_string();
        }
        values.insert(key.trim().to_string(), value);
    }
    let required = |key: &str| -> Result<String> {
        values
            .get(key)
            .cloned()
            .filter(|value| !value.is_empty())
            .ok_or_else(|| anyhow::anyhow!("{}: missing {key}", path.display()))
    };
    let dialects = values
        .get("dialects")
        .map(|value| {
            value
                .split(',')
                .map(|item| item.trim().to_string())
                .collect()
        })
        .unwrap_or_else(|| {
            DIALECTS
                .iter()
                .map(|item| item.to_string())
                .collect::<Vec<_>>()
        });
    Ok(Meta {
        title: required("title")?,
        feature: required("feature")?,
        why: required("why")?,
        dialects,
    })
}

fn parse_features(path: &Path) -> Result<Vec<String>> {
    let text = fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
    let mut features = Vec::new();
    for raw in text.lines() {
        let row = raw.trim();
        if let Some(value) = row.strip_prefix("id") {
            let value = value.trim_start();
            if let Some(value) = value.strip_prefix('=') {
                let value = value.trim();
                if value.starts_with('"') && value.ends_with('"') && value.len() >= 2 {
                    features.push(value[1..value.len() - 1].to_string());
                }
            }
        }
    }
    Ok(features)
}

fn case_module(source: &str) -> Result<String> {
    for raw in source.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with("//") {
            continue;
        }
        let Some((head, rest)) = line.split_once(":: package") else {
            continue;
        };
        let name = head.trim();
        if rest.trim_start().starts_with('{')
            && !name.is_empty()
            && name.starts_with(|ch: char| ch.is_ascii_lowercase())
            && name
                .chars()
                .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '_')
        {
            return Ok(name.to_string());
        }
    }
    bail!("case has no package declaration");
}

fn walk(dir: &Path, out: &mut Vec<PathBuf>) -> Result<()> {
    for entry in fs::read_dir(dir).with_context(|| format!("read {}", dir.display()))? {
        let entry = entry?;
        let path = entry.path();
        if path.is_dir() {
            walk(&path, out)?;
        } else {
            out.push(path);
        }
    }
    Ok(())
}

fn sh(command: &[String], cwd: &Path) -> Result<(i32, String, String)> {
    let output = Command::new(&command[0])
        .args(&command[1..])
        .current_dir(cwd)
        .output()
        .with_context(|| format!("run {}", command.join(" ")))?;
    Ok((
        output.status.code().unwrap_or(1),
        String::from_utf8_lossy(&output.stdout).to_string(),
        String::from_utf8_lossy(&output.stderr).to_string(),
    ))
}

fn lines_of(text: &str) -> Vec<String> {
    text.lines()
        .filter(|line| !line.is_empty())
        .map(str::to_string)
        .collect()
}

pub fn run() -> Result<()> {
    let root = repo_root();
    let playground = root.join("drizzle/playground");
    let work = root.join(".lt/playground");
    let staged = work.join("src");
    let out_dir = work.join("out");

    let Some(lt_bin) = resolve_lt(&root) else {
        bail!("lt not found: put it on PATH, set LT_BIN, or build ../gntrees-lingua-tungga");
    };
    let Some(go_bin) = resolve_bin("go", "GO_BIN") else {
        bail!("go not found: install Go, or set GO_BIN to the go binary");
    };

    if std::env::var("DB_TESTS").as_deref() == Ok("1") {
        eprintln!(
            "playground: database rows are handled by the Rust parity harness (not this builder)"
        );
    }

    let features = parse_features(&playground.join("features.toml"))?;
    if features.is_empty() {
        bail!("features.toml has no features");
    }
    let feature_ids: BTreeSet<&str> = features.iter().map(String::as_str).collect();

    let mut paths = Vec::new();
    walk(&playground.join("cases"), &mut paths)?;
    let mut cases: Vec<CaseFile> = Vec::new();
    for path in paths {
        if path.extension().and_then(|ext| ext.to_str()) != Some("lt") {
            continue;
        }
        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or_default();
        if name.starts_with('_') {
            continue;
        }
        let id = name.trim_end_matches(".lt").to_string();
        let group = path
            .parent()
            .and_then(|dir| dir.strip_prefix(playground.join("cases")).ok())
            .map(|dir| dir.to_string_lossy().to_string())
            .filter(|group| !group.is_empty())
            .unwrap_or_else(|| "root".to_string());
        let meta = parse_meta(&path.with_file_name(format!("{id}.toml")))?;
        let source = fs::read_to_string(&path)?;
        let module = case_module(&source)?;
        cases.push(CaseFile {
            id,
            group,
            meta,
            module,
            source,
        });
    }
    cases.sort_by(|left, right| {
        left.group
            .cmp(&right.group)
            .then_with(|| left.id.cmp(&right.id))
    });
    if cases.is_empty() {
        bail!("no cases found");
    }
    let mut ids = BTreeSet::new();
    for item in &cases {
        if !ids.insert(item.id.clone()) {
            bail!("duplicate case id: {}", item.id);
        }
        if !feature_ids.contains(item.meta.feature.as_str()) {
            bail!("case {}: unknown feature {}", item.id, item.meta.feature);
        }
    }
    for feature in &features {
        if !cases.iter().any(|item| &item.meta.feature == feature) {
            bail!("feature without a case: {feature}");
        }
    }

    // ---- stage -----------------------------------------------------------
    let _ = fs::remove_dir_all(&work);
    fs::create_dir_all(&staged)?;
    let src_dir = root.join("drizzle/src");
    for entry in fs::read_dir(&src_dir)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.ends_with(".lt") || name.ends_with("_test.lt") {
            continue;
        }
        fs::copy(entry.path(), staged.join(&name))?;
    }
    let generated = src_dir.join("generated");
    fs::create_dir_all(staged.join("generated"))?;
    for entry in fs::read_dir(&generated)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.ends_with(".lt") {
            continue;
        }
        fs::copy(entry.path(), staged.join("generated").join(&name))?;
    }
    fs::copy(playground.join("support.lt"), staged.join("support.lt"))?;
    for item in &cases {
        fs::write(staged.join(format!("{}.lt", item.id)), &item.source)?;
    }

    // ---- emit, test, usage ----------------------------------------------
    let case_paths: Vec<String> = cases
        .iter()
        .map(|item| staged.join(format!("{}.lt", item.id)).display().to_string())
        .collect();
    for target in TARGETS {
        let mut command = vec![
            lt_bin.display().to_string(),
            "test".to_string(),
            "-t".to_string(),
            target.to_string(),
        ];
        command.extend(case_paths.iter().cloned());
        command.push("--out".to_string());
        command.push(out_dir.display().to_string());
        command.push("--usage".to_string());
        let (code, _, stderr) = sh(&command, &root)?;
        if code != 0 {
            bail!("lt test -t {target} failed: {stderr}");
        }
    }

    let ts_dir = out_dir.join("ts");
    if !ts_dir.join("node_modules").exists() {
        let install = [
            "npm".to_string(),
            "install".to_string(),
            "--no-audit".to_string(),
            "--no-fund".to_string(),
            "--silent".to_string(),
        ];
        let (code, _, stderr) = sh(&install, &ts_dir)?;
        if code != 0 {
            bail!("npm install for the TypeScript usage programs failed: {stderr}");
        }
    }

    let mut results: Vec<CaseResult> = Vec::new();
    let mut failures = 0usize;

    for item in &cases {
        let expected_path = playground
            .join("cases")
            .join(&item.group)
            .join(format!("{}.expected.json", item.id));
        if !expected_path.exists() {
            bail!("missing expected file: {}", expected_path.display());
        }
        let expected_json: BTreeMap<String, Value> =
            serde_json::from_str(&fs::read_to_string(&expected_path)?)?;
        let mut expected: BTreeMap<String, Option<String>> = BTreeMap::new();
        for dialect in &item.meta.dialects {
            expected.insert(
                dialect.clone(),
                expected_json
                    .get(dialect)
                    .and_then(Value::as_str)
                    .map(str::to_string),
            );
        }

        let mut actual: BTreeMap<String, Option<String>> = BTreeMap::new();
        let mut usage: Vec<(&'static str, TargetRun)> = Vec::new();

        for target in TARGETS {
            let (run, source) = match target {
                "ts" => {
                    let command = vec![
                        "./node_modules/.bin/vite-node".to_string(),
                        format!("src/{}.usage.ts", item.module),
                    ];
                    let (code, stdout, stderr) = sh(&command, &ts_dir)?;
                    let source = fs::read_to_string(
                        ts_dir.join("src").join(format!("{}.usage.ts", item.module)),
                    )?;
                    (
                        TargetRun {
                            status: if code == 0 { "pass" } else { "fail" },
                            lines: lines_of(&stdout),
                            source: String::new(),
                            stderr,
                        },
                        source,
                    )
                }
                "py" => {
                    let command = vec![
                        root.join(".lt/venv/bin/python").display().to_string(),
                        "-m".to_string(),
                        format!("usage.{}", item.module),
                    ];
                    let (code, stdout, stderr) = sh(&command, &out_dir.join("py"))?;
                    let source = fs::read_to_string(
                        out_dir.join("py/usage").join(format!("{}.py", item.module)),
                    )?;
                    (
                        TargetRun {
                            status: if code == 0 { "pass" } else { "fail" },
                            lines: lines_of(&stdout),
                            source: String::new(),
                            stderr,
                        },
                        source,
                    )
                }
                _ => {
                    let command = vec![
                        go_bin.display().to_string(),
                        "run".to_string(),
                        format!("./usage/{}", item.module),
                    ];
                    let (code, stdout, stderr) = sh(&command, &out_dir.join("go"))?;
                    let source = fs::read_to_string(
                        out_dir.join("go/usage").join(&item.module).join("main.go"),
                    )?;
                    (
                        TargetRun {
                            status: if code == 0 { "pass" } else { "fail" },
                            lines: lines_of(&stdout),
                            source: String::new(),
                            stderr,
                        },
                        source,
                    )
                }
            };
            usage.push((target, TargetRun { source, ..run }));
        }

        let ts_lines = usage
            .iter()
            .find(|(target, _)| *target == "ts")
            .map(|(_, run)| run.lines.clone())
            .unwrap_or_default();
        for (index, dialect) in item.meta.dialects.iter().enumerate() {
            actual.insert(dialect.clone(), ts_lines.get(index).cloned());
        }

        let mut ok = true;
        if let Some((_, run)) = usage.iter().find(|(target, _)| *target == "ts")
            && run.status != "pass"
        {
            ok = false;
            eprintln!("case {} [ts] usage program failed", item.id);
            eprintln!("{}", run.stderr);
        }
        for target in ["py", "go"] {
            let Some((_, run)) = usage.iter().find(|(name, _)| *name == target) else {
                ok = false;
                continue;
            };
            if run.status != "pass" {
                ok = false;
                eprintln!("case {} [{target}] usage program failed", item.id);
                if !run.stderr.is_empty() {
                    eprintln!("{}", run.stderr);
                }
                continue;
            }
            if run.lines != ts_lines {
                ok = false;
                eprintln!(
                    "case {} [{target}] output differs from typescript\n  ts: {:?}\n  {target}: {:?}",
                    item.id, ts_lines, run.lines
                );
            }
        }
        for dialect in &item.meta.dialects {
            let want = expected.get(dialect).cloned().flatten();
            let got = actual.get(dialect).cloned().flatten();
            if want != got {
                ok = false;
                eprintln!(
                    "case {} [{dialect}]\n  want: {want:?}\n  got : {got:?}",
                    item.id
                );
            }
        }
        if !ok {
            failures += 1;
        }
        results.push(CaseResult {
            id: item.id.clone(),
            group: item.group.clone(),
            meta: Meta {
                title: item.meta.title.clone(),
                feature: item.meta.feature.clone(),
                why: item.meta.why.clone(),
                dialects: item.meta.dialects.clone(),
            },
            source: item.source.clone(),
            actual,
            expected,
            usage,
            status: if ok { "pass" } else { "fail" },
        });
    }

    // ---- evidence, usage, page ------------------------------------------
    let mut evidence_cases = serde_json::Map::new();
    let mut usage_cases = serde_json::Map::new();
    for item in &results {
        let mut targets = serde_json::Map::new();
        let mut usage_targets = serde_json::Map::new();
        for (target, run) in &item.usage {
            targets.insert(target.to_string(), Value::String(run.status.to_string()));
            usage_targets.insert(
                target.to_string(),
                serde_json::json!({"status": run.status, "lines": run.lines}),
            );
        }
        evidence_cases.insert(
            item.id.clone(),
            serde_json::json!({
                "feature": item.meta.feature,
                "status": item.status,
                "targets": targets,
            }),
        );
        usage_cases.insert(item.id.clone(), Value::Object(usage_targets));
    }
    let evidence = serde_json::json!({
        "version": 1,
        "compiler": "lt",
        "counts": {"cases": results.len(), "features": features.len()},
        "cases": evidence_cases,
    });
    let usage = serde_json::json!({
        "version": 1,
        "cases": usage_cases,
    });
    fs::write(
        playground.join("evidence.json"),
        format!("{}\n", serde_json::to_string_pretty(&evidence)?),
    )?;
    fs::write(
        playground.join("usage.json"),
        format!("{}\n", serde_json::to_string_pretty(&usage)?),
    )?;

    fs::create_dir_all(playground.join("out"))?;
    let page = render_page(&results, &features);
    fs::write(playground.join("out/index.html"), page)?;

    println!(
        "playground: {} cases, {failures} failing, page at {}",
        results.len(),
        playground.join("out/index.html").display()
    );
    if failures > 0 {
        std::process::exit(1);
    }
    Ok(())
}

fn line_code(raw: &str) -> String {
    match raw.find('\t') {
        None => esc(raw),
        Some(tab) => format!(
            "{}<span class=\"tok-dim\">\t{}</span>",
            esc(&raw[..tab]),
            esc(&raw[tab + 1..])
        ),
    }
}

fn parity_row(dialect: &str, item: &CaseResult) -> String {
    let actual = item.actual.get(dialect).cloned().flatten();
    let expected = item.expected.get(dialect).cloned().flatten();
    if actual.is_none() && expected.is_none() {
        return String::new();
    }
    let same = actual == expected;
    let actual_html = actual
        .as_deref()
        .map(line_code)
        .unwrap_or_else(|| "<em>not run</em>".to_string());
    let expected_html = expected
        .as_deref()
        .map(line_code)
        .unwrap_or_else(|| "<em>not supported</em>".to_string());
    format!(
        r#"
    <tr class="{}">
      <th><span class="dialect">{}</span></th>
      <td><pre>{actual_html}</pre></td>
      <td><pre>{expected_html}</pre></td>
      <td class="mark">{}</td>
    </tr>"#,
        if same { "ok" } else { "bad" },
        esc(dialect),
        if same { "match" } else { "DIFF" }
    )
}

fn language_tabs(item: &CaseResult) -> String {
    let mut buttons = String::new();
    let mut panels = String::new();
    for (index, (target, run)) in item.usage.iter().enumerate() {
        let label = match *target {
            "ts" => "TypeScript",
            "py" => "Python",
            _ => "Go",
        };
        let _ = write!(
            buttons,
            r#"<button class="tab {}" data-tab="{target}" type="button">{label}</button>"#,
            if index == 0 { "active" } else { "" }
        );
        let stdout = if run.lines.is_empty() {
            esc(if run.stderr.is_empty() {
                "(empty)"
            } else {
                &run.stderr
            })
        } else {
            run.lines
                .iter()
                .map(|line| line_code(line))
                .collect::<Vec<_>>()
                .join("\n")
        };
        let _ = write!(
            panels,
            r#"
      <div class="panel {}" data-panel="{target}">
        <div class="block">
          <pre class="code">{}</pre>
        </div>
        <div class="block">
          <div class="block-head {}">stdout · {}</div>
          <pre class="code stdout">{stdout}</pre>
        </div>
      </div>"#,
            if index == 0 { "active" } else { "" },
            esc(&run.source),
            if run.status == "pass" { "ok" } else { "bad" },
            run.status
        );
    }
    format!(r#"<div class="tabs">{buttons}</div>{panels}"#)
}

fn case_card(item: &CaseResult, index: usize) -> String {
    let rows: String = DIALECTS
        .iter()
        .filter(|dialect| {
            item.actual.contains_key(**dialect) || item.expected.contains_key(**dialect)
        })
        .map(|dialect| parity_row(dialect, item))
        .collect();
    let search = format!(
        "{} {} {} {}",
        item.id, item.group, item.meta.feature, item.meta.title
    )
    .to_lowercase();
    format!(
        r#"
  <article class="case {}" id="case-{}" data-id="{}"
           data-group="{}" data-feature="{}"
           data-status="{}"
           data-search="{}">
    <header>
      <div class="headline">
        <span class="index">{:02}</span>
        <div>
          <h2>{}</h2>
          <p class="meta"><code>{}</code><span class="dot">·</span><code>{}</code></p>
          <p class="why">{}</p>
        </div>
      </div>
      <span class="badge {}">{}</span>
    </header>

    <div class="grid">
      <section class="col">
        <div class="block">
          <div class="block-head">source · lingua tungga</div>
          <pre class="code">{}</pre>
        </div>
      </section>
      <section class="col">
        <div class="block-head">host output · three targets</div>
        {}
      </section>
    </div>

    <section class="parity-wrap">
      <div class="block-head">parity · port vs drizzle 0.44.4</div>
      <table class="parity">
        <thead><tr><th>dialect</th><th>port</th><th>drizzle</th><th></th></tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </section>
  </article>"#,
        item.status,
        esc(&item.id),
        esc(&item.id),
        esc(&item.group),
        esc(&item.meta.feature),
        item.status,
        esc(&search),
        index + 1,
        esc(&item.meta.title),
        esc(&item.meta.feature),
        esc(&item.id),
        esc(&item.meta.why),
        item.status,
        item.status,
        esc(&item.source),
        language_tabs(item)
    )
}

fn render_page(results: &[CaseResult], features: &[String]) -> String {
    let groups: BTreeSet<&str> = results.iter().map(|item| item.group.as_str()).collect();
    let failing = results.iter().filter(|item| item.status != "pass").count();
    let covered: BTreeSet<&str> = results
        .iter()
        .map(|item| item.meta.feature.as_str())
        .collect();
    let uncovered: Vec<&str> = features
        .iter()
        .map(String::as_str)
        .filter(|feature| !covered.contains(feature))
        .collect();

    let mut html = String::new();
    html.push_str("<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>Drizzle port playground</title>\n<style>");
    html.push_str(STYLE);
    html.push_str("</style>\n</head>\n<body>\n<div class=\"wrap\">\n  <header class=\"hero\">\n    <h1>Drizzle → Lingua Tungga</h1>\n    <p class=\"lede\">\n");
    let _ = writeln!(
        html,
        "      {} cases, {} features, {failing} failing. Every value below comes from a real run — <code>lt test --usage</code> on TypeScript, Python, and Go — compared with <code>drizzle-orm@0.44.4</code>. The compiler is pinned to Lingua Tungga v0.17.3-34 (c1505b3e2492647162f677173b6da31c9c094a6c; import v5 + explicit stdlib).",
        results.len(),
        features.len()
    );
    html.push_str("    </p>\n    <div class=\"stats\">\n");
    let _ = write!(
        html,
        "      <span class=\"stat\"><strong>{}</strong> cases</span>\n      <span class=\"stat\"><strong>{}</strong> features</span>\n      <span class=\"stat\"><strong>3</strong> dialects</span>\n      <span class=\"stat\"><strong>3</strong> host languages</span>\n      <span class=\"stat\"><strong>{}</strong></span>\n",
        results.len(),
        features.len(),
        if failing == 0 {
            "all green".to_string()
        } else {
            format!("{failing} failing")
        }
    );
    html.push_str("    </div>\n  </header>\n\n  <div class=\"toolbar\">\n    <input id=\"search\" type=\"search\" placeholder=\"Search cases, features, titles…\" aria-label=\"Search cases\">\n    <select id=\"group\" aria-label=\"Filter by group\">\n      <option value=\"\">All groups</option>\n");
    for group in &groups {
        let _ = writeln!(
            html,
            "      <option value=\"{}\">{}</option>",
            esc(group),
            esc(group)
        );
    }
    html.push_str("    </select>\n    <label class=\"check\"><input id=\"only-fail\" type=\"checkbox\"> only failing</label>\n  </div>\n\n");
    if !uncovered.is_empty() {
        let _ = writeln!(
            html,
            "  <p class=\"badge fail\">features without a case: {}</p>",
            esc(&uncovered.join(", "))
        );
    }
    for (index, item) in results.iter().enumerate() {
        html.push_str(&case_card(item, index));
    }
    html.push_str("\n  <footer>\n    Evidence is committed as <code>drizzle/playground/evidence.json</code>; this page is regenerated by <code>drizzle/playground.sh</code>.\n  </footer>\n</div>\n\n<script>");
    html.push_str(SCRIPT);
    html.push_str("</script>\n</body>\n</html>\n");
    html
}
