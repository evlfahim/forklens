import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Fork, PullRequest, ScanResult, ScannerOptions } from "./types.js";

const execFileAsync = promisify(execFile);

export type Runner = (args: string[]) => Promise<string>;

const defaultRunner: Runner = async (args) => {
  const { stdout } = await execFileAsync("gh", args, { maxBuffer: 32 * 1024 * 1024 });
  return stdout;
};

function parseJson<T>(raw: string): T {
  return JSON.parse(raw) as T;
}

function normalizePr(raw: any): PullRequest {
  const checks = raw.statusCheckRollup;
  let checksStatus: PullRequest["checksStatus"] = "NONE";
  if (Array.isArray(checks) && checks.length > 0) {
    const states = checks.map((c: any) => (c.conclusion ?? c.state ?? "").toUpperCase());
    if (states.some((s: string) => ["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "NEUTRAL", "SKIPPED"].includes(s) && s !== "SKIPPED")) {
      checksStatus = "FAILURE";
    } else if (states.some((s: string) => ["PENDING", "QUEUED", "IN_PROGRESS", "EXPECTED", ""].includes(s))) {
      checksStatus = "PENDING";
    } else if (states.every((s: string) => ["SUCCESS", "NEUTRAL", "SKIPPED"].includes(s))) {
      checksStatus = "SUCCESS";
    } else {
      checksStatus = "FAILURE";
    }
  } else if (raw.statusCheckRollup === null || raw.statusCheckRollup === undefined) {
    checksStatus = "NONE";
  }
  const reviewDecision = raw.reviewDecision ?? null;
  const mergeable = raw.mergeable ?? null;
  const isBlocked =
    mergeable === "CONFLICTING" ||
    checksStatus === "FAILURE" ||
    reviewDecision === "CHANGES_REQUESTED" ||
    reviewDecision === "REVIEW_REQUIRED";
  return {
    number: raw.number,
    title: raw.title ?? "",
    url: raw.url ?? "",
    state: raw.state === "MERGED" ? "merged" : raw.state === "CLOSED" ? "closed" : "open",
    isDraft: !!raw.isDraft,
    isBlocked,
    reviewDecision,
    mergeable,
    checksStatus,
    author: raw.author?.login ?? raw.author ?? "",
    headRefName: raw.headRefName ?? "",
    baseRefName: raw.baseRefName ?? "",
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
    comments: raw.comments ?? 0,
    reviewRequests: Array.isArray(raw.reviewRequests)
      ? raw.reviewRequests.map((r: any) => r.login ?? r)
      : [],
  };
}

function normalizeFork(raw: any): Fork {
  return {
    name: raw.name ?? "",
    owner: raw.owner?.login ?? raw.owner ?? "",
    url: raw.url ?? "",
    isDefault: !!raw.isDefault,
    updatedAt: raw.updatedAt ?? null,
  };
}

export async function scan(opts: ScannerOptions = {}, runner: Runner = defaultRunner): Promise<ScanResult> {
  const errors: string[] = [];
  const limit = opts.limit ?? 50;
  const repoArgs = opts.repo ? ["--repo", opts.repo] : [];
  const forks: Fork[] = [];
  const prs: PullRequest[] = [];

  try {
    const raw = await runner(["repo", "forks", "--json", "name,owner,url,isDefault,updatedAt", "--limit", String(limit), ...repoArgs]);
    for (const f of parseJson<any[]>(raw)) forks.push(normalizeFork(f));
  } catch (e: any) {
    errors.push(`forks: ${e?.message ?? String(e)}`);
  }

  try {
    const raw = await runner(["pr", "list", "--state", "all", "--json", "number,title,url,state,isDraft,reviewDecision,mergeable,statusCheckRollup,author,headRefName,baseRefName,createdAt,updatedAt,comments,reviewRequests", "--limit", String(limit), ...repoArgs]);
    for (const p of parseJson<any[]>(raw)) prs.push(normalizePr(p));
  } catch (e: any) {
    errors.push(`prs: ${e?.message ?? String(e)}`);
  }

  return { forks, prs, scannedAt: (opts.now ?? new Date()).toISOString(), errors };
}
