import { promises as fs } from "node:fs";
import * as path from "node:path";
import type { ScanResult } from "./types.js";
import type { StatusResult, ForkStatusResult } from "./status.js";

export interface StoredScan {
  scannedAt: string;
  forks: ScanResult["forks"];
  prs: ScanResult["prs"];
  errors: string[];
  statuses?: Record<number, StatusResult>; // keyed by PR number
  forkStatuses?: ForkStatusResult[]; // aligned with forks
}

export interface StoreData {
  version: 1;
  scans: StoredScan[];
}

export interface StoreOptions {
  maxScans?: number; // default 50
}

const DEFAULT_MAX_SCANS = 50;

function emptyStore(): StoreData {
  return { version: 1, scans: [] };
}

export async function loadStore(filePath: string): Promise<StoreData> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.scans)) return emptyStore();
    return { version: 1, scans: parsed.scans };
  } catch {
    return emptyStore();
  }
}

export async function saveStore(filePath: string, data: StoreData): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

export async function recordScan(
  filePath: string,
  scan: ScanResult,
  statuses?: Record<number, StatusResult>,
  opts: StoreOptions = {},
  forkStatuses?: ForkStatusResult[]
): Promise<StoreData> {
  const max = opts.maxScans ?? DEFAULT_MAX_SCANS;
  const store = await loadStore(filePath);
  const entry: StoredScan = {
    scannedAt: scan.scannedAt,
    forks: scan.forks,
    prs: scan.prs,
    errors: scan.errors,
    ...(statuses ? { statuses } : {}),
    ...(forkStatuses ? { forkStatuses } : {}),
  };
  store.scans.push(entry);
  if (store.scans.length > max) store.scans = store.scans.slice(store.scans.length - max);
  await saveStore(filePath, store);
  return store;
}

export async function getLatest(filePath: string): Promise<StoredScan | null> {
  const store = await loadStore(filePath);
  return store.scans[store.scans.length - 1] ?? null;
}

export async function getHistory(filePath: string, limit = 20): Promise<StoredScan[]> {
  const store = await loadStore(filePath);
  return store.scans.slice(-limit);
}

export function defaultStorePath(baseDir?: string): string {
  const home = baseDir ?? process.env.HOME ?? process.cwd();
  return path.join(home, ".forklens", "store.json");
}
