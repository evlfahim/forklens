import { describe, it, expect } from "vitest";
import { classifyPr } from "../src/core/status.js";
import type { PullRequest } from "../src/core/types.js";

const now = new Date("2026-11-30T00:00:00Z");
const base: PullRequest = {
  number: 1, title: "t", url: "", state: "open", isDraft: false, isBlocked: false,
  reviewDecision: "APPROVED", mergeable: "MERGEABLE", checksStatus: "SUCCESS",
  author: "a", headRefName: "h", baseRefName: "main",
  createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-29T00:00:00Z",
  comments: 0, reviewRequests: [], detailAvailable: true,
};

describe("classifyPr", () => {
  it("ready", () => {
    const r = classifyPr(base, { now });
    expect(r.status).toBe("ready");
    expect(r.nextAction).toBe("merge");
  });
  it("draft", () => {
    const r = classifyPr({ ...base, isDraft: true, reviewRequests: ["carol"] }, { now });
    expect(r.status).toBe("draft");
    expect(r.nextAction).toContain("@carol");
  });
  it("conflicting", () => {
    const r = classifyPr({ ...base, mergeable: "CONFLICTING" }, { now });
    expect(r.status).toBe("blocked");
    expect(r.nextAction).toContain("rebase");
  });
  it("failing checks", () => {
    const r = classifyPr({ ...base, checksStatus: "FAILURE" }, { now });
    expect(r.nextAction).toBe("fix failing checks");
  });
  it("changes requested", () => {
    const r = classifyPr({ ...base, reviewDecision: "CHANGES_REQUESTED" }, { now });
    expect(r.nextAction).toBe("address review comments");
  });
  it("review required", () => {
    const r = classifyPr({ ...base, reviewDecision: "REVIEW_REQUIRED", reviewRequests: ["dave"] }, { now });
    expect(r.nextAction).toBe("re-request review from @dave");
  });
  it("stale", () => {
    const r = classifyPr({ ...base, updatedAt: "2026-11-01T00:00:00Z" }, { now, staleDays: 14 });
    expect(r.status).toBe("stale");
  });
  it("merged/closed", () => {
    expect(classifyPr({ ...base, state: "merged" }, { now }).status).toBe("merged");
    expect(classifyPr({ ...base, state: "closed" }, { now }).status).toBe("closed");
  });
});

describe("degraded detail", () => {
  it("clearly degrades when detail is unavailable", () => {
    const r = classifyPr({ ...base, detailAvailable: false, reviewDecision: null, mergeable: null, checksStatus: null }, { now });
    expect(r.statusLine).toContain("detail unavailable");
    expect(r.nextAction).toContain("detail unavailable");
  });
});
