export type PlanTier = "Starter" | "Growth" | "Enterprise";

export interface Account {
  id: string;
  name: string;
  tier: PlanTier;
  /** Monthly recurring revenue, in dollars */
  mrr: number;
  seats: number;
  tenureMonths: number;
  logins30: number;
  tickets90: number;
  /** Latest answer to "would you recommend us?", 0-10 (NPS) */
  nps: number;
  /** Days since the last account review (QBR) */
  lastQbrDays: number;
  paymentFailures: number; // last 90 days
  featureAdoptionPct: number; // 0-100
  /**
   * Weekly health scores under the default weights (12 weeks, oldest first).
   * Sample accounts have one. An imported file is a single snapshot, so
   * imported accounts have none and no change is reported for them.
   */
  history?: number[];
}

export type FactorId =
  | "usage"
  | "engagement"
  | "billing"
  | "support"
  | "relationship";

export const FACTORS: { id: FactorId; label: string; blurb: string }[] = [
  { id: "usage", label: "Product Use", blurb: "Logins per seat, and how many features they use" },
  { id: "engagement", label: "Satisfaction", blurb: "Latest survey score, and how long they have been a customer" },
  { id: "billing", label: "Payments", blurb: "Declined payments in the last 90 days" },
  { id: "support", label: "Support Tickets", blurb: "Tickets per seat in the last 90 days" },
  { id: "relationship", label: "Account Reviews", blurb: "Days since the last account review" },
];

export type Weights = Record<FactorId, number>;

export const DEFAULT_WEIGHTS: Weights = {
  usage: 30,
  engagement: 20,
  billing: 20,
  support: 15,
  relationship: 15,
};

export interface Thresholds {
  healthy: number; // score >= healthy → Healthy
  risk: number; // score < risk → At Risk; between → Watch
}

export const DEFAULT_THRESHOLDS: Thresholds = { healthy: 70, risk: 40 };

/** Keeps a real Watch band between the two lines, whatever was typed or saved. */
export function cleanThresholds(t: Thresholds): Thresholds {
  const whole = (n: number, fallback: number) =>
    Number.isFinite(n) ? Math.round(n) : fallback;
  const risk = Math.min(90, Math.max(5, whole(t.risk, DEFAULT_THRESHOLDS.risk)));
  const healthy = Math.min(
    95,
    Math.max(risk + 5, whole(t.healthy, DEFAULT_THRESHOLDS.healthy)),
  );
  return { healthy, risk };
}

export type Bucket = "Healthy" | "Watch" | "At Risk";

export interface Driver {
  factor: FactorId;
  /** Weighted points lost to this factor (weight × (100 − subscore) / 100) */
  penalty: number;
  text: string;
  severity: "high" | "medium" | "low";
}

export interface ScoredAccount extends Account {
  score: number;
  bucket: Bucket;
  subscores: Record<FactorId, number>;
  drivers: Driver[];
}
