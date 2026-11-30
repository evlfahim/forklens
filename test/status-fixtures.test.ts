import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { scan } from "../src/core/scanner.js";
import { classifyPr, classifyAll } from "../src/core/status.js";

const prs = readFileSync(new URL("./fixtures/prs.json", import.meta.url), "utf8");
const forks = readFileSync(new URL("./fixtures/forks.json", import.meta.url), "utf8");
const runner = async (args: string[]) => (args[0] === "repo" ? "owner/repo" : args[0] === "api" ? forks : prs);

describe("status engine on fixture data", () => {
  it("classifies every fixture PR with a one-line status and next action", async () => {
    const result = await scan({ now: new Date("2026-11-30T00:00:00Z") }, runner);
    const statuses = classifyAll(result.prs, { now: new Date("2026-11-30T00:00:00Z") });
    expect(statuses).toHaveLength(2);
    for (const s of statuses) {
      expect(s.statusLine.length).toBeGreaterThan(0);
      expect(s.nextAction.length).toBeGreaterThan(0);
      expect(s.ageDays).not.toBeNull();
      expect(s.idleDays).not.toBeNull();
    }
    // fixture PR 1: approved, mergeable, checks success, idle 1d -> ready
    expect(statuses[0].status).toBe("ready");
    expect(statuses[0].nextAction).toBe("merge");
    // fixture PR 2: draft -> draft
    expect(statuses[1].status).toBe("draft");
    expect(statuses[1].nextAction).toContain("@carol");
  });

  it("handles invalid dates without crashing", () => {
    const r = classifyPr({
      number: 9, title: "t", url: "", state: "open", isDraft: false, isBlocked: false,
      reviewDecision: "APPROVED", mergeable: "MERGEABLE", checksStatus: "SUCCESS",
      author: "a", headRefName: "h", baseRefName: "main",
      createdAt: "not-a-date", updatedAt: null, comments: 0, reviewRequests: [], detailAvailable: true,
    }, { now: new Date("2026-11-30T00:00:00Z") });
    expect(r.ageDays).toBeNull();
    expect(r.idleDays).toBeNull();
    expect(r.statusLine).toContain("?");
  });

  it("stale check uses configurable threshold", () => {
    const pr = {
      number: 1, title: "t", url: "", state: "open" as const, isDraft: false, isBlocked: false,
      reviewDecision: "APPROVED" as const, mergeable: "MERGEABLE" as const, checksStatus: "SUCCESS" as const,
      author: "a", headRefName: "h", baseRefName: "main",
      createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-11-10T00:00:00Z", comments: 0, reviewRequests: [], detailAvailable: true,
    };
    const now = new Date("2026-11-30T00:00:00Z");
    expect(classifyPr(pr, { now, staleDays: 7 }).status).toBe("stale");
    expect(classifyPr(pr, { now, staleDays: 30 }).status).toBe("ready");
  });

  it("pending checks block ready state", () => {
    const r = classifyPr({
      number: 1, title: "t", url: "", state: "open", isDraft: false, isBlocked: false,
      reviewDecision: "APPROVED", mergeable: "MERGEABLE", checksStatus: "PENDING",
      author: "a", headRefName: "h", baseRefName: "main",
      createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-29T00:00:00Z", comments: 0, reviewRequests: [], detailAvailable: true,
    }, { now: new Date("2026-11-30T00:00:00Z") });
    expect(r.status).toBe("blocked");
  });
});
