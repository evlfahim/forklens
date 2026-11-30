import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { scan } from "../core/scanner.js";
import { classifyAll, classifyForks } from "../core/status.js";
import { loadStore, recordScan, getLatest, getHistory, defaultStorePath } from "../core/store.js";
import { computeWarnings } from "../core/warnings.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number(process.env.PORT ?? 4317);
const STORE_PATH = process.env.FORKLENS_STORE ?? defaultStorePath();
const REPO = process.env.FORKLENS_REPO;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function sendJson(res: any, status: number, body: any) {
  const data = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" });
  res.end(data);
}

async function handleApi(req: any, res: any, url: URL): Promise<boolean> {
  if (req.method === "GET" && url.pathname === "/api/data") {
    try {
      const latest = await getLatest(STORE_PATH);
      const store = await loadStore(STORE_PATH);
      const statuses = latest?.statuses ?? {};
      const forkStatuses = latest?.forkStatuses ?? [];
      const warnings = computeWarnings(latest);
      sendJson(res, 200, { latest, statuses, forkStatuses, historyCount: store.scans.length, storePath: STORE_PATH, warnings });
    } catch (e: any) {
      sendJson(res, 200, { latest: null, statuses: {}, historyCount: 0, storePath: STORE_PATH, warnings: [`Store unreadable: ${e?.message ?? String(e)}`] });
    }
    return true;
  }
  if (req.method === "GET" && url.pathname === "/api/history") {
    try {
      const history = await getHistory(STORE_PATH, 20);
      sendJson(res, 200, { history });
    } catch (e: any) {
      sendJson(res, 200, { history: [], error: e?.message ?? String(e) });
    }
    return true;
  }
  if (req.method === "POST" && url.pathname === "/api/scan") {
    try {
      const result = await scan(REPO ? { repo: REPO } : {});
      const statuses = classifyAll(result.prs);
      const statusMap: Record<number, any> = {};
      result.prs.forEach((p, i) => { statusMap[p.number] = statuses[i]; });
      const forkStatuses = classifyForks(result.forks);
      await recordScan(STORE_PATH, result, statusMap, {}, forkStatuses);
      const latest = { ...result, statuses: statusMap, forkStatuses };
      sendJson(res, 200, { latest, statuses: statusMap, forkStatuses, warnings: computeWarnings(latest) });
    } catch (e: any) {
      sendJson(res, 200, { error: e?.message ?? String(e), latest: null, statuses: {}, warnings: [`Scan failed: ${e?.message ?? String(e)}`] });
    }
    return true;
  }
  return false;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      if (await handleApi(req, res, url)) return;
      sendJson(res, 404, { error: "not found" });
      return;
    }
    // static
    let rel = url.pathname === "/" ? "/index.html" : url.pathname;
    const filePath = path.join(PUBLIC_DIR, rel);
    if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end(); return; }
    const data = await readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
  }
});

server.listen(PORT, () => {
  console.log(`ForkLens UI running at http://localhost:${PORT}`);
  console.log(`Store: ${STORE_PATH}`);
});
