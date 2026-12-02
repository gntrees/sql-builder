//! `sql-builder playground ...`: static playgrounds for the ports.

use anyhow::Result;
use clap::{Args, Subcommand};

#[derive(Subcommand)]
pub enum PlaygroundCommand {
    /// Render the Prisma DMMF -> schema IR -> LT playground.
    Schema(SchemaArgs),
    /// Stage and run the drizzle port cases, then render the playground.
    Drizzle,
}

#[derive(Args)]
pub struct SchemaArgs {
    /// Rewrite the committed IR snapshots instead of comparing them.
    #[arg(long)]
    update: bool,
    /// Fail when the committed evidence file would change.
    #[arg(long)]
    check: bool,
}

pub fn run(command: PlaygroundCommand) -> Result<()> {
    match command {
        PlaygroundCommand::Schema(args) => {
            sql_builder_playground::schema_playground::run(args.update, args.check)
        }
        PlaygroundCommand::Drizzle => sql_builder_playground::drizzle_playground::run(),
    }
}
