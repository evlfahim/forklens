import { describe, it, expect } from "vitest";
import { computeWarnings } from "../src/core/warnings.js";
import type { StoredScan } from "../src/core/store.js";

const base: StoredScan = { scannedAt: new Date().toISOString(), forks: [], prs: [], errors: [] };

describe("computeWarnings", () => {
  it("warns when no data", () => {
    expect(computeWarnings(null).length).toBeGreaterThan(0);
  });
  it("warns when data is stale", () => {
    const old = { ...base, scannedAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString() };
    expect(computeWarnings(old).some(w => w.includes("old"))).toBe(true);
  });
  it("no stale warning for fresh data", () => {
    expect(computeWarnings(base)).toEqual([]);
  });
  it("surfaces scan errors", () => {
    const e = { ...base, errors: ["prs: gh not found"] };
    expect(computeWarnings(e).some(w => w.includes("gh not found"))).toBe(true);
  });
  it("handles unreadable timestamp", () => {
    const e = { ...base, scannedAt: "not-a-date" };
    expect(computeWarnings(e).some(w => w.includes("timestamp"))).toBe(true);
  });
});
