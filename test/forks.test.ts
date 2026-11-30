import { describe, it, expect } from "vitest";
import { classifyFork, classifyForks } from "../src/core/status.js";
import type { Fork } from "../src/core/types.js";

const now = new Date("2026-11-30T00:00:00Z");
const fork = (updatedAt: string | null): Fork => ({ name: "fork", owner: "alice", url: "https://x", isDefault: false, updatedAt });

describe("classifyFork", () => {
  it("marks stale forks past threshold", () => {
    const r = classifyFork(fork("2026-11-01T00:00:00Z"), { now, staleDays: 14 });
    expect(r.status).toBe("stale");
    expect(r.statusLine).toContain("stale fork");
    expect(r.nextAction).toContain("archive or delete");
  });
  it("marks active forks", () => {
    const r = classifyFork(fork("2026-11-29T00:00:00Z"), { now, staleDays: 14 });
    expect(r.status).toBe("active");
    expect(r.nextAction).toContain("active");
  });
  it("handles missing updatedAt", () => {
    const r = classifyFork(fork(null), { now });
    expect(r.status).toBe("active");
    expect(r.idleDays).toBeNull();
  });
  it("classifyForks maps all", () => {
    const r = classifyForks([fork("2026-11-01T00:00:00Z"), fork("2026-11-29T00:00:00Z")], { now, staleDays: 14 });
    expect(r.map(x => x.status)).toEqual(["stale", "active"]);
  });
});
