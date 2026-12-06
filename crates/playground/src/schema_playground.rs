//! Static playground for the Prisma DMMF -> schema IR -> LT codegen pipeline.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, bail};
use serde::Serialize;
use sql_builder_schema::dmmf::{BuildSchemaOptions, DmmfDocument, build_schema_ir};
use sql_builder_schema::emit::emit_lt;
use sql_builder_schema::types::{DefaultIR, SchemaIR, UnsupportedIR};

const STYLE: &str = r#"
:root {
  color-scheme: dark;
  --bg:#0b0f14; --panel:#111821; --panel-2:#151f2b; --line:#263445;
  --text:#dbe6f1; --muted:#8da2b8; --accent:#6ee7b7; --accent-2:#7dd3fc;
  --bad:#fb7185; --warn:#fbbf24; --good:#34d399;
}
* { box-sizing:border-box; }
html,body { margin:0; background:var(--bg); color:var(--text); }
body { font:14px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif; }
code, pre { font-family: ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
a { color:var(--accent-2); }
.wrap { max-width:1280px; margin:0 auto; padding:0 20px 80px; }
header.top { padding:36px 0 22px; border-bottom:1px solid var(--line); }
.kicker { color:var(--accent); font-size:12px; letter-spacing:.08em; text-transform:uppercase; }
h1 { margin:.25rem 0 .5rem; font-size:clamp(28px,4vw,44px); letter-spacing:-.03em; }
.lede { max-width:85ch; color:var(--muted); margin:0; }
.stats { display:flex; flex-wrap:wrap; gap:10px; margin-top:18px; }
.stat { border:1px solid var(--line); background:var(--panel); border-radius:999px; padding:6px 12px; color:var(--muted); }
.stat strong { color:var(--text); }
.controls { position:sticky; top:0; z-index:5; background:rgba(11,15,20,.92); backdrop-filter:blur(10px); border-bottom:1px solid var(--line); padding:14px 0; }
.controls-inner { display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
input[type=search] { flex:1 1 280px; min-width:220px; background:var(--panel); color:var(--text); border:1px solid var(--line); border-radius:10px; padding:10px 12px; }
.chip { border:1px solid var(--line); background:var(--panel); color:var(--muted); border-radius:999px; padding:6px 11px; cursor:pointer; }
.chip.active { border-color:var(--accent); color:var(--accent); }
label.toggle { display:flex; gap:8px; align-items:center; color:var(--muted); cursor:pointer; }
.case { border:1px solid var(--line); background:linear-gradient(180deg,var(--panel),#0f161f); border-radius:16px; margin:22px 0; padding:20px; }
.case[data-fail="1"] { border-color:rgba(251,113,133,.55); }
.case-head { display:flex; gap:20px; justify-content:space-between; align-items:flex-start; }
.case h2 { margin:.2rem 0 .25rem; font-size:22px; }
.why { color:var(--muted); margin:.2rem 0 0; max-width:90ch; }
.badges { display:flex; flex-wrap:wrap; gap:6px; justify-content:flex-end; }
.badge { border:1px solid var(--line); border-radius:999px; padding:4px 9px; font-size:12px; white-space:nowrap; }
.badge-pass { border-color:rgba(52,211,153,.5); color:var(--good); }
.badge-fail { border-color:rgba(251,113,133,.5); color:var(--bad); }
.badge-skipped, .badge-missing { border-color:rgba(251,191,36,.5); color:var(--warn); }
.summary-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin-top:16px; }
.panel { border:1px solid var(--line); background:var(--panel-2); border-radius:12px; padding:14px; min-width:0; }
.panel.wide { grid-column:1 / -1; }
.panel h3 { margin:0 0 10px; font-size:13px; letter-spacing:.06em; text-transform:uppercase; color:var(--muted); }
.table-block + .table-block { margin-top:16px; }
.table-title { display:flex; flex-wrap:wrap; gap:8px; align-items:baseline; margin-bottom:6px; }
.muted { color:var(--muted); }
table { width:100%; border-collapse:collapse; font-size:13px; }
th { text-align:left; color:var(--muted); font-weight:600; padding:6px 8px; border-bottom:1px solid var(--line); }
td { padding:6px 8px; border-bottom:1px solid rgba(38,52,69,.55); vertical-align:top; }
tr:last-child td { border-bottom:0; }
.type { color:var(--accent-2); }
.empty { color:var(--muted); margin:0; }
.plain { margin:0; padding-left:18px; }
.plain li { margin:4px 0; }
.kind { color:var(--warn); font-size:12px; text-transform:uppercase; }
.pills { display:flex; flex-wrap:wrap; gap:6px; }
.pill { border:1px solid var(--line); border-radius:999px; padding:3px 8px; }
.mini-block + .mini-block { margin-top:10px; }
details.block { border:1px solid var(--line); border-radius:12px; margin-top:10px; background:var(--panel); }
details.block > summary { cursor:pointer; padding:11px 14px; color:var(--accent-2); font-weight:600; }
details.block > pre, .details-body { margin:0; padding:0 14px 14px; }
details.file { border-top:1px solid var(--line); }
details.file > summary { cursor:pointer; padding:9px 0; color:var(--text); }
pre.code { margin:0; padding:12px; border:1px solid var(--line); border-radius:10px; background:#0a1017; overflow:auto; font-size:12.5px; line-height:1.55; }
.details-body pre.code { margin:8px 0 0; }
.tok-key { color:#c4b5fd; } .tok-str { color:#86efac; } .tok-num { color:#fbbf24; } .tok-bool { color:#fca5a5; } .tok-comment { color:#64748b; font-style:italic; }
.check-line { color:var(--muted); font-size:12px; margin:12px 0 0; }
footer { border-top:1px solid var(--line); margin-top:30px; padding-top:18px; color:var(--muted); font-size:12px; }
.feature-list { columns:2; gap:20px; padding-left:18px; }
.feature-list .bad { color:var(--bad); } .feature-list .ok { color:var(--muted); }
@media (max-width:900px) { .summary-grid { grid-template-columns:1fr; } .case-head { flex-direction:column; } .badges { justify-content:flex-start; } .feature-list { columns:1; } }
"#;

const SCRIPT: &str = r##"
const cards = [...document.querySelectorAll(".case")];
const chips = [...document.querySelectorAll(".chip")];
const search = document.querySelector("#search");
const onlyFail = document.querySelector("#only-fail");
const noResults = document.querySelector("#no-results");
let group = "all";
function apply() {
  const q = (search.value || "").trim().toLowerCase();
  let shown = 0;
  for (const card of cards) {
    const groupOk = group === "all" || card.dataset.group === group;
    const searchOk = q.length === 0 || card.dataset.search.includes(q);
    const failOk = !onlyFail.checked || card.dataset.fail === "1";
    const ok = groupOk && searchOk && failOk;
    card.hidden = !ok;
    if (ok) shown += 1;
  }
  noResults.hidden = shown !== 0;
}
search.addEventListener("input", apply);
onlyFail.addEventListener("change", apply);
for (const chip of chips) {
  chip.addEventListener("click", () => {
    group = chip.dataset.group;
    for (const item of chips) item.classList.toggle("active", item === chip);
    apply();
  });
}
"##;

struct Feature {
    id: String,
    title: String,
}

struct CaseRun {
    id: String,
    group: String,
    title: String,
    feature: String,
    why: String,
    dmmf: String,
    schema: SchemaIR,
    unsupported: UnsupportedIR,
    files: Vec<(String, String)>,
    ir_status: &'static str,
    ir_detail: String,
    lt_status: &'static str,
    lt_detail: String,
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

fn json_pretty<T: Serialize>(value: &T) -> String {
    format!(
        "{}\n",
        serde_json::to_string_pretty(value).expect("serialise playground value")
    )
}

fn parse_meta(text: &str) -> BTreeMap<String, String> {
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
    values
}

fn parse_features(text: &str) -> Vec<Feature> {
    let mut features: Vec<Feature> = Vec::new();
    let mut current: Option<(String, String)> = None;
    for raw in text.lines() {
        let row = raw.trim();
        if row == "[[feature]]" {
            if let Some((id, title)) = current.take() {
                features.push(Feature { id, title });
            }
            current = Some((String::new(), String::new()));
            continue;
        }
        let Some((key, value)) = row.split_once('=') else {
            continue;
        };
        let Some((id, title)) = current.as_mut() else {
            continue;
        };
        let value = value.trim().trim_matches('"').to_string();
        match key.trim() {
            "id" => *id = value,
            "title" => *title = value,
            _ => {}
        }
    }
    if let Some((id, title)) = current {
        features.push(Feature { id, title });
    }
    features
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

fn resolve_lt() -> Option<PathBuf> {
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

fn default_text(value: Option<&DefaultIR>) -> String {
    let Some(value) = value else {
        return "—".to_string();
    };
    match value {
        DefaultIR::Literal { value } => serde_json::to_string(value).unwrap_or_default(),
        DefaultIR::Function { name, args } => format!("{name}({})", args.join(", ")),
        DefaultIR::Unknown { value } => value.clone(),
        DefaultIR::Autoincrement => "autoincrement".to_string(),
        DefaultIR::Now => "now".to_string(),
        DefaultIR::Uuid { .. } => "uuid".to_string(),
        DefaultIR::Cuid { .. } => "cuid".to_string(),
        DefaultIR::Dbgenerated { .. } => "dbgenerated".to_string(),
    }
}

fn badge(label: &str, status: &str) -> String {
    format!(
        r#"<span class="badge badge-{}" title="{}">{}: {}</span>"#,
        esc(status),
        esc(status),
        esc(label),
        esc(status)
    )
}

fn columns_table(table: &sql_builder_schema::types::TableIR) -> String {
    let rows: String = table
        .columns
        .iter()
        .map(|column| {
            let enum_name = column
                .enum_name
                .as_ref()
                .map(|name| format!(" {}", esc(name)))
                .unwrap_or_default();
            format!(
                r#"<tr>
        <td><code>{}</code></td>
        <td><code>{}</code></td>
        <td><span class="type">{}{}</span></td>
        <td>{}</td>
        <td>{}</td>
        <td>{}</td>
        <td><code>{}</code></td>
      </tr>"#,
                esc(&column.name),
                esc(&column.db_name),
                esc(match column.ty {
                    sql_builder_schema::types::SemanticType::Int => "Int",
                    sql_builder_schema::types::SemanticType::Float => "Float",
                    sql_builder_schema::types::SemanticType::Str => "Str",
                    sql_builder_schema::types::SemanticType::Bool => "Bool",
                    sql_builder_schema::types::SemanticType::Decimal => "Decimal",
                    sql_builder_schema::types::SemanticType::Uuid => "Uuid",
                    sql_builder_schema::types::SemanticType::Temporal => "Temporal",
                    sql_builder_schema::types::SemanticType::Enum => "Enum",
                    sql_builder_schema::types::SemanticType::Unsupported => "Unsupported",
                }),
                enum_name,
                if column.nullable { "yes" } else { "no" },
                if table.primary_key.iter().any(|name| name == &column.name) {
                    "yes"
                } else {
                    ""
                },
                if column.unique { "yes" } else { "" },
                esc(&default_text(column.default.as_ref()))
            )
        })
        .collect();
    format!(
        r#"<div class="table-block">
      <div class="table-title">
        <strong>{}</strong>
        <span class="muted">SQL {} · schema {} · PK {}</span>
      </div>
      <table>
        <thead><tr><th>accessor</th><th>SQL</th><th>type</th><th>nullable</th><th>PK</th><th>unique</th><th>default</th></tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>"#,
        esc(&table.name),
        esc(&table.db_name),
        esc(&table.schema),
        esc(&table.primary_key.join(", ")),
    )
}

fn tables_section(case_run: &CaseRun) -> String {
    if case_run.schema.tables.is_empty() {
        return r#"<p class="empty">No emitted tables. The case is expected to be recorded as unsupported.</p>"#.to_string();
    }
    case_run.schema.tables.iter().map(columns_table).collect()
}

fn enums_section(case_run: &CaseRun) -> String {
    if case_run.schema.enums.is_empty() {
        return r#"<p class="empty">No enums.</p>"#.to_string();
    }
    case_run
        .schema
        .enums
        .iter()
        .map(|item| {
            let values: String = item
                .values
                .iter()
                .map(|value| {
                    format!(
                        r#"<span class="pill"><code>{}</code> → <code>{}</code></span>"#,
                        esc(&value.name),
                        esc(&value.db_name)
                    )
                })
                .collect();
            format!(
                r#"<div class="mini-block">
        <div class="table-title"><strong>{}</strong><span class="muted">package {} · SQL {}</span></div>
        <div class="pills">{values}</div>
      </div>"#,
                esc(&item.name),
                esc(&item.package),
                esc(&item.db_name)
            )
        })
        .collect()
}

fn fk_section(case_run: &CaseRun) -> String {
    if case_run.schema.foreign_keys.is_empty() {
        return r#"<p class="empty">No foreign keys.</p>"#.to_string();
    }
    let rows: String = case_run
        .schema
        .foreign_keys
        .iter()
        .map(|fk| {
            format!(
                r#"<li><code>{}.{}</code> → <code>{}.{}</code> <span class="muted">on delete {}, on update {}</span></li>"#,
                esc(&fk.from_table),
                esc(&fk.from_columns.join(", ")),
                esc(&fk.to_table),
                esc(&fk.to_columns.join(", ")),
                esc(fk.on_delete.as_deref().unwrap_or("—")),
                esc(fk.on_update.as_deref().unwrap_or("—"))
            )
        })
        .collect();
    format!(r#"<ul class="plain">{rows}</ul>"#)
}

fn unsupported_section(case_run: &CaseRun) -> String {
    if case_run.unsupported.entries.is_empty() {
        return r#"<p class="empty">No unsupported entries.</p>"#.to_string();
    }
    let rows: String = case_run
        .unsupported
        .entries
        .iter()
        .map(|entry| {
            let table = entry
                .table
                .as_ref()
                .map(|table| {
                    let column = entry
                        .column
                        .as_ref()
                        .map(|column| format!(".{}", esc(column)))
                        .unwrap_or_default();
                    format!("<code>{}{}</code>", esc(table), column)
                })
                .unwrap_or_default();
            let schema = entry
                .schema
                .as_ref()
                .map(|schema| format!(" <code>{}</code>", esc(schema)))
                .unwrap_or_default();
            let name = entry
                .name
                .as_ref()
                .map(|name| format!(" <code>{}</code>", esc(name)))
                .unwrap_or_default();
            format!(
                r#"<li><span class="kind">{}</span> {table} {schema} {name}
        <span class="muted">{}</span></li>"#,
                esc(match entry.kind {
                    sql_builder_schema::types::UnsupportedKind::ColumnType => "column-type",
                    sql_builder_schema::types::UnsupportedKind::Schema => "schema",
                    sql_builder_schema::types::UnsupportedKind::Index => "index",
                    sql_builder_schema::types::UnsupportedKind::UniqueConstraint => {
                        "unique-constraint"
                    }
                    sql_builder_schema::types::UnsupportedKind::ForeignKey => "foreign-key",
                }),
                esc(&entry.reason)
            )
        })
        .collect();
    format!(r#"<ul class="plain">{rows}</ul>"#)
}

fn files_section(case_run: &CaseRun) -> String {
    case_run
        .files
        .iter()
        .map(|(name, content)| {
            format!(
                r#"<details class="file">
        <summary><code>{}</code></summary>
        <pre class="code">{}</pre>
      </details>"#,
                esc(name),
                esc(content)
            )
        })
        .collect()
}

fn case_card(case_run: &CaseRun, index: usize) -> String {
    let fail = case_run.ir_status != "pass" || case_run.lt_status == "fail";
    let search = format!(
        "{} {} {} {} {}",
        case_run.id, case_run.group, case_run.feature, case_run.title, case_run.why
    )
    .to_lowercase();
    format!(
        r#"<article class="case" id="case-{index}" data-group="{}" data-fail="{}" data-search="{}">
    <header class="case-head">
      <div>
        <div class="kicker">{} <span class="dot">·</span> {}</div>
        <h2>{}</h2>
        <p class="why">{}</p>
      </div>
      <div class="badges">{}{}</div>
    </header>

    <div class="summary-grid">
      <section class="panel wide">
        <h3>Tables and columns</h3>
        {}
      </section>
      <section class="panel">
        <h3>Enums</h3>
        {}
      </section>
      <section class="panel">
        <h3>Foreign keys</h3>
        {}
      </section>
      <section class="panel">
        <h3>Unsupported</h3>
        {}
      </section>
    </div>

    <details class="block">
      <summary>DMMF input</summary>
      <pre class="code">{}</pre>
    </details>
    <details class="block">
      <summary>schema.json ({} tables, {} enums)</summary>
      <pre class="code">{}</pre>
    </details>
    <details class="block">
      <summary>unsupported.json ({} entries)</summary>
      <pre class="code">{}</pre>
    </details>
    <details class="block">
      <summary>Generated LT ({} files)</summary>
      <div class="details-body">{}</div>
    </details>
    <p class="check-line"><span class="muted">IR:</span> {} <span class="muted">· LT:</span> {}</p>
  </article>"#,
        esc(&case_run.group),
        if fail { "1" } else { "0" },
        esc(&search),
        esc(&case_run.group),
        esc(&case_run.id),
        esc(&case_run.title),
        esc(&case_run.why),
        badge("IR", case_run.ir_status),
        badge("LT", case_run.lt_status),
        tables_section(case_run),
        enums_section(case_run),
        fk_section(case_run),
        unsupported_section(case_run),
        esc(&case_run.dmmf),
        case_run.schema.tables.len(),
        case_run.schema.enums.len(),
        esc(&json_pretty(&case_run.schema)),
        case_run.unsupported.entries.len(),
        esc(&json_pretty(&case_run.unsupported)),
        case_run.files.len(),
        files_section(case_run),
        esc(&case_run.ir_detail),
        esc(&case_run.lt_detail),
    )
}

fn render_page(cases: &[CaseRun], features: &[Feature], generated_at: &str) -> String {
    let groups: BTreeSet<&str> = cases.iter().map(|item| item.group.as_str()).collect();
    let failing = cases
        .iter()
        .filter(|item| item.ir_status != "pass" || item.lt_status == "fail")
        .count();
    let feature_rows: String = features
        .iter()
        .map(|feature| {
            let covered = cases.iter().any(|item| item.feature == feature.id);
            format!(
                r#"<li class="{}"><code>{}</code> {}</li>"#,
                if covered { "ok" } else { "bad" },
                esc(&feature.id),
                esc(&feature.title)
            )
        })
        .collect();

    let mut html = String::new();
    html.push_str("<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Schema codegen playground</title>\n<style>");
    html.push_str(STYLE);
    html.push_str("</style>\n</head>\n<body>\n<header class=\"top\"><div class=\"wrap\">\n  <div class=\"kicker\">gntrees · schema codegen</div>\n  <h1>Schema codegen playground</h1>\n  <p class=\"lede\">Every case starts as Prisma DMMF, becomes the versioned schema IR, then becomes generated Lingua Tungga accessors. IR snapshots and <code>lt check</code> are the gate; SQL and database execution live in the separate drizzle playground.</p>\n  <div class=\"stats\">\n");
    let _ = write!(
        html,
        "    <span class=\"stat\"><strong>{}</strong> cases</span>\n    <span class=\"stat\"><strong>{}</strong> features</span>\n    <span class=\"stat\"><strong>{failing}</strong> failing</span>\n    <span class=\"stat\"><strong>{}</strong></span>\n",
        cases.len(),
        features.len(),
        esc(generated_at)
    );
    html.push_str("  </div>\n</div></header>\n<div class=\"controls\"><div class=\"wrap controls-inner\">\n  <input id=\"search\" type=\"search\" placeholder=\"Search cases, features, tables…\" aria-label=\"Search cases\">\n  <button class=\"chip active\" data-group=\"all\">all</button>\n");
    for group in &groups {
        let _ = writeln!(
            html,
            "  <button class=\"chip\" data-group=\"{}\">{}</button>",
            esc(group),
            esc(group)
        );
    }
    html.push_str("  <label class=\"toggle\"><input id=\"only-fail\" type=\"checkbox\"> only failing</label>\n</div></div>\n<main class=\"wrap\">\n  <details class=\"block\" style=\"margin-top:18px\">\n    <summary>Feature coverage</summary>\n    <div class=\"details-body\"><ul class=\"feature-list\">");
    html.push_str(&feature_rows);
    html.push_str("</ul></div>\n  </details>\n  <div id=\"cases\">");
    for (index, case_run) in cases.iter().enumerate() {
        html.push_str(&case_card(case_run, index));
    }
    html.push_str("</div>\n  <p id=\"no-results\" class=\"empty\" hidden>No cases match the current filter.</p>\n</main>\n<footer class=\"wrap\">Generated by <code>sql-builder playground schema</code>. The page is static and works over <code>file://</code>.</footer>\n<script>");
    html.push_str(SCRIPT);
    html.push_str("</script>\n</body>\n</html>\n");
    html
}

#[derive(Serialize)]
struct Snapshot<'a> {
    schema: &'a SchemaIR,
    unsupported: &'a UnsupportedIR,
}

/// Generated schema modules import the hand-written builder support modules
/// (`../expr.lt`, `../schema.lt`). Stage them next to the per-case directories
/// so `lt check` resolves imports on a fresh checkout.
fn stage_support_modules(root: &Path, staging_root: &Path) -> Result<()> {
    let support = root.join("drizzle/src");
    // v4 resolves imports by package name inside the root project, so each
    // case's check needs the hand-written modules next to the generated ones.
    // Do not copy `index.lt` or the test packages: they import generated
    // packages that are not part of a single case.
    for name in [
        "core.lt",
        "sql_core.lt",
        "sql_tag.lt",
        "expr.lt",
        "schema.lt",
        "dialect.lt",
        "relations.lt",
    ] {
        let path = support.join(name);
        fs::copy(&path, staging_root.join(name))
            .with_context(|| format!("stage {}", path.display()))?;
    }
    Ok(())
}

pub fn run(update: bool, check: bool) -> Result<()> {
    let root = repo_root();
    let playground = root.join("schema/playground");
    let cases_dir = playground.join("cases");
    let staging_root = root.join(".lt/schema-playground");
    let lt_bin = resolve_lt();

    let features = parse_features(
        &fs::read_to_string(playground.join("features.toml")).context("read features.toml")?,
    );
    if features.is_empty() {
        bail!("features.toml has no [[feature]] entries");
    }
    let feature_ids: BTreeSet<&str> = features.iter().map(|item| item.id.as_str()).collect();

    let mut files = Vec::new();
    walk(&cases_dir, &mut files)?;
    let mut case_files: Vec<PathBuf> = files
        .into_iter()
        .filter(|path| path.to_string_lossy().ends_with(".dmmf.json"))
        .collect();
    case_files.sort();
    if case_files.is_empty() {
        bail!("no *.dmmf.json cases found");
    }

    fs::create_dir_all(&staging_root)?;
    let mut results: Vec<CaseRun> = Vec::new();

    for file in &case_files {
        let text = file.to_string_lossy();
        let id = file
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or_default()
            .trim_end_matches(".dmmf.json")
            .to_string();
        let group = file
            .parent()
            .and_then(|dir| dir.strip_prefix(&cases_dir).ok())
            .map(|dir| dir.to_string_lossy().to_string())
            .filter(|group| !group.is_empty())
            .unwrap_or_else(|| "root".to_string());
        let meta = parse_meta(
            &fs::read_to_string(file.with_file_name(format!("{id}.toml")))
                .with_context(|| format!("read {text} meta"))?,
        );
        let title = meta.get("title").cloned().unwrap_or_default();
        let feature = meta.get("feature").cloned().unwrap_or_default();
        let why = meta.get("why").cloned().unwrap_or_default();
        if title.is_empty() || feature.is_empty() || why.is_empty() {
            bail!("{text}: title, feature, and why are required");
        }
        if !feature_ids.contains(feature.as_str()) {
            bail!("{text}: unknown feature \"{feature}\"");
        }

        let dmmf_source = fs::read_to_string(file)?;
        let document: DmmfDocument =
            serde_json::from_str(&dmmf_source).with_context(|| format!("parse {text}"))?;
        let built = build_schema_ir(
            &document,
            &BuildSchemaOptions {
                prisma_version: "7.10.1".to_string(),
                ignore_tables: Vec::new(),
            },
        )?;
        let emitted = emit_lt(&built.schema)?;

        let staging = staging_root.join(&id);
        let _ = fs::remove_dir_all(&staging);
        fs::create_dir_all(&staging)?;
        for file in &emitted {
            fs::write(staging.join(&file.name), &file.content)?;
        }
        stage_support_modules(&root, &staging)?;

        let (lt_status, lt_detail) = match &lt_bin {
            None => (
                "skipped",
                "lt binary not found; set LT_BIN or put lt on PATH".to_string(),
            ),
            Some(lt) => {
                let output = Command::new(lt)
                    .arg("check")
                    .args(emitted.iter().map(|file| staging.join(&file.name)))
                    .current_dir(&staging)
                    .output()
                    .context("run lt check")?;
                let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
                if output.status.success() {
                    ("pass", "lt check clean".to_string())
                } else {
                    (
                        "fail",
                        if stderr.is_empty() {
                            format!("lt check exited {}", output.status.code().unwrap_or(1))
                        } else {
                            stderr
                        },
                    )
                }
            }
        };

        let expected_path = file.with_file_name(format!("{id}.expected.json"));
        let snapshot = json_pretty(&Snapshot {
            schema: &built.schema,
            unsupported: &built.unsupported,
        });
        let (ir_status, ir_detail) = if update {
            fs::write(&expected_path, &snapshot)?;
            ("pass", "snapshot written by --update".to_string())
        } else if !expected_path.exists() {
            (
                "missing",
                "missing expected snapshot; run with --update".to_string(),
            )
        } else if fs::read_to_string(&expected_path)? == snapshot {
            ("pass", "IR matches the committed snapshot".to_string())
        } else {
            ("fail", "IR differs from the committed snapshot".to_string())
        };

        results.push(CaseRun {
            id,
            group,
            title,
            feature,
            why,
            dmmf: dmmf_source,
            schema: built.schema,
            unsupported: built.unsupported,
            files: emitted
                .into_iter()
                .map(|file| (file.name, file.content))
                .collect(),
            ir_status,
            ir_detail,
            lt_status,
            lt_detail,
        });
    }

    for feature in &features {
        if !results.iter().any(|item| item.feature == feature.id) {
            bail!("feature \"{}\" has no case", feature.id);
        }
    }

    for item in &results {
        if item.ir_status != "pass" || item.lt_status != "pass" {
            eprintln!(
                "FAIL {}: IR={} ({}); LT={} ({})",
                item.id, item.ir_status, item.ir_detail, item.lt_status, item.lt_detail
            );
        }
    }

    let failing = results
        .iter()
        .filter(|item| item.ir_status != "pass" || item.lt_status != "pass")
        .count();
    let compiler = if lt_bin.is_some() {
        "pinned lt"
    } else {
        "missing"
    };
    let mut case_entries = serde_json::Map::new();
    for item in &results {
        case_entries.insert(
            format!("{}/{}", item.group, item.id),
            serde_json::json!({
                "feature": item.feature,
                "ir": item.ir_status,
                "lt": item.lt_status,
            }),
        );
    }
    let evidence = serde_json::json!({
        "version": 1,
        "compiler": compiler,
        "counts": {
            "cases": results.len(),
            "features": features.len(),
            "failing": failing,
        },
        "cases": case_entries,
    });
    fs::write(
        playground.join("evidence.json"),
        format!("{}\n", serde_json::to_string_pretty(&evidence)?),
    )?;

    fs::create_dir_all(playground.join("out"))?;
    let page = render_page(&results, &features, "schema IR v1");
    fs::write(playground.join("out/index.html"), page)?;

    println!(
        "rendered {} case(s) to {}",
        results.len(),
        playground.join("out/index.html").display()
    );

    if check {
        let status = Command::new("git")
            .args([
                "diff",
                "--exit-code",
                "--",
                "schema/playground/evidence.json",
            ])
            .current_dir(&root)
            .status()
            .context("run git diff")?;
        if !status.success() {
            bail!("playground: evidence changed; commit the regenerated file");
        }
    }

    if failing > 0 {
        std::process::exit(1);
    }
    Ok(())
}
