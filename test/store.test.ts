import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { loadStore, saveStore, recordScan, getLatest, getHistory, defaultStorePath } from "../src/core/store.js";
import type { ScanResult } from "../src/core/types.js";

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "forklens-store-"));
  file = path.join(dir, "store.json");
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

function makeScan(n: number): ScanResult {
  return {
    scannedAt: new Date(2026, 0, n).toISOString(),
    forks: [],
    prs: [{
      number: 1, title: "t", url: "", state: "open", isDraft: false, isBlocked: false,
      reviewDecision: null, mergeable: null, checksStatus: null, author: "a",
      headRefName: "h", baseRefName: "main", createdAt: null, updatedAt: null,
      comments: 0, reviewRequests: [], detailAvailable: true,
    }],
    errors: [],
  };
}

describe("store", () => {
  it("returns empty store when file missing", async () => {
    const s = await loadStore(file);
    expect(s.scans).toEqual([]);
  });

  it("records scans and returns latest", async () => {
    await recordScan(file, makeScan(1));
    await recordScan(file, makeScan(2));
    const latest = await getLatest(file);
    expect(latest?.scannedAt).toBe(makeScan(2).scannedAt);
  });

  it("caps history at maxScans", async () => {
    for (let i = 1; i <= 5; i++) await recordScan(file, makeScan(i), undefined, { maxScans: 3 });
    const history = await getHistory(file, 10);
    expect(history).toHaveLength(3);
    expect(history[0].scannedAt).toBe(makeScan(3).scannedAt);
  });

  it("persists statuses keyed by PR number", async () => {
    const statuses = { 1: { status: "ready" as const, statusLine: "ready", nextAction: "merge", ageDays: 1, idleDays: 0 } };
    await recordScan(file, makeScan(1), statuses);
    const latest = await getLatest(file);
    expect(latest?.statuses?.[1].nextAction).toBe("merge");
  });

  it("save/load round-trips", async () => {
    await saveStore(file, { version: 1, scans: [{ scannedAt: "x", forks: [], prs: [], errors: [] }] });
    const s = await loadStore(file);
    expect(s.scans[0].scannedAt).toBe("x");
  });

  it("defaultStorePath uses HOME", () => {
    expect(defaultStorePath("/tmp/x")).toBe(path.join("/tmp/x", ".forklens", "store.json"));
  });
});
