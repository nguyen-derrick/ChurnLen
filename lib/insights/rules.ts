/**
 * ChurnLens notes.
 *
 * Each rule is a pure function of the scored accounts. Every number quoted in
 * a sentence is also carried in `evidence`, so the words and the figures can
 * never disagree. Two rules look at the settings instead of the accounts:
 * `threshold-sanity` and `weight-concentration` speak up when the scoring has
 * been tuned into something that no longer tells anyone much.
 */

import { type Rule, list, plural, sentence, verb } from "./engine";
import { money } from "@/lib/format";
import { nextStep, pointsLost, saveFirst, type BookSummary } from "@/lib/score";
import {
  FACTORS,
  type FactorId,
  type ScoredAccount,
  type Thresholds,
  type Weights,
} from "@/lib/types";

export interface BookInsightInput {
  scored: ScoredAccount[];
  summary: BookSummary;
  weights: Weights;
  thresholds: Thresholds;
}

const pct = (n: number) => `${n.toFixed(0)}%`;

function factorLabel(id: FactorId): string {
  return FACTORS.find((f) => f.id === id)?.label ?? id;
}

/** The label as it reads mid-sentence: "product use". */
const inText = (label: string) => label.toLowerCase();

function share(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

export const BOOK_RULES: Rule<BookInsightInput>[] = [
  /* ---------------------------------------------------------------------- */
  {
    id: "concentration-risk",
    describes:
      "Checks whether the revenue at risk sits in a few large accounts or is spread across many small ones.",
    evaluate: ({ scored, summary }) => {
      const atRisk = saveFirst(scored);
      if (atRisk.length < 3 || summary.atRiskMrr <= 0) return null;

      const topThree = atRisk.slice(0, 3);
      const topThreeMrr = topThree.reduce((a, x) => a + x.mrr, 0);
      const concentration = share(topThreeMrr, summary.atRiskMrr);

      // Spread risk is a different problem from concentrated risk, and only
      // the concentrated case has an obvious first call to make.
      if (concentration < 0.4) {
        return {
          severity: "warning" as const,
          title: `Revenue at risk is spread across ${plural(atRisk.length, "account")}`,
          body: sentence(
            `The three largest hold ${money(topThreeMrr)} of`,
            `${money(summary.atRiskMrr)}, or ${pct(concentration * 100)}.`,
            "Saving a few accounts will not fix this. Something they share is more likely the cause.",
          ),
          evidence: [
            { label: "Revenue at Risk", value: money(summary.atRiskMrr) },
            { label: "Accounts at Risk", value: String(atRisk.length) },
            { label: "Held by Top 3", value: pct(concentration * 100) },
          ],
          recommendation:
            "Look for what these accounts have in common, such as plan, size or start date, before calling them one by one.",
          weight: share(summary.atRiskMrr, summary.totalMrr) * 100,
        };
      }

      return {
        severity: "critical" as const,
        title: `${pct(concentration * 100)} of the revenue at risk sits in 3 accounts`,
        body: sentence(
          `${list(topThree.map((a) => a.name))} bring in ${money(topThreeMrr)} of the`,
          `${money(summary.atRiskMrr)} a month at risk.`,
          `That is ${pct(share(topThreeMrr, summary.totalMrr) * 100)} of all monthly revenue.`,
        ),
        evidence: topThree.map((a) => ({
          label: a.name,
          value: `${money(a.mrr)}, health ${a.score}`,
        })),
        recommendation: `Start with ${topThree[0].name}. ${nextStep(topThree[0])}`,
        weight: concentration * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "dominant-driver",
    describes:
      "Finds the signal costing the most health points across every account, not just the ones at risk.",
    evaluate: ({ scored, weights }) => {
      // All five signals count here. Each account only lists its worst three,
      // so adding those up would overstate the leader's share.
      const ranked = pointsLost(scored, weights);
      const total = ranked.reduce((a, r) => a + r.points, 0);
      if (total <= 0) return null;

      const [top, second] = ranked;
      const topShare = share(top.points, total);
      const leadCount = scored.filter(
        (a) => a.drivers[0]?.factor === top.factor && a.drivers[0].penalty > 0,
      ).length;

      return {
        severity: topShare >= 0.35 ? ("serious" as const) : ("warning" as const),
        title: `Biggest drag on health: ${top.label}`,
        body: sentence(
          `It causes ${pct(topShare * 100)} of the health points lost across`,
          `${plural(scored.length, "account")}, and is the biggest problem for`,
          `${leadCount.toLocaleString("en-US")} of them.`,
          second.points > 0
            ? `Next is ${inText(second.label)} at ${pct(share(second.points, total) * 100)}.`
            : "",
        ),
        evidence: ranked.slice(0, 3).map((r) => ({
          label: r.label,
          value: `${pct(share(r.points, total) * 100)} of points lost`,
        })),
        recommendation: {
          relationship: "Set a regular cadence for account reviews, so none slips past 45 days.",
          billing: "Check how declined and expired cards are followed up. This is usually a process gap, not unwilling customers.",
          usage: "Look at onboarding first. When many accounts use little, they often never got set up properly.",
          support: "Group the tickets by topic. One product problem may be behind many of them.",
          engagement: "Call a few of the lowest survey scores and ask what would change their mind.",
        }[top.factor],
        weight: topShare * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "recoverable-mrr",
    describes:
      "Adds up the at-risk revenue that would move out of danger if each account's biggest problem were fixed.",
    evaluate: ({ scored, thresholds }) => {
      const atRisk = saveFirst(scored);
      if (atRisk.length === 0) return null;

      // Fixing the top driver recovers its weighted penalty, because that is
      // how the penalty is defined.
      const clears = atRisk.filter(
        (a) => a.score + (a.drivers[0]?.penalty ?? 0) >= thresholds.risk,
      );
      if (clears.length === 0) {
        return {
          severity: "serious" as const,
          title: "No at-risk account recovers from one fix alone",
          body: sentence(
            `${atRisk.length === 1 ? "The one at-risk account" : `All ${atRisk.length} at-risk accounts`}`,
            `would still score below ${thresholds.risk} with the biggest problem solved.`,
            "Each one needs work on two or three fronts.",
          ),
          evidence: [
            { label: "Accounts at Risk", value: String(atRisk.length) },
            { label: "At Risk Below", value: String(thresholds.risk) },
          ],
          recommendation:
            "Plan two or three steps for each account, or spend the time on accounts in Watch instead.",
          weight: 55,
        };
      }

      const total = atRisk.reduce((a, x) => a + x.mrr, 0);
      const recoverable = clears.reduce((a, x) => a + x.mrr, 0);

      return {
        severity: "info" as const,
        title: `${money(recoverable)} a month could be saved with one fix per account`,
        body: sentence(
          `${clears.length} of ${plural(atRisk.length, "at-risk account")}`,
          `would reach ${thresholds.risk} or more once`,
          `${clears.length === 1 ? "its" : "their"} biggest problem is fully solved.`,
          "This is what the scoring adds up to, not a forecast.",
        ),
        evidence: [
          { label: "Accounts That Recover", value: `${clears.length} of ${atRisk.length}` },
          { label: "Revenue Recovered", value: money(recoverable) },
          { label: "Still at Risk After", value: money(total - recoverable) },
        ],
        recommendation: "Work on the biggest problem in each account first.",
        weight: share(recoverable, total) * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "watch-list-pressure",
    describes:
      "Flags accounts in Watch that sit within a few points of becoming at risk.",
    evaluate: ({ scored, thresholds }) => {
      const margin = 5;
      const near = scored.filter(
        (a) => a.bucket === "Watch" && a.score < thresholds.risk + margin,
      );
      if (near.length === 0) return null;

      const mrr = near.reduce((a, x) => a + x.mrr, 0);
      const biggest = [...near].sort((a, b) => b.mrr - a.mrr)[0];

      return {
        severity: "warning" as const,
        title: `${money(mrr)} a month is within ${margin} points of becoming at risk`,
        body: sentence(
          `${plural(near.length, "account")} in Watch ${verb(near.length, "scores", "score")}`,
          `${thresholds.risk} to ${thresholds.risk + margin - 1}, just above the line.`,
          `The largest is ${biggest.name} at ${money(biggest.mrr)} a month, with a health score of`,
          `${biggest.score}.`,
        ),
        evidence: [
          { label: "Accounts", value: String(near.length) },
          { label: "Monthly Revenue", value: money(mrr) },
          { label: "Health Score", value: `${thresholds.risk} to ${thresholds.risk + margin - 1}` },
        ],
        recommendation: "Check in now. Keeping an account is easier than winning it back.",
        weight: 45,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "trend-direction",
    describes:
      "Compares revenue at risk now with the start of the 12 weeks to say whether things are getting better or worse.",
    evaluate: ({ summary }) => {
      // An imported file is one snapshot, so there is no trend to report.
      if (!summary.hasHistory) return null;

      const first = summary.trend[0].atRiskMrr;
      const last = summary.trend[summary.trend.length - 1].atRiskMrr;
      const delta = last - first;
      if (first <= 0 && last <= 0) return null;

      const evidence = [
        { label: "Week 1", value: money(first) },
        { label: "Now", value: money(last) },
      ];
      const changePct = first > 0 ? (delta / first) * 100 : 100;
      if (Math.abs(changePct) < 5) {
        return {
          severity: "info" as const,
          title: "Revenue at risk has been flat for 12 weeks",
          body: sentence(
            `It moved from ${money(first)} to ${money(last)} a month, a change of under 5%.`,
            "Accounts are slipping about as fast as others recover.",
          ),
          evidence,
          weight: 20,
        };
      }

      const worsening = delta > 0;
      const size = first > 0 ? ` ${pct(Math.abs(changePct))}` : "";
      return {
        severity: worsening ? ("serious" as const) : ("good" as const),
        title: `Revenue at risk has ${worsening ? "grown" : "fallen"}${size} in 12 weeks`,
        body: sentence(
          `It went from ${money(first)} to ${money(last)} a month, a`,
          `${worsening ? "rise" : "fall"} of ${money(Math.abs(delta))}.`,
          worsening
            ? "Accounts are slipping faster than they are being saved."
            : "Accounts are recovering faster than others slip.",
        ),
        evidence: [
          ...evidence,
          { label: "Change", value: `${worsening ? "+" : "−"}${money(Math.abs(delta))}` },
        ],
        weight: Math.abs(changePct),
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "tier-pattern",
    describes:
      "Tests whether one plan has far more accounts at risk than another.",
    evaluate: ({ scored }) => {
      if (scored.length < 12) return null;

      const tiers = new Map<string, { n: number; atRisk: number; mrr: number }>();
      for (const a of scored) {
        const t = tiers.get(a.tier) ?? { n: 0, atRisk: 0, mrr: 0 };
        t.n++;
        if (a.bucket === "At Risk") {
          t.atRisk++;
          t.mrr += a.mrr;
        }
        tiers.set(a.tier, t);
      }

      const rates = [...tiers.entries()]
        // A rate over 3 accounts is noise, not a pattern.
        .filter(([, t]) => t.n >= 4)
        .map(([tier, t]) => ({ tier, rate: t.atRisk / t.n, ...t }))
        .sort((a, b) => b.rate - a.rate);

      if (rates.length < 2) return null;

      const worst = rates[0];
      const best = rates[rates.length - 1];
      const gap = worst.rate - best.rate;

      // Needs a real spread before it is worth saying anything.
      if (gap < 0.15 || worst.atRisk < 2) return null;

      return {
        severity: gap >= 0.3 ? ("serious" as const) : ("warning" as const),
        title: `${pct(worst.rate * 100)} of ${worst.tier} accounts are at risk, against ${pct(best.rate * 100)} on ${best.tier}`,
        body: sentence(
          `${worst.atRisk} of ${plural(worst.n, `${worst.tier} account`)}`,
          `${verb(worst.atRisk)} at risk, worth ${money(worst.mrr)} a month.`,
          "A gap this wide points to the plan itself: the product, the price or the setup.",
        ),
        evidence: rates.map((r) => ({
          label: r.tier,
          value: `${r.atRisk} of ${r.n} at risk`,
        })),
        recommendation: `Find out what ${worst.tier} customers struggle with before calling accounts one by one.`,
        weight: gap * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "weight-concentration",
    describes:
      "Warns when the scoring leans so hard on one signal that the others barely count.",
    evaluate: ({ weights }) => {
      const entries = Object.entries(weights) as [FactorId, number][];
      const total = entries.reduce((a, [, w]) => a + w, 0);
      if (total <= 0) return null;

      const sorted = [...entries].sort((a, b) => b[1] - a[1]);
      const topShare = share(sorted[0][1], total);
      const zeroed = sorted.filter(([, w]) => w === 0);

      if (topShare < 0.5 && zeroed.length === 0) return null;

      const top = factorLabel(sorted[0][0]);
      return {
        severity: topShare >= 0.6 ? ("warning" as const) : ("info" as const),
        title:
          topShare >= 0.5
            ? `${top} alone carries ${pct(topShare * 100)} of the score`
            : `${plural(zeroed.length, "signal")} ${verb(zeroed.length)} switched off`,
        body: sentence(
          topShare >= 0.5
            ? `With this much weight on ${inText(top)}, the other signals can barely move an account.`
            : "",
          zeroed.length > 0
            ? `${list(zeroed.map(([f]) => factorLabel(f)))} ${verb(zeroed.length)} weighted at zero, so the score ignores ${zeroed.length === 1 ? "it" : "them"} completely.`
            : "",
        ),
        evidence: sorted.map(([f, w]) => ({
          label: factorLabel(f),
          value: pct(share(w, total) * 100),
        })),
        recommendation: "Open Scoring to rebalance the weights, or reset them.",
        weight: topShare * 60,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "threshold-sanity",
    describes:
      "Checks that the health lines leave a usable Watch group and flag a sensible number of accounts.",
    evaluate: ({ scored, thresholds, summary }) => {
      const band = thresholds.healthy - thresholds.risk;
      const { counts } = summary;

      if (band <= 5) {
        return {
          severity: "warning" as const,
          title: `The Watch band is only ${plural(band, "point")} wide`,
          body: sentence(
            `At risk ends at ${thresholds.risk} and healthy starts at ${thresholds.healthy}.`,
            "Accounts jump almost straight from one to the other, with no early warning.",
          ),
          evidence: [
            { label: "At Risk Below", value: String(thresholds.risk) },
            { label: "Healthy From", value: String(thresholds.healthy) },
            { label: "Accounts in Watch", value: String(counts.Watch) },
          ],
          recommendation: "Leave at least 20 points between the two lines.",
          weight: 70,
        };
      }

      if (counts["At Risk"] === 0 && scored.length > 0) {
        const lowest = [...scored].sort((a, b) => a.score - b.score)[0];
        return {
          severity: "info" as const,
          title: "Nothing is at risk right now",
          body: sentence(
            `The lowest health score is ${lowest.name} at ${lowest.score}, and the at-risk line is`,
            `${thresholds.risk}.`,
            "Either every account is in good shape, or the line is set too low to catch anything.",
          ),
          evidence: [
            { label: "Lowest Score", value: `${lowest.name}, ${lowest.score}` },
            { label: "At Risk Below", value: String(thresholds.risk) },
          ],
          weight: 30,
        };
      }

      if (share(counts["At Risk"], scored.length) > 0.5) {
        return {
          severity: "warning" as const,
          title: `${pct(share(counts["At Risk"], scored.length) * 100)} of accounts are marked at risk`,
          body: sentence(
            `${counts["At Risk"]} of ${plural(scored.length, "account")} score below ${thresholds.risk}.`,
            "When most accounts are flagged, the list no longer says where to start.",
          ),
          evidence: [
            { label: "Accounts at Risk", value: `${counts["At Risk"]} of ${scored.length}` },
            { label: "At Risk Below", value: String(thresholds.risk) },
          ],
          recommendation: "Lower the line until the list is about a week of work.",
          weight: 65,
        };
      }

      return null;
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "expansion-candidates",
    describes:
      "Finds healthy accounts with strong product use that may be ready to buy more.",
    evaluate: ({ scored, summary, thresholds }) => {
      const candidates = scored
        .filter(
          (a) =>
            a.bucket === "Healthy" &&
            a.score >= thresholds.healthy + 10 &&
            a.subscores.usage >= 75 &&
            a.subscores.engagement >= 70,
        )
        .sort((a, b) => b.mrr - a.mrr);

      if (candidates.length === 0) return null;

      const mrr = candidates.reduce((a, x) => a + x.mrr, 0);
      const top = candidates.slice(0, 3);
      const rest = candidates.length - top.length;

      return {
        severity: "good" as const,
        title: `${plural(candidates.length, "account")} ${verb(candidates.length, "looks", "look")} ready to grow`,
        body: sentence(
          `${list([...top.map((a) => a.name), ...(rest > 0 ? [plural(rest, "other")] : [])])}`,
          `${verb(candidates.length, "scores", "score")} ${thresholds.healthy + 10} or more, with strong product use and good survey scores.`,
          `Together that is ${money(mrr)} a month.`,
        ),
        evidence: top.map((a) => ({
          label: a.name,
          value: `${money(a.mrr)}, health ${a.score}`,
        })),
        recommendation: "Offer an expansion conversation, or ask for a reference.",
        weight: share(mrr, summary.totalMrr) * 100,
      };
    },
  },
];
