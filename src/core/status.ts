export type PrStatus =
  | "merged"
  | "closed"
  | "draft"
  | "stale"
  | "blocked"
  | "ready";

export interface StatusResult {
  status: PrStatus;
  statusLine: string;
  nextAction: string;
  ageDays: number | null;
  idleDays: number | null;
}

export interface StatusOptions {
  now?: Date;
  staleDays?: number; // default 14
}

import type { PullRequest } from "./types.js";

const DAY = 24 * 60 * 60 * 1000;

function daysBetween(a: string | null, b: Date): number | null {
  if (!a) return null;
  const t = Date.parse(a);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((b.getTime() - t) / DAY));
}

export function classifyPr(pr: PullRequest, opts: StatusOptions = {}): StatusResult {
  const now = opts.now ?? new Date();
  const staleDays = opts.staleDays ?? 14;
  const ageDays = daysBetween(pr.createdAt, now);
  const idleDays = daysBetween(pr.updatedAt, now);
  const age = ageDays === null ? "?" : `${ageDays}d`;
  const idle = idleDays === null ? "?" : `${idleDays}d`;

  if (pr.state === "merged") {
    return { status: "merged", statusLine: `merged · ${age} old`, nextAction: "nothing — merged", ageDays, idleDays };
  }
  if (pr.state === "closed") {
    return { status: "closed", statusLine: `closed · ${age} old`, nextAction: "nothing — closed", ageDays, idleDays };
  }

  if (pr.isDraft) {
    return {
      status: "draft",
      statusLine: `draft · ${age} old · idle ${idle}`,
      nextAction: pr.reviewRequests.length > 0
        ? `finish draft and request review from @${pr.reviewRequests[0]}`
        : "finish draft and mark ready for review",
      ageDays, idleDays,
    };
  }

  const stale = idleDays !== null && idleDays >= staleDays;

  if (pr.detailAvailable === false) {
    return {
      status: "blocked",
      statusLine: `detail unavailable · idle ${idle}`,
      nextAction: "check CI status and review state (detail unavailable)",
      ageDays, idleDays,
    };
  }

  if (pr.mergeable === "CONFLICTING") {
    return {
      status: "blocked",
      statusLine: `blocked · conflicts with ${pr.baseRefName || "base"} · idle ${idle}`,
      nextAction: `rebase onto ${pr.baseRefName || "base"}`,
      ageDays, idleDays,
    };
  }
  if (pr.checksStatus === "FAILURE") {
    return {
      status: "blocked",
      statusLine: `blocked · checks failing · idle ${idle}`,
      nextAction: "fix failing checks",
      ageDays, idleDays,
    };
  }
  if (pr.reviewDecision === "CHANGES_REQUESTED") {
    return {
      status: "blocked",
      statusLine: `blocked · changes requested · idle ${idle}`,
      nextAction: "address review comments",
      ageDays, idleDays,
    };
  }
  if (pr.reviewDecision === "REVIEW_REQUIRED" || pr.reviewRequests.length > 0) {
    const who = pr.reviewRequests[0];
    return {
      status: "blocked",
      statusLine: `blocked · awaiting review · idle ${idle}`,
      nextAction: who ? `re-request review from @${who}` : "request review",
      ageDays, idleDays,
    };
  }
  if (stale) {
    return {
      status: "stale",
      statusLine: `stale · no activity for ${idle}`,
      nextAction: "ping reviewers or close if abandoned",
      ageDays, idleDays,
    };
  }
  if (pr.reviewDecision === "APPROVED" && pr.mergeable === "MERGEABLE" && pr.checksStatus !== "PENDING") {
    return {
      status: "ready",
      statusLine: `ready · approved · ${age} old`,
      nextAction: "merge",
      ageDays, idleDays,
    };
  }
  return {
    status: "blocked",
    statusLine: `blocked · checks ${pr.checksStatus ?? "unknown"} · idle ${idle}`,
    nextAction: "check CI status and review state",
    ageDays, idleDays,
  };
}

export function classifyAll(prs: PullRequest[], opts: StatusOptions = {}): StatusResult[] {
  return prs.map((p) => classifyPr(p, opts));
}

export type ForkStatus = "stale" | "active";

export interface ForkStatusResult {
  status: ForkStatus;
  statusLine: string;
  nextAction: string;
  idleDays: number | null;
}

export function classifyFork(fork: import("./types.js").Fork, opts: StatusOptions = {}): ForkStatusResult {
  const now = opts.now ?? new Date();
  const staleDays = opts.staleDays ?? 14;
  const idleDays = daysBetween(fork.updatedAt, now);
  const idle = idleDays === null ? "?" : `${idleDays}d`;
  if (idleDays !== null && idleDays >= staleDays) {
    return {
      status: "stale",
      statusLine: `stale fork · no activity for ${idle}`,
      nextAction: `review fork ${fork.name} — archive or delete if abandoned`,
      idleDays,
    };
  }
  return {
    status: "active",
    statusLine: `active · last activity ${idle} ago`,
    nextAction: "nothing — fork is active",
    idleDays,
  };
}

export function classifyForks(forks: import("./types.js").Fork[], opts: StatusOptions = {}): ForkStatusResult[] {
  return forks.map((f) => classifyFork(f, opts));
}
