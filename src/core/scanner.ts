import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Fork, PullRequest, ScanResult, ScannerOptions } from "./types.js";

const execFileAsync = promisify(execFile);

export type Runner = (args: string[]) => Promise<string>;

const defaultRunner: Runner = async (args) => {
  try {
    const { stdout } = await execFileAsync("gh", args, { maxBuffer: 32 * 1024 * 1024 });
    return stdout;
  } catch (e: any) {
    // gh is installed but unauthenticated (or missing): fall back to unauthenticated
    // curl against the GitHub REST API so scans still work in offline/CI sandboxes.
    if (args[0] === "api") {
      const { stdout } = await execFileAsync("curl", ["-sf", `https://api.github.com/${args[1]}`], { maxBuffer: 32 * 1024 * 1024 });
      return stdout;
    }
    if (args[0] === "repo" && args[1] === "view") {
      // repo view: derive from git remote
      try {
        const { stdout } = await execFileAsync("git", ["remote", "get-url", "origin"], { maxBuffer: 1024 * 1024 });
        const m = stdout.trim().match(/github\.com[/:]([^/]+)\/([^/.]+?)(?:\.git)?$/);
        if (m) return `${m[1]}/${m[2]}`;
      } catch {}
      throw e;
    }
    if (args[0] === "pr" && args.includes("--repo")) {
      const repo = args[args.indexOf("--repo") + 1];
      const limit = Number(args[args.indexOf("--limit") + 1] ?? 50);
      const { stdout } = await execFileAsync("curl", ["-sf", `https://api.github.com/repos/${repo}/pulls?state=all&per_page=${limit}&sort=updated&direction=desc`], { maxBuffer: 32 * 1024 * 1024 });
      const arr = JSON.parse(stdout);
      const out: any[] = [];
      for (const p of arr) {
        const base: any = {
          number: p.number, title: p.title, url: p.html_url, state: String(p.state).toUpperCase(),
          isDraft: !!p.draft, reviewDecision: null, mergeable: null, statusCheckRollup: null,
          author: { login: p.user?.login }, headRefName: p.head?.ref, baseRefName: p.base?.ref,
          createdAt: p.created_at, updatedAt: p.updated_at, comments: p.comments, reviewRequests: [],
          detailAvailable: false,
        };
        try {
          const detail = await fetchPrDetail(repo, p.number, p.head?.sha);
          if (detail) {
            base.reviewDecision = detail.reviewDecision;
            base.mergeable = detail.mergeable;
            base.statusCheckRollup = detail.checks;
            base.reviewRequests = detail.reviewRequests;
            base.detailAvailable = true;
          }
        } catch {}
        out.push(base);
      }
      return JSON.stringify(out);
    }
    throw e;
  }
};


async function curlJson(url: string): Promise<any> {
  const { stdout } = await execFileAsync("curl", ["-sf", url], { maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(stdout);
}

async function fetchPrDetail(repo: string, number: number, headSha?: string): Promise<{
  reviewDecision: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED" | null;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN" | null;
  checks: any[] | null;
  reviewRequests: string[];
} | null> {
  const pr = await curlJson(`https://api.github.com/repos/${repo}/pulls/${number}`);
  const requested = Array.isArray(pr.requested_reviewers) ? pr.requested_reviewers.map((r: any) => r.login).filter(Boolean) : [];
  let reviewDecision: any = null;
  try {
    const reviews = await curlJson(`https://api.github.com/repos/${repo}/pulls/${number}/reviews?per_page=100`);
    const latest = new Map<string, string>();
    for (const r of reviews) latest.set(r.user?.login ?? r.user?.login, r.state);
    const states = [...latest.values()];
    if (states.includes("CHANGES_REQUESTED")) reviewDecision = "CHANGES_REQUESTED";
    else if (states.includes("APPROVED")) reviewDecision = "APPROVED";
    else if (requested.length > 0) reviewDecision = "REVIEW_REQUIRED";
  } catch {}
  if (reviewDecision === null && requested.length > 0) reviewDecision = "REVIEW_REQUIRED";
  let mergeable: any = null;
  if (pr.mergeable === true) mergeable = "MERGEABLE";
  else if (pr.mergeable === false) mergeable = "CONFLICTING";
  else mergeable = "UNKNOWN";
  let checks: any[] | null = null;
  const sha = headSha ?? pr.head?.sha;
  if (sha) {
    try {
      const runs = await curlJson(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`);
      checks = (runs.check_runs ?? []).map((c: any) => ({ conclusion: (c.conclusion ?? c.status ?? "").toUpperCase() }));
    } catch {}
  }
  return { reviewDecision, mergeable, checks, reviewRequests: requested };
}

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
  const detailAvailable = raw.detailAvailable ?? true;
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
    detailAvailable,
  };
}

function normalizeFork(raw: any): Fork {
  return {
    name: raw.name ?? "",
    owner: raw.owner?.login ?? raw.owner ?? "",
    url: raw.url ?? raw.html_url ?? "",
    isDefault: !!raw.isDefault,
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
  };
}

async function currentRepo(runner: Runner): Promise<string | null> {
  try {
    const raw = await runner(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]);
    const name = raw.trim();
    return name || null;
  } catch {
    return null;
  }
}

export async function scan(opts: ScannerOptions = {}, runner: Runner = defaultRunner): Promise<ScanResult> {
  const errors: string[] = [];
  const limit = opts.limit ?? 50;
  const repoArgs = opts.repo ? ["--repo", opts.repo] : [];
  const forks: Fork[] = [];
  const prs: PullRequest[] = [];

  try {
    const repo = opts.repo ?? (await currentRepo(runner));
    if (!repo) {
      errors.push("forks: could not determine repository (pass repo or run inside a git repo)");
    } else {
      const raw = await runner(["api", `repos/${repo}/forks?per_page=${limit}`]);
      for (const f of parseJson<any[]>(raw)) forks.push(normalizeFork(f));
    }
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
