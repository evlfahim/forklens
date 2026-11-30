// Ensure the forklens core is built. The extension depends on the core via file:..,
// which requires dist/core/index.js to exist. Build it if missing.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const entry = path.join(root, "dist", "core", "index.js");

if (existsSync(entry)) {
  console.log("forklens core: dist/core/index.js present");
  process.exit(0);
}
console.log("forklens core: dist missing, building at", root);
const r = spawnSync("npm", ["run", "build"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
if (r.status !== 0 || !existsSync(entry)) {
  console.warn("forklens core: build failed or dist still missing; the extension will retry at runtime");
  // Do not fail install — runtime fallback handles it.
  process.exit(0);
}
console.log("forklens core: built");
