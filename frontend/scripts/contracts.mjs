// Shared paths for the contract tooling. Run from frontend/ via npm scripts.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export const frontendRoot = resolve(here, "..");
export const repoRoot = resolve(frontendRoot, "..");
export const SERVICES = ["users", "delivery", "assistant", "gamification"];

export function contractPath(service) {
  return resolve(repoRoot, "services", service, "contract", "openapi.yaml");
}

export const generatedApiDir = resolve(frontendRoot, "src", "api", "generated");
export const fixturesPath = resolve(frontendRoot, "src", "api", "fixtures.generated.ts");
export const schemasPath = resolve(frontendRoot, "src", "api", "contract-schemas.generated.ts");
