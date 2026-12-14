// Generates API types (openapi-typescript) and the build-time fixture modules.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { SERVICES, contractPath, frontendRoot, generatedApiDir } from "./contracts.mjs";

const otsCli = resolve(frontendRoot, "node_modules", "openapi-typescript", "bin", "cli.js");
const loader = resolve(frontendRoot, "scripts", "load-fixtures.mjs");

mkdirSync(generatedApiDir, { recursive: true });

for (const service of SERVICES) {
  execFileSync(
    process.execPath,
    [otsCli, contractPath(service), "-o", resolve(generatedApiDir, `${service}.ts`)],
    { stdio: "inherit" },
  );
}

execFileSync(process.execPath, [loader], { stdio: "inherit" });
