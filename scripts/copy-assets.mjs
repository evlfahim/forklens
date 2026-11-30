import fs from "node:fs";
import path from "node:path";
const src = "src/ui/public";
const dst = "dist/ui/public";
fs.rmSync(dst, { recursive: true, force: true });
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.cpSync(src, dst, { recursive: true });
console.log("Copied static assets:", fs.readdirSync(dst).join(", "));
