import { describe, expect, it } from "vitest";
import { generateBook } from "./generate";
import {
  billingScore,
  bucketFor,
  compositeScore,
  drivers,
  healthChange,
  nextStep,
  pointsLost,
  relationshipScore,
  riskChange,
  saveFirst,
  scoreAccount,
  scoreBook,
  shortReasons,
  subscores,
  summarize,
  supportScore,
  usageScore,
} from "./score";
import {
  DEFAULT_THRESHOLDS,
  DEFAULT_WEIGHTS,
  cleanThresholds,
  type Account,
} from "./types";
import { money } from "./format";

const account = (partial: Partial<Account>): Account => ({
  id: "T-1",
  name: "Test Account",
  tier: "Growth",
  mrr: 2000,
  seats: 20,
  tenureMonths: 18,
  logins30: 160,
  tickets90: 4,
  nps: 8,
  lastQbrDays: 30,
  paymentFailures: 0,
  featureAdoptionPct: 70,
  ...partial,
});

describe("subscores", () => {
  it("stay within 0-100 across extreme inputs", () => {
    const extremes = [
      account({ logins30: 0, featureAdoptionPct: 0, nps: 0, tenureMonths: 0, tickets90: 500, lastQbrDays: 900, paymentFailures: 9 }),
      account({ logins30: 99999, featureAdoptionPct: 100, nps: 10, tenureMonths: 120, tickets90: 0, lastQbrDays: 0 }),
      account({ seats: 0 }),
    ];
    for (const a of extremes) {
      for (const v of Object.values(subscores(a))) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });

  it("healthy usage beats dormant usage", () => {
    expect(usageScore(account({}))).toBeGreaterThan(
      usageScore(account({ logins30: 6, featureAdoptionPct: 15 }))
    );
  });

  it("billing table matches the documented steps", () => {
    expect(billingScore(account({ paymentFailures: 0 }))).toBe(100);
    expect(billingScore(account({ paymentFailures: 1 }))).toBe(55);
    expect(billingScore(account({ paymentFailures: 2 }))).toBe(25);
    expect(billingScore(account({ paymentFailures: 7 }))).toBe(8);
  });

  it("relationship gives full credit inside 45 days and zero by 240", () => {
    expect(relationshipScore(account({ lastQbrDays: 10 }))).toBe(100);
    expect(relationshipScore(account({ lastQbrDays: 45 }))).toBe(100);
    expect(relationshipScore(account({ lastQbrDays: 240 }))).toBe(0);
  });

  it("support normalizes by seats: same tickets hurt small accounts more", () => {
    const small = supportScore(account({ seats: 5, tickets90: 6 }));
    const large = supportScore(account({ seats: 200, tickets90: 6 }));
    expect(large).toBeGreaterThan(small);
  });
});

describe("compositeScore", () => {
  it("is a weight-normalized blend (all-100 subs give 100)", () => {
    const subs = { usage: 100, engagement: 100, billing: 100, support: 100, relationship: 100 };
    expect(compositeScore(subs, DEFAULT_WEIGHTS)).toBe(100);
  });

  it("responds to weight changes", () => {
    const subs = { usage: 0, engagement: 100, billing: 100, support: 100, relationship: 100 };
    const usageHeavy = compositeScore(subs, { ...DEFAULT_WEIGHTS, usage: 80 });
    const usageLight = compositeScore(subs, { ...DEFAULT_WEIGHTS, usage: 5 });
    expect(usageHeavy).toBeLessThan(usageLight);
  });

  it("handles all-zero weights without dividing by zero", () => {
    const subs = { usage: 50, engagement: 50, billing: 50, support: 50, relationship: 50 };
    expect(compositeScore(subs, { usage: 0, engagement: 0, billing: 0, support: 0, relationship: 0 })).toBe(0);
  });
});

describe("bucketFor", () => {
  it("applies thresholds with the documented edges", () => {
    expect(bucketFor(70, DEFAULT_THRESHOLDS)).toBe("Healthy");
    expect(bucketFor(69, DEFAULT_THRESHOLDS)).toBe("Watch");
    expect(bucketFor(40, DEFAULT_THRESHOLDS)).toBe("Watch");
    expect(bucketFor(39, DEFAULT_THRESHOLDS)).toBe("At Risk");
  });
});

describe("drivers", () => {
  it("returns the 3 costliest factors, sorted by weighted penalty", () => {
    const a = account({ paymentFailures: 3, lastQbrDays: 300, logins30: 4, featureAdoptionPct: 10 });
    const d = drivers(a, subscores(a), DEFAULT_WEIGHTS);
    expect(d).toHaveLength(3);
    expect(d[0].penalty).toBeGreaterThanOrEqual(d[1].penalty);
    expect(d[1].penalty).toBeGreaterThanOrEqual(d[2].penalty);
    // usage carries the biggest weight and is nearly dead: it must lead
    expect(d[0].factor).toBe("usage");
  });

  it("mentions the concrete stat in the text", () => {
    const a = account({ paymentFailures: 2, nps: 2, lastQbrDays: 200, logins30: 300, featureAdoptionPct: 95, tickets90: 0 });
    const d = drivers(a, subscores(a), DEFAULT_WEIGHTS);
    const texts = d.map((x) => x.text).join(" | ");
    expect(texts).toContain("2 declined payments");
  });
});

describe("generateBook", () => {
  it("is deterministic for a given seed", () => {
    const a = generateBook(42, 50);
    const b = generateBook(42, 50);
    expect(a).toEqual(b);
    expect(a).toHaveLength(50);
  });

  it("bakes in correlation: unhealthy scores cluster with payment failures", () => {
    const book = generateBook(7, 400);
    const scored = book.map((a) => scoreAccount(a, DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS));
    const failRate = (xs: typeof scored) =>
      xs.filter((a) => a.paymentFailures > 0).length / Math.max(1, xs.length);
    const risky = scored.filter((a) => a.score < 40);
    const healthy = scored.filter((a) => a.score >= 70);
    expect(risky.length).toBeGreaterThan(10); // the tail exists
    expect(healthy.length).toBeGreaterThan(100);
    expect(failRate(risky)).toBeGreaterThan(failRate(healthy) + 0.3);
  });

  it("produces every bucket out of the box (no empty demo states)", () => {
    const book = generateBook();
    const scored = book.map((a) => scoreAccount(a, DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS));
    const buckets = new Set(scored.map((a) => a.bucket));
    expect(buckets.has("Healthy")).toBe(true);
    expect(buckets.has("Watch")).toBe(true);
    expect(buckets.has("At Risk")).toBe(true);
  });
});

const sample = () => scoreBook(generateBook(), DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS);

describe("save these first", () => {
  it("opens on the three accounts shown on the portfolio card, with the same figures", () => {
    const rows = saveFirst(sample(), 3).map((a) => [
      a.name,
      money(a.mrr),
      Math.round(healthChange(a)!.pct),
      a.score,
    ]);
    expect(rows).toEqual([
      ["Halcyon Legal", "$28.0k", -18, 36],
      ["Veldt Robotics", "$18.5k", -12, 29],
      ["Vantage Realty", "$15.0k", -18, 23],
    ]);
  });

  it("holds only at-risk accounts, and adds up to the total on the page", () => {
    const scored = sample();
    const list = saveFirst(scored);
    expect(list.every((a) => a.bucket === "At Risk")).toBe(true);
    expect(list.reduce((s, a) => s + a.mrr, 0)).toBe(
      summarize(scored, DEFAULT_THRESHOLDS).atRiskMrr,
    );
  });

  it("writes the next step from the account's own problems", () => {
    const steps = saveFirst(sample(), 3).map(nextStep);
    expect(steps[0]).toMatch(/account review.*train their team/);
    expect(steps[1]).toMatch(/^Fix the declined payments, then train/);
    expect(steps[2]).toMatch(/^Fix the declined payments, then restart onboarding/);
  });

  it("gives a short reason that explains both halves of the next step", () => {
    expect(saveFirst(sample(), 3).map(shortReasons)).toEqual([
      { title: "Low product use", detail: "1.5 logins per seat a month", also: "no review in 247 days" },
      { title: "Low product use", detail: "0.9 logins per seat a month", also: "2 declined payments" },
      { title: "Low product use", detail: "1.6 logins per seat a month", also: "2 declined payments" },
    ]);
  });

  it("does not send a rescue call to a new customer who is happy", () => {
    const a = scoreAccount(
      account({ nps: 8, tenureMonths: 1, logins30: 0, featureAdoptionPct: 0, tickets90: 0 }),
      DEFAULT_WEIGHTS,
      DEFAULT_THRESHOLDS,
    );
    expect(nextStep(a)).toBe("Restart onboarding with their main users.");
  });
});

describe("12-week history", () => {
  it("ends on today's score and revenue at risk, whatever the weights", () => {
    const weights = { usage: 10, engagement: 10, billing: 60, support: 10, relationship: 10 };
    const scored = scoreBook(generateBook(), weights, DEFAULT_THRESHOLDS);
    for (const a of scored) expect(a.history!.at(-1)).toBe(a.score);
    const summary = summarize(scored, DEFAULT_THRESHOLDS);
    expect(summary.trend.at(-1)!.atRiskMrr).toBe(summary.atRiskMrr);
  });

  it("reports no change for accounts without a history", () => {
    const scored = scoreBook([account({})], DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS);
    expect(healthChange(scored[0])).toBeNull();
    expect(riskChange(summarize(scored, DEFAULT_THRESHOLDS))).toBeNull();
  });
});

describe("pointsLost", () => {
  it("adds up to the gap between a perfect score and the average", () => {
    const scored = sample();
    const lost = pointsLost(scored, DEFAULT_WEIGHTS).reduce((s, x) => s + x.points, 0);
    const average = scored.reduce((s, a) => s + a.score, 0) / scored.length;
    // Scores are rounded to whole points, so allow for that.
    expect(Math.abs(100 - average - lost)).toBeLessThan(0.5);
  });
});

describe("cleanThresholds", () => {
  it("keeps the lines in order and at least five points apart", () => {
    expect(cleanThresholds({ healthy: 7, risk: 40 })).toEqual({ healthy: 45, risk: 40 });
    expect(cleanThresholds({ healthy: 70, risk: 99 })).toEqual({ healthy: 95, risk: 90 });
    expect(cleanThresholds({ healthy: NaN, risk: NaN })).toEqual(DEFAULT_THRESHOLDS);
    expect(cleanThresholds(DEFAULT_THRESHOLDS)).toEqual(DEFAULT_THRESHOLDS);
  });
});
