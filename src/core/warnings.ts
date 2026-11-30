import type { StoredScan } from "./store.js";

export const DEFAULT_STALE_HOURS = 24;

/**
 * Build fail-soft warnings for a stored scan: stale data, missing data, errors.
 * Never throws — always returns an array (possibly empty).
 */
export function computeWarnings(
  latest: StoredScan | null,
  opts: { now?: Date; staleHours?: number } = {}
): string[] {
  const warnings: string[] = [];
  const now = opts.now ?? new Date();
  const staleHours = opts.staleHours ?? DEFAULT_STALE_HOURS;

  if (!latest) {
    warnings.push("No scan data yet — click “Scan now” to fetch forks and PRs.");
    return warnings;
  }

  const t = Date.parse(latest.scannedAt);
  if (Number.isNaN(t)) {
    warnings.push("Latest scan has an unreadable timestamp — data may be stale.");
  } else {
    const ageHours = (now.getTime() - t) / (60 * 60 * 1000);
    if (ageHours >= staleHours) {
      const days = Math.floor(ageHours / 24);
      const label = days >= 1 ? `${days}d` : `${Math.floor(ageHours)}h`;
      warnings.push(`Data is ${label} old — consider re-scanning.`);
    }
  }

  for (const e of latest.errors ?? []) {
    warnings.push(`Scan error: ${e}`);
  }

  return warnings;
}
