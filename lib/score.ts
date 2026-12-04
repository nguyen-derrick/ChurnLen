import {
  FACTORS,
  type Account,
  type Bucket,
  type Driver,
  type FactorId,
  type ScoredAccount,
  type Thresholds,
  type Weights,
} from "./types";

/**
 * Transparent weighted scoring. Every factor maps to a 0-100 subscore with a
 * visible formula; the final score is the weight-normalized blend. No model
 * file, no black box — a CS lead should be able to re-derive any score with
 * a calculator, because that is what makes the number arguable and therefore
 * trusted.
 */

const clamp = (x: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, x));

// ---------------------------------------------------------------------------
// Subscores (each 0-100, higher = healthier)
// ---------------------------------------------------------------------------

/** Logins per seat over 30 days; ~8/seat/month is fully healthy. Blended with feature adoption. */
export function usageScore(a: Account): number {
  const perSeat = a.seats > 0 ? a.logins30 / a.seats : 0;
  const loginsN = clamp((perSeat / 8) * 100);
  return Math.round(0.55 * loginsN + 0.45 * clamp(a.featureAdoptionPct));
}

/** NPS response (0-10) with a tenure cushion: long-tenured accounts are stickier. */
export function engagementScore(a: Account): number {
  const npsN = clamp((a.nps / 10) * 100);
  const tenureN = clamp((a.tenureMonths / 24) * 100);
  return Math.round(0.7 * npsN + 0.3 * tenureN);
}

/** Payment failures in the last 90 days dominate billing health. */
export function billingScore(a: Account): number {
  const table = [100, 55, 25, 8];
  return table[Math.min(a.paymentFailures, 3)];
}

/** Ticket volume normalized by seats: 1 ticket per 2 seats per quarter is neutral. */
export function supportScore(a: Account): number {
  const rate = a.seats > 0 ? a.tickets90 / a.seats : a.tickets90;
  return Math.round(clamp(100 - rate * 160));
}

/** Days since last QBR: full credit under 45 days, zero by 240. */
export function relationshipScore(a: Account): number {
  if (a.lastQbrDays <= 45) return 100;
  return Math.round(clamp(100 - ((a.lastQbrDays - 45) * 100) / 195));
}

export function subscores(a: Account): Record<FactorId, number> {
  return {
    usage: usageScore(a),
    engagement: engagementScore(a),
    billing: billingScore(a),
    support: supportScore(a),
    relationship: relationshipScore(a),
  };
}

// ---------------------------------------------------------------------------
// Composite score, buckets, drivers
// ---------------------------------------------------------------------------

export function compositeScore(
  subs: Record<FactorId, number>,
  weights: Weights
): number {
  const totalWeight = Object.values(weights).reduce((s, w) => s + w, 0);
  if (totalWeight <= 0) return 0;
  let acc = 0;
  for (const f of FACTORS) acc += subs[f.id] * weights[f.id];
  return Math.round(acc / totalWeight);
}

export function bucketFor(score: number, t: Thresholds): Bucket {
  if (score >= t.healthy) return "Healthy";
  if (score < t.risk) return "At Risk";
  return "Watch";
}

function driverText(a: Account, factor: FactorId, sub: number): string {
  switch (factor) {
    case "usage": {
      const perSeat = a.seats > 0 ? (a.logins30 / a.seats).toFixed(1) : "0";
      return sub < 55
        ? `Usage is thin: ${perSeat} logins/seat in 30 days, ${a.featureAdoptionPct}% feature adoption`
        : `Usage holding up: ${perSeat} logins/seat, ${a.featureAdoptionPct}% adoption`;
    }
    case "engagement":
      return a.nps <= 6
        ? `NPS ${a.nps} — ${a.nps <= 4 ? "detractor" : "passive"} at ${a.tenureMonths} months tenure`
        : `NPS ${a.nps} with ${a.tenureMonths} months tenure`;
    case "billing":
      return a.paymentFailures > 0
        ? `${a.paymentFailures} payment failure${a.paymentFailures > 1 ? "s" : ""} in the last 90 days`
        : `Billing clean for 90 days`;
    case "support":
      return a.tickets90 > 0
        ? `${a.tickets90} support tickets in 90 days across ${a.seats} seats`
        : `No support tickets in 90 days`;
    case "relationship":
      return a.lastQbrDays > 45
        ? `No QBR in ${a.lastQbrDays} days`
        : `QBR ${a.lastQbrDays} days ago`;
  }
}

/**
 * Top 3 drivers = the factors costing the most weighted points right now.
 * Penalty is in points of final score, so "billing −18.4" reads directly as
 * "fixing billing buys back up to 18 points".
 */
export function drivers(
  a: Account,
  subs: Record<FactorId, number>,
  weights: Weights
): Driver[] {
  const totalWeight = Object.values(weights).reduce((s, w) => s + w, 0) || 1;
  return FACTORS.map((f) => {
    const penalty = ((100 - subs[f.id]) * weights[f.id]) / totalWeight;
    return {
      factor: f.id,
      penalty: Math.round(penalty * 10) / 10,
      text: driverText(a, f.id, subs[f.id]),
      severity:
        penalty >= 10 ? ("high" as const) : penalty >= 4 ? ("medium" as const) : ("low" as const),
    };
  })
    .sort((x, y) => y.penalty - x.penalty)
    .slice(0, 3);
}

export function scoreAccount(
  a: Account,
  weights: Weights,
  thresholds: Thresholds
): ScoredAccount {
  const subs = subscores(a);
  const score = compositeScore(subs, weights);
  return {
    ...a,
    score,
    bucket: bucketFor(score, thresholds),
    subscores: subs,
    drivers: drivers(a, subs, weights),
  };
}

export function scoreBook(
  accounts: Account[],
  weights: Weights,
  thresholds: Thresholds
): ScoredAccount[] {
  return accounts.map((a) => scoreAccount(a, weights, thresholds));
}

// ---------------------------------------------------------------------------
// Book-level aggregates
// ---------------------------------------------------------------------------

export interface BookSummary {
  totalMrr: number;
  atRiskMrr: number;
  watchMrr: number;
  counts: Record<Bucket, number>;
  /** 12 weekly points of MRR sitting under the risk threshold, oldest first */
  trend: { week: string; atRiskMrr: number }[];
  /**
   * Score histogram in 10-point bins.
   *
   * `total` is what the chart draws. The per-bucket counts are kept for the
   * table view only: coloring the bars by bucket would encode the x-axis a
   * second time, since the bucket is derived from the score the axis already
   * shows - and it would do it with the one hue pair (green/red) that is
   * indistinguishable under red/green color blindness. The chart marks the
   * thresholds instead, which are adjustable and therefore worth seeing.
   */
  histogram: {
    bin: string;
    from: number;
    total: number;
    Healthy: number;
    Watch: number;
    "At Risk": number;
  }[];
}

export function summarize(
  scored: ScoredAccount[],
  thresholds: Thresholds
): BookSummary {
  const counts: Record<Bucket, number> = { Healthy: 0, Watch: 0, "At Risk": 0 };
  let totalMrr = 0;
  let atRiskMrr = 0;
  let watchMrr = 0;

  for (const a of scored) {
    counts[a.bucket]++;
    totalMrr += a.mrr;
    if (a.bucket === "At Risk") atRiskMrr += a.mrr;
    if (a.bucket === "Watch") watchMrr += a.mrr;
  }

  const weeks = 12;
  const trend: BookSummary["trend"] = [];
  for (let w = 0; w < weeks; w++) {
    let sum = 0;
    for (const a of scored) {
      const hist = a.history;
      const s = hist && hist.length === weeks ? hist[w] : a.score;
      if (s < thresholds.risk) sum += a.mrr;
    }
    trend.push({ week: w === weeks - 1 ? "now" : `-${weeks - 1 - w}w`, atRiskMrr: sum });
  }

  const histogram: BookSummary["histogram"] = [];
  for (let from = 0; from < 100; from += 10) {
    const inBin = scored.filter((a) => a.score >= from && (from === 90 ? a.score <= 100 : a.score < from + 10));
    histogram.push({
      bin: `${from}`,
      from,
      total: inBin.length,
      Healthy: inBin.filter((a) => a.bucket === "Healthy").length,
      Watch: inBin.filter((a) => a.bucket === "Watch").length,
      "At Risk": inBin.filter((a) => a.bucket === "At Risk").length,
    });
  }

  return { totalMrr, atRiskMrr, watchMrr, counts, trend, histogram };
}

// ---------------------------------------------------------------------------
// Playbooks (one obvious next action per bucket, specialized by top driver)
// ---------------------------------------------------------------------------

export function playbook(a: ScoredAccount): string {
  if (a.bucket === "Healthy") return "No intervention needed. Candidate for expansion or reference call.";
  const top = a.drivers[0]?.factor;
  switch (top) {
    case "billing":
      return "Billing outreach today: fix the payment method before the next cycle, then confirm in writing.";
    case "relationship":
      return "Book a QBR this week; bring a usage recap and one unshipped-value item to re-anchor the renewal.";
    case "usage":
      return "Run an adoption play: identify the blocked workflow, schedule enablement with the power user.";
    case "support":
      return "Escalation review: read the last 5 tickets, call the account owner with a remediation plan.";
    case "engagement":
      return "Exec sponsor touch: detractor NPS needs a listening call from someone senior, not a survey follow-up.";
    default:
      return "Review account with the CSM this week.";
  }
}
