mod cmd_build;
mod cmd_parity;
mod cmd_playground;
mod cmd_schema;
mod lt;
mod pin;

use anyhow::Result;
use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(
    name = "sql-builder",
    about = "SQL builder tooling for the Lingua Tungga drizzle port"
)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Verify, or with `--write` record, the pinned `lt` compiler.
    Pin {
        /// Record the current compiler instead of verifying it.
        #[arg(long)]
        write: bool,
    },
    /// Emit the TypeScript, Python, and Go packages from the LT source.
    Build,
    /// DMMF import and LT schema codegen.
    Schema {
        #[command(subcommand)]
        command: cmd_schema::SchemaCommand,
    },
    /// Render the static playgrounds.
    Playground {
        #[command(subcommand)]
        command: cmd_playground::PlaygroundCommand,
    },
    /// Frozen-oracle parity gates.
    Parity {
        #[command(subcommand)]
        command: cmd_parity::ParityCommand,
    },
}

fn main() -> Result<()> {
    match Cli::parse().command {
        Command::Pin { write } => pin::run(write),
        Command::Build => cmd_build::run(),
        Command::Schema { command } => cmd_schema::run(command),
        Command::Playground { command } => cmd_playground::run(command),
        Command::Parity { command } => cmd_parity::run(command),
    }
}
