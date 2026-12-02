import { generateProject } from "@gntrees/method-chain";
import { sqlBuilderConfig, sqlBuilderProject } from "./sql-builder.project";
import { writeManifest } from "./generated-manifest";

await generateProject(sqlBuilderProject, sqlBuilderConfig);
writeManifest();
