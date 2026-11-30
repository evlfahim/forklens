import { describe, it, expect } from "vitest";
import { scan } from "../src/core/scanner.js";

describe("scanner edge cases", () => {
  it("handles empty arrays", async () => {
    const r = await scan({}, async (args: string[]) => (args[0] === "repo" ? "owner/repo" : "[]"));
    expect(r.forks).toEqual([]);
    expect(r.prs).toEqual([]);
    expect(r.errors).toEqual([]);
  });

  it("captures malformed JSON as errors, not crashes", async () => {
    const r = await scan({}, async (args: string[]) => (args[0] === "repo" ? "owner/repo" : "not json"));
    expect(r.errors).toHaveLength(2);
    expect(r.forks).toEqual([]);
    expect(r.prs).toEqual([]);
  });

  it("normalizes checks: FAILURE wins over PENDING, SKIPPED counts as success", async () => {
    const runner = async (args: string[]) => {
      if (args[0] === "repo") return "owner/repo";
      if (args[0] === "api") return "[]";
      return JSON.stringify([
        { number: 1, title: "a", state: "OPEN", statusCheckRollup: [{ conclusion: "FAILURE" }, { conclusion: "PENDING" }], author: { login: "x" }, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-29T00:00:00Z" },
        { number: 2, title: "b", state: "OPEN", statusCheckRollup: [{ conclusion: "SKIPPED" }, { conclusion: "SUCCESS" }], author: { login: "x" }, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-29T00:00:00Z" },
        { number: 3, title: "c", state: "OPEN", statusCheckRollup: [{ conclusion: "PENDING" }], author: { login: "x" }, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-29T00:00:00Z" },
      ]);
    };
    const r = await scan({}, runner);
    expect(r.prs[0].checksStatus).toBe("FAILURE");
    expect(r.prs[1].checksStatus).toBe("SUCCESS");
    expect(r.prs[2].checksStatus).toBe("PENDING");
  });

  it("handles missing optional fields", async () => {
    const runner = async (args: string[]) => {
      if (args[0] === "repo") return "owner/repo";
      if (args[0] === "api") return JSON.stringify([{ name: "f" }]);
      return JSON.stringify([{ number: 7, title: "t", state: "MERGED" }]);
    };
    const r = await scan({}, runner);
    expect(r.forks[0].owner).toBe("");
    expect(r.prs[0].state).toBe("merged");
    expect(r.prs[0].reviewRequests).toEqual([]);
    expect(r.prs[0].checksStatus).toBe("NONE");
  });

  it("passes repo and limit args through", async () => {
    const seen: string[][] = [];
    const runner = async (args: string[]) => { seen.push(args); return args[0] === "repo" ? "owner/repo" : "[]"; };
    await scan({ repo: "owner/repo", limit: 5 }, runner);
    const prCall = seen.find((a) => a[0] === "pr")!;
    expect(prCall).toContain("--repo");
    expect(prCall).toContain("owner/repo");
    expect(prCall).toContain("5");
    const forkCall = seen.find((a) => a[0] === "api")!;
    expect(forkCall[1]).toContain("owner/repo");
    expect(forkCall[1]).toContain("per_page=5");
  });
});
