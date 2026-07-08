export type PlanTier = "Starter" | "Growth" | "Enterprise";

export interface Account {
  id: string;
  name: string;
  tier: PlanTier;
  mrr: number;
  seats: number;
  tenureMonths: number;
  logins30: number;
  tickets90: number;
  /** Single NPS survey response, 0-10 */
  nps: number;
  lastQbrDays: number;
  paymentFailures: number; // last 90 days
  featureAdoptionPct: number; // 0-100
  /**
   * Modeled weekly composite-score history (12 weeks, oldest first) used for
   * the MRR-at-risk trend. Synthetic accounts generate it; CSV uploads get a
   * flat history derived from the current score.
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
  { id: "usage", label: "Usage", blurb: "Logins per seat and feature adoption" },
  { id: "engagement", label: "Engagement", blurb: "NPS and account tenure" },
  { id: "billing", label: "Billing health", blurb: "Payment failures in the last 90 days" },
  { id: "support", label: "Support signals", blurb: "Ticket volume relative to seats" },
  { id: "relationship", label: "Relationship recency", blurb: "Days since the last QBR" },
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
