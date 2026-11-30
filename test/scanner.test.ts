import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { scan } from "../src/core/scanner.js";

const prs = readFileSync(new URL("./fixtures/prs.json", import.meta.url), "utf8");
const forks = readFileSync(new URL("./fixtures/forks.json", import.meta.url), "utf8");

const runner = async (args: string[]) => {
  if (args[0] === "repo" && args[1] === "view") return "owner/repo";
  if (args[0] === "api") return forks;
  if (args[0] === "pr") return prs;
  throw new Error("unexpected args: " + args.join(" "));
};

describe("scan", () => {
  it("normalizes forks and PRs", async () => {
    const result = await scan({ now: new Date("2026-11-30T00:00:00Z") }, runner);
    expect(result.errors).toEqual([]);
    expect(result.forks).toHaveLength(1);
    expect(result.forks[0].owner).toBe("alice");
    expect(result.prs).toHaveLength(2);
    expect(result.prs[0].state).toBe("open");
    expect(result.prs[0].checksStatus).toBe("SUCCESS");
    expect(result.prs[0].isBlocked).toBe(false);
    expect(result.prs[1].isDraft).toBe(true);
    expect(result.prs[1].isBlocked).toBe(true);
    expect(result.prs[1].reviewRequests).toEqual(["carol"]);
    expect(result.scannedAt).toBe("2026-11-30T00:00:00.000Z");
  });

  it("fails soft on runner errors", async () => {
    const result = await scan({}, async () => { throw new Error("gh missing"); });
    expect(result.forks).toEqual([]);
    expect(result.prs).toEqual([]);
    expect(result.errors).toHaveLength(2);
  });
});
