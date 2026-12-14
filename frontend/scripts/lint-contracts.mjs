// Lints the four OpenAPI contracts with Redocly. Exits non-zero on any error.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { SERVICES, contractPath, frontendRoot } from "./contracts.mjs";

const redocly = resolve(frontendRoot, "node_modules", "@redocly", "cli", "bin", "cli.js");
const files = SERVICES.map(contractPath);

const result = spawnSync(process.execPath, [redocly, "lint", ...files], { stdio: "inherit" });
process.exit(result.status ?? 1);
