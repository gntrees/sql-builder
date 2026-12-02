//! Schema IR, emit, and codegen for the drizzle port.

pub mod codegen;
pub mod dmmf;
pub mod emit;
pub mod naming;
pub mod types;

pub use codegen::{Options as CodegenOptions, run as run_codegen};
pub use dmmf::{BuildSchemaOptions, DmmfDocument, build_schema_ir};
pub use emit::{EmittedFile, emit_lt};
pub use types::{SCHEMA_IR_VERSION, SchemaBuildResult, SchemaIR, UnsupportedIR};
