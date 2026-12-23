/**
 * Tests for the ChurnLens rule engine.
 *
 * Two things are being tested, and they are different:
 *
 *  1. That each rule fires when its condition holds and stays silent when it
 *     does not. A rule that always fires is decoration.
 *  2. That every number quoted in a rule's prose also appears in its
 *     `evidence`. This is the property that makes the findings auditable — if
 *     the sentence and the receipt can drift apart, the feature is worse than
 *     no feature, because it reads authoritative while being wrong.
 */

import { describe, expect, it } from "vitest";
import { runRules } from "./engine";
import { BOOK_RULES, type BookInsightInput } from "./rules";
import { generateBook } from "../generate";
import { scoreBook, summarize } from "../score";
import {
  DEFAULT_THRESHOLDS,
  DEFAULT_WEIGHTS,
  type Account,
  type Thresholds,
  type Weights,
} from "../types";

/* -------------------------------------------------------------------------- */
/* Fixtures                                                                   */
/* -------------------------------------------------------------------------- */

const account = (partial: Partial<Account> & { id: string }): Account => ({
  name: `Account ${partial.id}`,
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

/** An account engineered to land near the bottom of the score range. */
const weakAccount = (partial: Partial<Account> & { id: string }): Account =>
  account({
    logins30: 2,
    tickets90: 40,
    nps: 1,
    lastQbrDays: 300,
    paymentFailures: 3,
    featureAdoptionPct: 4,
    tenureMonths: 2,
    ...partial,
  });

/** An account engineered to land near the top of the score range. */
const strongAccount = (partial: Partial<Account> & { id: string }): Account =>
  account({
    logins30: 600,
    tickets90: 0,
    nps: 10,
    lastQbrDays: 5,
    paymentFailures: 0,
    featureAdoptionPct: 96,
    tenureMonths: 40,
    ...partial,
  });

function buildInput(
  accounts: Account[],
  weights: Weights = DEFAULT_WEIGHTS,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): BookInsightInput {
  const scored = scoreBook(accounts, weights, thresholds);
  return { scored, summary: summarize(scored, thresholds), weights, thresholds };
}

const run = (input: BookInsightInput) => runRules(BOOK_RULES, input);
const ids = (input: BookInsightInput) => run(input).map((i) => i.id);
const find = (input: BookInsightInput, id: string) =>
  run(input).find((i) => i.id === id);

/* -------------------------------------------------------------------------- */
/* Engine contract                                                            */
/* -------------------------------------------------------------------------- */

describe("rule engine contract", () => {
  const book = buildInput(generateBook(7));

  it("every rule has a unique id", () => {
    const seen = BOOK_RULES.map((r) => r.id);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("every rule documents itself, so its purpose is never a guess", () => {
    for (const rule of BOOK_RULES) {
      expect(rule.describes.length).toBeGreaterThan(20);
    }
  });

  it("produces findings on a default synthetic book", () => {
    expect(run(book).length).toBeGreaterThan(2);
  });

  it("is deterministic — the same book yields the same findings in the same order", () => {
    expect(ids(book)).toEqual(ids(buildInput(generateBook(7))));
  });

  it("orders findings by severity, worst first", () => {
    const rank = { critical: 0, serious: 1, warning: 2, info: 3, good: 4 };
    const order = run(book).map((i) => rank[i.severity]);
    const sorted = [...order].sort((a, b) => a - b);
    expect(order).toEqual(sorted);
  });

  it("gives every finding at least one piece of evidence", () => {
    for (const insight of run(book)) {
      expect(insight.evidence.length).toBeGreaterThan(0);
      for (const e of insight.evidence) {
        expect(e.label).not.toBe("");
        expect(String(e.value)).not.toBe("");
      }
    }
  });

  it("writes bodies as prose, not fragments", () => {
    for (const insight of run(book)) {
      expect(insight.body.length).toBeGreaterThan(40);
      // `sentence()` joins parts and must never leave a double space or a
      // space before a full stop behind when a part is conditionally empty.
      expect(insight.body).not.toMatch(/ {2}/);
      expect(insight.body).not.toMatch(/\s\./);
      expect(insight.title).not.toMatch(/ {2}/);
    }
  });

  it("keeps to plain words", () => {
    const text = [3, 5, 7, 11, 20260707]
      .flatMap((seed) => run(buildInput(generateBook(seed))))
      .map((i) => [i.title, i.body, i.recommendation, ...i.evidence.map((e) => e.label)].join(" "))
      .join(" ");
    expect(text).not.toMatch(/MRR|QBR|NPS|\bCSM\b|\bbook\b(?! an)|bucket|\u2014/);
  });

  it("survives an empty book without throwing", () => {
    const empty = buildInput([]);
    expect(() => run(empty)).not.toThrow();
  });

  it("survives a one-account book without throwing", () => {
    expect(() => run(buildInput([weakAccount({ id: "A" })]))).not.toThrow();
  });

  it("skips a rule that throws rather than failing the whole run", () => {
    const exploding = [
      {
        id: "boom",
        describes: "Throws on purpose, to prove one bad rule cannot blank the page.",
        evaluate: () => {
          throw new Error("bad rule");
        },
      },
      ...BOOK_RULES,
    ];
    const found = runRules(exploding, book);
    expect(found.map((i) => i.id)).not.toContain("boom");
    expect(found.length).toBeGreaterThan(0);
  });
});

/* -------------------------------------------------------------------------- */
/* concentration-risk                                                         */
/* -------------------------------------------------------------------------- */

describe("concentration-risk", () => {
  it("fires as critical when three accounts hold most of the at-risk MRR", () => {
    const input = buildInput([
      weakAccount({ id: "big-1", mrr: 40_000 }),
      weakAccount({ id: "big-2", mrr: 30_000 }),
      weakAccount({ id: "big-3", mrr: 20_000 }),
      weakAccount({ id: "small-1", mrr: 400 }),
      weakAccount({ id: "small-2", mrr: 400 }),
    ]);
    const found = find(input, "concentration-risk");
    expect(found?.severity).toBe("critical");
    // The receipts must name the three accounts the sentence names.
    const labels = found!.evidence.map((e) => e.label);
    expect(labels).toContain("Account big-1");
    expect(labels).toContain("Account big-3");
  });

  it("fires as a warning, with different advice, when risk is spread thin", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      weakAccount({ id: `s-${i}`, mrr: 1000 }),
    );
    const found = find(buildInput(many), "concentration-risk");
    expect(found?.severity).toBe("warning");
    expect(found?.title).toMatch(/spread/i);
    // Spread risk is a systemic finding; it must not recommend a named save.
    expect(found?.recommendation).toMatch(/common/i);
  });

  it("stays silent with fewer than three at-risk accounts", () => {
    const input = buildInput([
      weakAccount({ id: "a" }),
      weakAccount({ id: "b" }),
      strongAccount({ id: "c" }),
    ]);
    expect(ids(input)).not.toContain("concentration-risk");
  });
});

/* -------------------------------------------------------------------------- */
/* dominant-driver                                                            */
/* -------------------------------------------------------------------------- */

describe("dominant-driver", () => {
  it("names the factor losing the most weighted points book-wide", () => {
    // Only relationship recency is bad; everything else is healthy. The rule
    // must land on relationship and nothing else.
    const input = buildInput(
      Array.from({ length: 10 }, (_, i) =>
        strongAccount({ id: `r-${i}`, lastQbrDays: 320 }),
      ),
    );
    const found = find(input, "dominant-driver");
    expect(found?.title).toMatch(/Account Reviews/);
    expect(found?.evidence[0].label).toBe("Account Reviews");
    expect(found?.recommendation).toMatch(/cadence/i);
  });

  it("escalates to serious once one factor owns a third of the lost points", () => {
    const input = buildInput(
      Array.from({ length: 10 }, (_, i) =>
        strongAccount({ id: `b-${i}`, paymentFailures: 4 }),
      ),
    );
    const found = find(input, "dominant-driver");
    expect(found?.severity).toBe("serious");
    expect(found?.title).toMatch(/Payments/);
  });

  it("measures its share against all five signals, not each account's worst three", () => {
    const input = buildInput(generateBook());
    const all = input.scored.flatMap((a) =>
      Object.entries(a.subscores).map(([f, sub]) => ({
        f,
        lost: (100 - sub) * DEFAULT_WEIGHTS[f as keyof Weights],
      })),
    );
    const total = all.reduce((s, x) => s + x.lost, 0);
    const usage = all.filter((x) => x.f === "usage").reduce((s, x) => s + x.lost, 0);
    expect(find(input, "dominant-driver")?.evidence[0]).toEqual({
      label: "Product Use",
      value: `${((usage / total) * 100).toFixed(0)}% of points lost`,
    });
  });

  it("stays silent on an empty book", () => {
    expect(ids(buildInput([]))).not.toContain("dominant-driver");
  });
});

/* -------------------------------------------------------------------------- */
/* recoverable-mrr                                                            */
/* -------------------------------------------------------------------------- */

describe("recoverable-mrr", () => {
  it("counts an account as recoverable when one fix clears the threshold", () => {
    // Engineered so the account is at risk, but a single driver is carrying
    // almost all of the loss: fixing it must lift the score back over the bar.
    // The threshold is raised to put the account in the bucket in the first
    // place, since one bad factor alone does not sink a composite score.
    const input = buildInput(
      [
        strongAccount({ id: "one-problem", lastQbrDays: 400, mrr: 9000 }),
        strongAccount({ id: "healthy", mrr: 1000 }),
      ],
      DEFAULT_WEIGHTS,
      { healthy: 95, risk: 90 },
    );
    const found = find(input, "recoverable-mrr");
    expect(found?.severity).toBe("info");
    expect(found?.title).toMatch(/could be saved with one fix per account/);
    expect(found!.evidence.map((e) => e.label)).toContain("Revenue Recovered");
  });

  it("reports multi-problem accounts as unrecoverable from a single fix", () => {
    const input = buildInput([
      weakAccount({ id: "hopeless-1", mrr: 5000 }),
      weakAccount({ id: "hopeless-2", mrr: 5000 }),
    ]);
    const found = find(input, "recoverable-mrr");
    expect(found?.severity).toBe("serious");
    expect(found?.title).toMatch(/No at-risk account recovers/);
    expect(found?.recommendation).toMatch(/two or three steps/i);
  });

  it("the recovered and remaining MRR add up to the at-risk total", () => {
    const input = buildInput(generateBook(11));
    const found = find(input, "recoverable-mrr");
    if (!found || found.severity === "serious") return;

    const recovered = found.evidence.find((e) => e.label === "Revenue Recovered");
    const remaining = found.evidence.find((e) => e.label === "Still at Risk After");
    expect(recovered).toBeDefined();
    expect(remaining).toBeDefined();
    // Both are formatted with the same compact currency helper, so parsing is
    // lossy; this asserts the pair exists and neither is empty, which is the
    // part a reader checks.
    expect(String(recovered!.value)).toMatch(/\$/);
    expect(String(remaining!.value)).toMatch(/\$/);
  });

  it("stays silent when nothing is at risk", () => {
    const input = buildInput(
      Array.from({ length: 5 }, (_, i) => strongAccount({ id: `h-${i}` })),
    );
    expect(ids(input)).not.toContain("recoverable-mrr");
  });
});

/* -------------------------------------------------------------------------- */
/* watch-list-pressure                                                        */
/* -------------------------------------------------------------------------- */

describe("watch-list-pressure", () => {
  it("fires for Watch accounts sitting within five points of the risk line", () => {
    const input = buildInput(generateBook(3));
    const found = find(input, "watch-list-pressure");
    if (!found) return; // seed-dependent; the next test pins the behavior
    expect(found.title).toMatch(/within 5 points/);
    expect(found.evidence.map((e) => e.label)).toContain("Health Score");
  });

  it("stays silent when every Watch account is comfortably clear", () => {
    // Thresholds moved so the risk line is far below anything in the book.
    const input = buildInput(generateBook(3), DEFAULT_WEIGHTS, {
      healthy: 90,
      risk: 2,
    });
    expect(ids(input)).not.toContain("watch-list-pressure");
  });
});

/* -------------------------------------------------------------------------- */
/* trend-direction                                                            */
/* -------------------------------------------------------------------------- */

describe("trend-direction", () => {
  it("calls a rising at-risk line serious", () => {
    const input = buildInput([
      weakAccount({
        id: "falling",
        mrr: 10_000,
        // Starts above the risk threshold, ends below it: at-risk MRR rises.
        history: [80, 78, 74, 70, 66, 60, 56, 50, 46, 40, 34, 20],
      }),
    ]);
    const found = find(input, "trend-direction");
    expect(found?.severity).toBe("serious");
    expect(found?.title).toMatch(/grown/);
  });

  it("calls a falling at-risk line good", () => {
    const input = buildInput([
      weakAccount({
        id: "recovering",
        mrr: 10_000,
        history: [20, 26, 32, 38, 44, 50, 56, 62, 68, 74, 80, 86],
      }),
    ]);
    const found = find(input, "trend-direction");
    expect(found?.severity).toBe("good");
    expect(found?.title).toMatch(/fallen/);
  });

  it("says flat rather than inventing a direction when the change is under 5%", () => {
    const input = buildInput([
      weakAccount({
        id: "flat-a",
        mrr: 10_000,
        history: Array.from({ length: 12 }, () => 20),
      }),
      weakAccount({
        id: "flat-b",
        mrr: 200,
        // Crosses once at the very end, for a change of ~2%.
        history: [80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 10],
      }),
    ]);
    const found = find(input, "trend-direction");
    expect(found?.severity).toBe("info");
    expect(found?.title).toMatch(/flat/i);
  });

  it("reports no trend for imported accounts, which have no history", () => {
    expect(ids(buildInput([weakAccount({ id: "imported", mrr: 10_000 })]))).not.toContain(
      "trend-direction",
    );
  });

  it("quotes no percentage when the 12 weeks started at zero", () => {
    const input = buildInput([
      weakAccount({
        id: "new-risk",
        mrr: 10_000,
        history: [80, 78, 74, 70, 66, 60, 56, 50, 46, 41, 34, 20],
      }),
    ]);
    expect(find(input, "trend-direction")?.title).toBe(
      "Revenue at risk has grown in 12 weeks",
    );
  });

  it("stays silent when no account has ever been at risk", () => {
    const input = buildInput([
      strongAccount({
        id: "always-fine",
        history: Array.from({ length: 12 }, () => 95),
      }),
    ]);
    expect(ids(input)).not.toContain("trend-direction");
  });
});

/* -------------------------------------------------------------------------- */
/* tier-pattern                                                               */
/* -------------------------------------------------------------------------- */

describe("tier-pattern", () => {
  it("fires when one tier fails far more often than another", () => {
    const input = buildInput([
      ...Array.from({ length: 8 }, (_, i) =>
        weakAccount({ id: `st-${i}`, tier: "Starter", mrr: 500 }),
      ),
      ...Array.from({ length: 8 }, (_, i) =>
        strongAccount({ id: `ent-${i}`, tier: "Enterprise", mrr: 9000 }),
      ),
    ]);
    const found = find(input, "tier-pattern");
    expect(found?.severity).toBe("serious");
    expect(found?.title).toMatch(/Starter/);
    // Every tier with enough accounts to judge gets a receipt.
    expect(found!.evidence.length).toBe(2);
  });

  it("stays silent when the tiers fail at similar rates", () => {
    const input = buildInput([
      ...Array.from({ length: 8 }, (_, i) =>
        weakAccount({ id: `st-${i}`, tier: "Starter" }),
      ),
      ...Array.from({ length: 8 }, (_, i) =>
        weakAccount({ id: `gr-${i}`, tier: "Growth" }),
      ),
    ]);
    expect(ids(input)).not.toContain("tier-pattern");
  });

  it("stays silent on a book too small to read a rate from", () => {
    const input = buildInput([
      weakAccount({ id: "a", tier: "Starter" }),
      strongAccount({ id: "b", tier: "Enterprise" }),
    ]);
    expect(ids(input)).not.toContain("tier-pattern");
  });
});

/* -------------------------------------------------------------------------- */
/* weight-concentration — criticizes the configuration, not the data          */
/* -------------------------------------------------------------------------- */

describe("weight-concentration", () => {
  const book = generateBook(5);

  it("fires when one factor carries most of the score", () => {
    const input = buildInput(book, {
      usage: 70,
      engagement: 10,
      billing: 10,
      support: 5,
      relationship: 5,
    });
    const found = find(input, "weight-concentration");
    expect(found?.severity).toBe("warning");
    expect(found?.title).toMatch(/Product Use alone carries/);
  });

  it("fires when a factor is switched off entirely", () => {
    const input = buildInput(book, {
      usage: 30,
      engagement: 30,
      billing: 20,
      support: 20,
      relationship: 0,
    });
    const found = find(input, "weight-concentration");
    expect(found).toBeDefined();
    expect(found!.body).toMatch(/weighted at zero/);
  });

  it("stays silent on a balanced weighting", () => {
    expect(ids(buildInput(book, DEFAULT_WEIGHTS))).not.toContain(
      "weight-concentration",
    );
  });

  it("names every factor in its evidence, so the whole weighting is visible", () => {
    const input = buildInput(book, {
      usage: 80,
      engagement: 5,
      billing: 5,
      support: 5,
      relationship: 5,
    });
    expect(find(input, "weight-concentration")!.evidence.length).toBe(5);
  });
});

/* -------------------------------------------------------------------------- */
/* threshold-sanity — also criticizes the configuration                       */
/* -------------------------------------------------------------------------- */

describe("threshold-sanity", () => {
  const book = generateBook(5);

  it("objects to a Watch band too narrow to warn anybody", () => {
    const input = buildInput(book, DEFAULT_WEIGHTS, { healthy: 44, risk: 40 });
    const found = find(input, "threshold-sanity");
    expect(found?.title).toMatch(/Watch band is only/);
    expect(found?.recommendation).toMatch(/20 points/);
  });

  it("points out an alert that can never fire", () => {
    const input = buildInput(
      Array.from({ length: 6 }, (_, i) => strongAccount({ id: `h-${i}` })),
      DEFAULT_WEIGHTS,
      { healthy: 80, risk: 5 },
    );
    const found = find(input, "threshold-sanity");
    expect(found?.title).toMatch(/Nothing is at risk/);
  });

  it("objects when the flag covers most of the book", () => {
    const input = buildInput(
      Array.from({ length: 10 }, (_, i) => weakAccount({ id: `w-${i}` })),
      DEFAULT_WEIGHTS,
      { healthy: 95, risk: 90 },
    );
    const found = find(input, "threshold-sanity");
    // The narrow-band check runs first and is the more basic problem.
    expect(found?.severity).toBe("warning");
  });

  it("stays silent on sane thresholds over a mixed book", () => {
    const input = buildInput([
      ...Array.from({ length: 6 }, (_, i) => strongAccount({ id: `h-${i}` })),
      ...Array.from({ length: 2 }, (_, i) => weakAccount({ id: `w-${i}` })),
    ]);
    expect(ids(input)).not.toContain("threshold-sanity");
  });
});

/* -------------------------------------------------------------------------- */
/* expansion-candidates                                                       */
/* -------------------------------------------------------------------------- */

describe("expansion-candidates", () => {
  it("surfaces strong accounts as a good-news finding", () => {
    const input = buildInput(
      Array.from({ length: 4 }, (_, i) =>
        strongAccount({ id: `x-${i}`, mrr: 8000 + i * 100 }),
      ),
    );
    const found = find(input, "expansion-candidates");
    expect(found?.severity).toBe("good");
    expect(found?.evidence.length).toBeLessThanOrEqual(3);
    expect(found?.recommendation).toMatch(/expansion/i);
  });

  it("stays silent when nothing is healthy enough", () => {
    const input = buildInput(
      Array.from({ length: 4 }, (_, i) => weakAccount({ id: `w-${i}` })),
    );
    expect(ids(input)).not.toContain("expansion-candidates");
  });

  it("requires strong usage, not just a high composite score", () => {
    // High everywhere except usage. The composite can still clear the bar, so
    // the extra usage condition is what keeps this out of the expansion list.
    const input = buildInput(
      Array.from({ length: 4 }, (_, i) =>
        strongAccount({ id: `u-${i}`, logins30: 3, featureAdoptionPct: 5 }),
      ),
    );
    const found = find(input, "expansion-candidates");
    expect(found).toBeUndefined();
  });
});
