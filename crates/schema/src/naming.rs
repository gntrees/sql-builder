//! Identifier sanitising for generated Lingua Tungga source.
//!
//! LT identifiers are case-insensitive within a package, and several language
//! keywords are reserved. Database names are never changed: only the accessor
//! identifiers are sanitised.

const RESERVED: &[&str] = &[
    "and",
    "as",
    "break",
    "case",
    "catch",
    "class",
    "const",
    "continue",
    "defer",
    "else",
    "enum",
    "export",
    "false",
    "finally",
    "fn",
    "for",
    "from",
    "if",
    "impl",
    "import",
    "in",
    "interface",
    "let",
    "loop",
    "match",
    "mod",
    "mut",
    "new",
    "nil",
    "none",
    "not",
    "null",
    "or",
    "package",
    "private",
    "protected",
    "pub",
    "public",
    "readonly",
    "return",
    "self",
    "static",
    "struct",
    "super",
    "test",
    "this",
    "throw",
    "trait",
    "true",
    "try",
    "type",
    "use",
    "var",
    "void",
    "where",
    "while",
    "yield",
];

fn words(raw: &str) -> Vec<String> {
    // Split camelCase boundaries: `fooBar` -> `foo_Bar`.
    let mut separated = String::new();
    let mut previous: Option<char> = None;
    for ch in raw.chars() {
        if let Some(prev) = previous {
            let boundary =
                (prev.is_ascii_lowercase() || prev.is_ascii_digit()) && ch.is_ascii_uppercase();
            if boundary {
                separated.push('_');
            }
        }
        separated.push(ch);
        previous = Some(ch);
    }

    // Split acronym boundaries: `HTTP_Server` -> `HTTP__Server`, then split.
    let chars: Vec<char> = separated.chars().collect();
    let mut acronym = String::new();
    for (index, ch) in chars.iter().enumerate() {
        if index > 0
            && ch.is_ascii_uppercase()
            && chars[index - 1].is_ascii_uppercase()
            && chars
                .get(index + 1)
                .is_some_and(|next| next.is_ascii_lowercase())
        {
            acronym.push('_');
        }
        acronym.push(*ch);
    }

    let mut cleaned = String::new();
    for ch in acronym.chars() {
        if ch.is_ascii_alphanumeric() {
            cleaned.push(ch);
        } else {
            cleaned.push('_');
        }
    }

    cleaned
        .split('_')
        .filter(|part| !part.is_empty())
        .map(str::to_string)
        .collect()
}

fn finish(parts: &[String], pascal: bool) -> String {
    let mut name = if pascal {
        parts
            .iter()
            .map(|part| {
                let mut chars = part.chars();
                let first = chars
                    .next()
                    .map(|ch| ch.to_ascii_uppercase())
                    .unwrap_or('_');
                format!("{first}{}", chars.as_str().to_ascii_lowercase())
            })
            .collect::<Vec<_>>()
            .join("")
    } else {
        parts
            .iter()
            .map(|part| part.to_ascii_lowercase())
            .collect::<Vec<_>>()
            .join("_")
    };

    if name.is_empty() {
        name = "_".to_string();
    }
    if name.chars().next().is_some_and(|ch| ch.is_ascii_digit()) {
        name = format!("_{name}");
    }
    if RESERVED.contains(&name.to_ascii_lowercase().as_str()) {
        name.push('_');
    }
    name
}

/// Stable ordering that does not depend on the host locale.
pub fn compare_identifiers(left: &str, right: &str) -> std::cmp::Ordering {
    left.cmp(right)
}

pub fn to_snake_case(raw: &str) -> String {
    finish(&words(raw), false)
}

pub fn to_pascal_case(raw: &str) -> String {
    finish(&words(raw), true)
}

pub fn to_upper_snake_case(raw: &str) -> String {
    to_snake_case(raw).to_ascii_uppercase()
}

pub fn table_type_name(table_name: &str) -> String {
    format!("{}Table", to_pascal_case(table_name))
}

pub fn enum_column_type_name(enum_name: &str) -> String {
    format!("{}Column", to_pascal_case(enum_name))
}

pub fn enum_package_name(enum_name: &str) -> String {
    format!("schema_enum_{}", to_snake_case(enum_name))
}

pub fn enum_value_function_name(enum_name: &str) -> String {
    format!("{}_value", to_snake_case(enum_name))
}

pub fn lt_string(value: &str) -> String {
    serde_json::to_string(value).expect("a string always serialises")
}
