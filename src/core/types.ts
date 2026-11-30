export interface Fork {
  name: string;
  owner: string;
  url: string;
  isDefault: boolean;
  updatedAt: string | null;
}

export interface PullRequest {
  number: number;
  title: string;
  url: string;
  state: "open" | "closed" | "merged";
  isDraft: boolean;
  isBlocked: boolean;
  reviewDecision: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED" | null;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN" | null;
  checksStatus: "SUCCESS" | "FAILURE" | "PENDING" | "NONE" | null;
  author: string;
  headRefName: string;
  baseRefName: string;
  createdAt: string | null;
  updatedAt: string | null;
  comments: number;
  reviewRequests: string[];
  detailAvailable: boolean;
}

export interface ScanResult {
  forks: Fork[];
  prs: PullRequest[];
  scannedAt: string;
  errors: string[];
}

export interface ScannerOptions {
  repo?: string;
  limit?: number;
  now?: Date;
}
