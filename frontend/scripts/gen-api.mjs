// V2: export docs/api/openapi.json from the FastAPI app, then generate src/api/v2/generated.ts.
// With --check, nothing is written: fails if either artifact is stale.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const spec = resolve(root, "..", "docs", "api", "openapi.json");
const out = resolve(root, "src", "api", "v2", "generated.ts");
const backend = resolve(root, "..", "backend");
const ots = resolve(root, "node_modules", "openapi-typescript", "bin", "cli.js");
const check = process.argv.includes("--check");
const norm = (s) => s.replace(/\r\n/g, "\n");

const exportSpec = (args) =>
  execFileSync("uv", ["run", "--python", "3.13", "python", "scripts/export_openapi.py", ...args], {
    cwd: backend,
    stdio: "inherit",
  });
const generate = (target) =>
  execFileSync(process.execPath, [ots, spec, "-o", target], { stdio: "inherit" });

try {
  if (!check) {
    exportSpec([]);
    generate(out);
  } else {
    exportSpec(["--check"]);
    const tmp = resolve(mkdtempSync(resolve(tmpdir(), "gen-api-")), "generated.ts");
    generate(tmp);
    if (!existsSync(out) || norm(readFileSync(out, "utf8")) !== norm(readFileSync(tmp, "utf8"))) {
      console.error("src/api/v2/generated.ts is stale; run npm run gen:api");
      process.exit(1);
    }
  }
} catch (e) {
  process.exit(typeof e.status === "number" ? e.status : 1);
}
