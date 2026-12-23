import { plural } from "./format";
import {
  DEFAULT_WEIGHTS,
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
 * visible formula; the final score is the weight-normalized blend, so any
 * score can be worked out again with a calculator.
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

/** Ticket volume normalized by seats: about 1 ticket per 3 seats per quarter scores 50. */
export function supportScore(a: Account): number {
  const rate = a.seats > 0 ? a.tickets90 / a.seats : a.tickets90;
  return Math.round(clamp(100 - rate * 160));
}

/** Days since the last account review: full credit up to 45 days, zero by 240. */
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

const sumWeights = (weights: Weights) => Object.values(weights).reduce((s, w) => s + w, 0);

export function compositeScore(
  subs: Record<FactorId, number>,
  weights: Weights
): number {
  const totalWeight = sumWeights(weights);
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

/** One plain fragment per signal, with the figure behind it. */
function driverText(a: Account, factor: FactorId, sub: number): string {
  switch (factor) {
    case "usage": {
      const perSeat = a.seats > 0 ? (a.logins30 / a.seats).toFixed(1) : "0";
      const adoption = Math.round(a.featureAdoptionPct);
      return `${sub < 55 ? "Low product use" : "Room for more use"}: ${perSeat} logins per seat in 30 days, ${adoption}% of features used`;
    }
    case "engagement":
      return a.nps <= 6
        ? `Unhappy in the last survey: ${a.nps} out of 10`
        : `Survey score ${a.nps} out of 10, customer for ${plural(a.tenureMonths, "month")}`;
    case "billing":
      return a.paymentFailures > 0
        ? `${plural(a.paymentFailures, "declined payment")} in the last 90 days`
        : "No declined payments in 90 days";
    case "support":
      return a.tickets90 > 0
        ? `${plural(a.tickets90, "support ticket")} in 90 days across ${plural(a.seats, "seat")}`
        : "No support tickets in 90 days";
    case "relationship":
      return a.lastQbrDays > 45
        ? `No account review in ${a.lastQbrDays} days`
        : `Account review ${plural(a.lastQbrDays, "day")} ago`;
  }
}

/** The two costliest signals in a few words each, for a row that must be read fast. */
export function shortReasons(a: ScoredAccount): { title: string; detail: string; also: string | null } {
  const brief = (factor: FactorId): { title: string; detail: string } => {
    switch (factor) {
      case "usage":
        return {
          title: a.subscores.usage < 55 ? "Low product use" : "Room for more use",
          detail: `${(a.seats > 0 ? a.logins30 / a.seats : 0).toFixed(1)} logins per seat a month`,
        };
      case "engagement":
        return a.nps <= 6
          ? { title: "Unhappy customer", detail: `Survey score ${a.nps} out of 10` }
          : { title: "New customer", detail: `Joined ${plural(a.tenureMonths, "month")} ago` };
      case "billing":
        return { title: "Declined payments", detail: `${a.paymentFailures} in the last 90 days` };
      case "support":
        return { title: "Many support tickets", detail: `${a.tickets90} in the last 90 days` };
      case "relationship":
        return { title: "Overdue account review", detail: `Last one ${a.lastQbrDays} days ago` };
    }
  };
  const also: Record<FactorId, string> = {
    usage: a.subscores.usage < 55 ? "low product use" : "room for more use",
    engagement: a.nps <= 6 ? `survey score ${a.nps} out of 10` : "a new customer",
    billing: plural(a.paymentFailures, "declined payment"),
    support: plural(a.tickets90, "support ticket"),
    relationship: `no review in ${a.lastQbrDays} days`,
  };
  const [first, second] = a.drivers.filter((d) => d.penalty >= 1);
  if (!first) return { title: "No single cause", detail: "", also: null };
  return { ...brief(first.factor), also: second ? also[second.factor] : null };
}

/**
 * Top 3 drivers = the signals costing the most weighted points right now.
 * Penalty is in points of final score.
 */
export function drivers(
  a: Account,
  subs: Record<FactorId, number>,
  weights: Weights
): Driver[] {
  const totalWeight = sumWeights(weights) || 1;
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
  // Histories are stored under the default weights. Moving them by the same
  // amount as today's score keeps the last week equal to the score on screen.
  const shift = score - compositeScore(subs, DEFAULT_WEIGHTS);
  return {
    ...a,
    history: a.history?.map((s) => clamp(s + shift)),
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
// Totals across all accounts
// ---------------------------------------------------------------------------

export interface BookSummary {
  totalMrr: number;
  atRiskMrr: number;
  counts: Record<Bucket, number>;
  /** Whether any account has a weekly history. Imported files do not. */
  hasHistory: boolean;
  /** 12 weekly points of revenue sitting under the risk line, oldest first */
  trend: { week: string; atRiskMrr: number }[];
}

export function summarize(
  scored: ScoredAccount[],
  thresholds: Thresholds
): BookSummary {
  const counts: Record<Bucket, number> = { Healthy: 0, Watch: 0, "At Risk": 0 };
  let totalMrr = 0;
  let atRiskMrr = 0;

  for (const a of scored) {
    counts[a.bucket]++;
    totalMrr += a.mrr;
    if (a.bucket === "At Risk") atRiskMrr += a.mrr;
  }

  const weeks = 12;
  const trend: BookSummary["trend"] = [];
  for (let w = 0; w < weeks; w++) {
    let sum = 0;
    for (const a of scored) {
      const s = a.history?.length === weeks ? a.history[w] : a.score;
      if (s < thresholds.risk) sum += a.mrr;
    }
    trend.push({ week: w === weeks - 1 ? "Now" : `Week ${w + 1}`, atRiskMrr: sum });
  }

  const hasHistory = scored.some((a) => a.history?.length === weeks);
  return { totalMrr, atRiskMrr, counts, hasHistory, trend };
}

/** Change in revenue at risk over the 12 weeks, or null when it is unknown. */
export function riskChange(summary: BookSummary): number | null {
  const first = summary.trend[0]?.atRiskMrr ?? 0;
  if (!summary.hasHistory || first <= 0) return null;
  return ((summary.trend[summary.trend.length - 1].atRiskMrr - first) / first) * 100;
}

/** Average health points each signal is costing a group of accounts. */
export function pointsLost(
  accounts: ScoredAccount[],
  weights: Weights
): { factor: FactorId; label: string; points: number }[] {
  const totalWeight = sumWeights(weights);
  if (accounts.length === 0 || totalWeight <= 0) return [];
  return FACTORS.map((f) => ({
    factor: f.id,
    label: f.label,
    points:
      accounts.reduce((s, a) => s + (100 - a.subscores[f.id]) * weights[f.id], 0) /
      totalWeight /
      accounts.length,
  })).sort((x, y) => y.points - x.points);
}

// ---------------------------------------------------------------------------
// Who to save first, and what to do
// ---------------------------------------------------------------------------

/** At-risk accounts, largest monthly revenue first: the order to work in. */
export function saveFirst(scored: ScoredAccount[], limit = Infinity): ScoredAccount[] {
  return scored
    .filter((a) => a.bucket === "At Risk")
    .sort((a, b) => b.mrr - a.mrr)
    .slice(0, limit);
}

export interface HealthChange {
  from: number;
  to: number;
  pct: number;
}

/** Change in health over the 12 weeks, or null when there is no history. */
export function healthChange(a: Pick<ScoredAccount, "history">): HealthChange | null {
  const h = a.history;
  if (!h || h.length < 2 || h[0] <= 0) return null;
  const from = h[0];
  const to = h[h.length - 1];
  return { from, to, pct: ((to - from) / from) * 100 };
}

/**
 * The next step, written from the account's own two costliest signals. The
 * quickest fix goes first (a card, a call), then the one that takes longer.
 */
export function nextStep(a: ScoredAccount): string {
  if (a.bucket === "Healthy") {
    return "Nothing to fix. Ask about adding seats or giving a reference.";
  }

  const act: Record<FactorId, { order: number; text: string }> = {
    billing: { order: 0, text: `fix the declined payment${a.paymentFailures === 1 ? "" : "s"}` },
    support: { order: 1, text: "call with a plan for their open tickets" },
    engagement: { order: 2, text: "have a senior person call to hear what is wrong" },
    relationship: { order: 3, text: "book an account review this week" },
    usage: {
      order: 4,
      text:
        a.tenureMonths < 12
          ? "restart onboarding with their main users"
          : "train their team on unused features",
    },
  };
  const steps = a.drivers
    .slice(0, 2)
    // Satisfaction also counts tenure: a new, happy customer needs no rescue call.
    .filter((d) => d.penalty > 0 && (d.factor !== "engagement" || a.nps <= 6))
    .map((d) => act[d.factor])
    .sort((x, y) => x.order - y.order)
    .map((s) => s.text);
  if (steps.length === 0) return "Check in with the account this week.";
  const joined = steps.join(", then ");
  return `${joined[0].toUpperCase()}${joined.slice(1)}.`;
}
