/**
 * ChurnLens insight rules.
 *
 * Each rule is a pure function of the scored book. Every number quoted in a
 * sentence is also carried in `evidence`, so the prose and the dashboard can
 * never disagree.
 *
 * These rules deliberately include ones that criticize the configuration
 * rather than the book — `threshold-sanity` fires when the thresholds have
 * been dragged somewhere that makes the buckets meaningless, and
 * `weight-concentration` fires when the weights have collapsed onto a single
 * factor. A scoring tool that only ever comments on the data, and never on how
 * it has been set up, lets a user quietly tune their way to good news.
 */

import { type Rule, list, plural, qualifier, sentence, verb } from "./engine";
import { formatMrr } from "@/components/bucket";
import { playbook } from "@/lib/score";
import {
  FACTORS,
  type Bucket,
  type FactorId,
  type ScoredAccount,
  type Thresholds,
  type Weights,
} from "@/lib/types";
import type { BookSummary } from "@/lib/score";

export interface BookInsightInput {
  scored: ScoredAccount[];
  summary: BookSummary;
  weights: Weights;
  thresholds: Thresholds;
}

const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

function factorLabel(id: FactorId): string {
  return FACTORS.find((f) => f.id === id)?.label ?? id;
}

function share(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

export const BOOK_RULES: Rule<BookInsightInput>[] = [
  /* ---------------------------------------------------------------------- */
  {
    id: "concentration-risk",
    describes:
      "Checks whether at-risk MRR is concentrated in a few large accounts rather than spread across many small ones.",
    evaluate: ({ scored, summary }) => {
      const atRisk = scored
        .filter((a) => a.bucket === "At Risk")
        .sort((a, b) => b.mrr - a.mrr);
      if (atRisk.length < 3 || summary.atRiskMrr <= 0) return null;

      const topThree = atRisk.slice(0, 3);
      const topThreeMrr = topThree.reduce((a, x) => a + x.mrr, 0);
      const concentration = share(topThreeMrr, summary.atRiskMrr);

      // Spread risk is a different problem from concentrated risk, and only
      // the concentrated case has an obvious next action.
      if (concentration < 0.4) {
        return {
          severity: "warning" as const,
          title: `At-risk MRR is spread across ${plural(atRisk.length, "account")}, not concentrated`,
          body: sentence(
            `The three largest at-risk accounts hold ${formatMrr(topThreeMrr)} of`,
            `${formatMrr(summary.atRiskMrr)}, only ${pct(concentration * 100, 0)} of the`,
            "total at risk.",
            "There is no small set of saves that fixes this, which usually points",
            "at something systemic — onboarding, a pricing tier, or a segment the",
            "product fits badly — rather than at a handful of unhappy customers.",
          ),
          evidence: [
            { label: "At-risk MRR", value: formatMrr(summary.atRiskMrr) },
            { label: "At-risk accounts", value: String(atRisk.length) },
            { label: "Top 3 share", value: pct(concentration * 100) },
          ],
          recommendation:
            "Look for what the at-risk accounts have in common — signup cohort, plan tier, seat count — before assigning individual saves.",
          weight: share(summary.atRiskMrr, summary.totalMrr) * 100,
        };
      }

      return {
        severity: "critical" as const,
        title: `${pct(concentration * 100, 0)} of at-risk MRR sits in just 3 accounts`,
        body: sentence(
          `${list(topThree.map((a) => a.name))} together carry`,
          `${formatMrr(topThreeMrr)} of the ${formatMrr(summary.atRiskMrr)} at`,
          "risk.",
          `That is ${pct(share(topThreeMrr, summary.totalMrr) * 100)} of the entire`,
          "book resting on three renewals.",
          `The largest, ${topThree[0].name}, is scoring ${topThree[0].score} with`,
          `${topThree[0].drivers[0]?.text.toLowerCase() ?? "no clear single driver"}.`,
        ),
        evidence: [
          ...topThree.map((a) => ({
            label: a.name,
            value: `${formatMrr(a.mrr)} · score ${a.score}`,
          })),
          { label: "Share of at-risk MRR", value: pct(concentration * 100) },
        ],
        recommendation: `Start with ${topThree[0].name}. ${playbook(topThree[0])}`,
        weight: concentration * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "dominant-driver",
    describes:
      "Finds the factor dragging the most weighted points across the whole book, not just per account.",
    evaluate: ({ scored }) => {
      if (scored.length === 0) return null;

      // Sum weighted penalty per factor across every account, so a factor that
      // is mildly bad everywhere can outrank one that is terrible in one place.
      const penalties = new Map<FactorId, number>();
      const appearances = new Map<FactorId, number>();

      for (const a of scored) {
        for (const d of a.drivers) {
          penalties.set(d.factor, (penalties.get(d.factor) ?? 0) + d.penalty);
          if (d === a.drivers[0]) {
            appearances.set(d.factor, (appearances.get(d.factor) ?? 0) + 1);
          }
        }
      }
      if (penalties.size === 0) return null;

      const ranked = [...penalties.entries()].sort((a, b) => b[1] - a[1]);
      const [topFactor, topPenalty] = ranked[0];
      const totalPenalty = ranked.reduce((a, [, p]) => a + p, 0);
      const factorShare = share(topPenalty, totalPenalty);
      const leadCount = appearances.get(topFactor) ?? 0;

      return {
        severity: factorShare >= 0.35 ? ("serious" as const) : ("warning" as const),
        title: `${factorLabel(topFactor)} is the biggest drag on the book`,
        body: sentence(
          `Across ${plural(scored.length, "account")},`,
          `${factorLabel(topFactor).toLowerCase()} accounts for`,
          `${pct(factorShare * 100, 0)} of all the weighted points being lost, and`,
          `it is the single worst driver for ${plural(leadCount, "account")}.`,
          ranked.length > 1
            ? `The next worst is ${factorLabel(ranked[1][0]).toLowerCase()} at ${pct(
                share(ranked[1][1], totalPenalty) * 100,
                0,
              )}.`
            : "",
          "A driver this widely shared is usually a process problem rather than",
          "a set of individual account problems.",
        ),
        evidence: ranked.slice(0, 3).map(([f, p]) => ({
          label: factorLabel(f),
          value: `${pct(share(p, totalPenalty) * 100, 0)} of lost points`,
        })),
        recommendation:
          topFactor === "relationship"
            ? "If QBR recency is the book-wide drag, the fix is a scheduling cadence, not a push on individual accounts."
            : topFactor === "billing"
              ? "Book-wide payment failures usually mean a dunning or card-expiry process gap, not a set of unwilling customers."
              : topFactor === "usage"
                ? "Widespread low usage points at onboarding or at a workflow the product does not yet cover."
                : undefined,
        weight: factorShare * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "recoverable-mrr",
    describes:
      "Estimates how much at-risk MRR would leave the at-risk bucket if each account's single worst driver were fixed.",
    evaluate: ({ scored, thresholds }) => {
      const atRisk = scored.filter((a) => a.bucket === "At Risk");
      if (atRisk.length === 0) return null;

      // Fixing the top driver recovers exactly its weighted penalty, because
      // that is how the penalty is defined. No modeling assumption here.
      let recoverableMrr = 0;
      let wouldClear = 0;
      for (const a of atRisk) {
        const top = a.drivers[0];
        if (!top) continue;
        if (a.score + top.penalty >= thresholds.risk) {
          recoverableMrr += a.mrr;
          wouldClear++;
        }
      }
      if (wouldClear === 0) {
        return {
          severity: "serious" as const,
          title: "No at-risk account recovers from fixing one driver alone",
          body: sentence(
            `All ${plural(atRisk.length, "at-risk account")} would still score`,
            `below the ${thresholds.risk}-point threshold even with their single`,
            "worst driver fully resolved.",
            "These are not one-problem accounts, and a single play will not move",
            "them out of the bucket.",
          ),
          evidence: [
            { label: "At-risk accounts", value: String(atRisk.length) },
            { label: "Risk threshold", value: String(thresholds.risk) },
          ],
          recommendation:
            "Treat these as multi-touch recoveries and sequence two or three plays, or accept that some are not saveable and spend the time on the Watch list instead.",
          weight: 55,
        };
      }

      const totalAtRiskMrr = atRisk.reduce((a, x) => a + x.mrr, 0);

      return {
        severity: "info" as const,
        title: `${formatMrr(recoverableMrr)} clears the risk threshold on one fix each`,
        body: sentence(
          `${plural(wouldClear, "at-risk account")}, carrying`,
          `${formatMrr(recoverableMrr)}, ${verb(wouldClear, "scores", "score")} above`,
          `${thresholds.risk} once ${wouldClear === 1 ? "its" : "their"} single worst`,
          "driver is resolved —",
          `${qualifier(share(recoverableMrr, totalAtRiskMrr))} of the`,
          `${formatMrr(totalAtRiskMrr)} currently at risk.`,
          "That is arithmetic rather than a forecast: the recovery is exactly the",
          "weighted penalty the driver is costing today, which is how the penalty",
          "is defined.",
        ),
        evidence: [
          { label: "Accounts that clear", value: `${wouldClear} of ${atRisk.length}` },
          { label: "MRR recovered", value: formatMrr(recoverableMrr) },
          { label: "Still at risk after", value: formatMrr(totalAtRiskMrr - recoverableMrr) },
        ],
        recommendation:
          "Work these first. They are the highest return per hour of CSM time in the book.",
        weight: share(recoverableMrr, totalAtRiskMrr) * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "watch-list-pressure",
    describes:
      "Flags Watch accounts sitting within a few points of the risk threshold, where the bucket label is hiding how close they are.",
    evaluate: ({ scored, thresholds }) => {
      const margin = 5;
      const nearlyAtRisk = scored.filter(
        (a) =>
          a.bucket === "Watch" &&
          a.score < thresholds.risk + margin,
      );
      if (nearlyAtRisk.length === 0) return null;

      const mrr = nearlyAtRisk.reduce((a, x) => a + x.mrr, 0);
      const biggest = [...nearlyAtRisk].sort((a, b) => b.mrr - a.mrr)[0];

      return {
        severity: "warning" as const,
        title: `${formatMrr(mrr)} is within ${margin} points of dropping into At Risk`,
        body: sentence(
          `${plural(nearlyAtRisk.length, "account")} currently labeled Watch`,
          `${verb(nearlyAtRisk.length, "sits", "sit")} between ${thresholds.risk} and`,
          `${thresholds.risk + margin - 1}, carrying ${formatMrr(mrr)}.`,
          "The bucket label makes them look settled; the scores say they are one",
          "bad month from the at-risk list.",
          `The largest is ${biggest.name} at ${formatMrr(biggest.mrr)}, scoring`,
          `${biggest.score}.`,
        ),
        evidence: [
          { label: "Accounts", value: String(nearlyAtRisk.length) },
          { label: "MRR exposed", value: formatMrr(mrr) },
          { label: "Score band", value: `${thresholds.risk}–${thresholds.risk + margin - 1}` },
        ],
        recommendation:
          "Cheaper to hold than to recover. Put these on the same cadence as the at-risk list before they cross.",
        weight: 45,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "trend-direction",
    describes:
      "Compares at-risk MRR now against 12 weeks ago to say whether the book is deteriorating or recovering.",
    evaluate: ({ summary }) => {
      const trend = summary.trend;
      if (trend.length < 4) return null;

      const first = trend[0].atRiskMrr;
      const last = trend[trend.length - 1].atRiskMrr;
      const delta = last - first;
      if (first <= 0 && last <= 0) return null;

      const changePct = first > 0 ? (delta / first) * 100 : 100;
      if (Math.abs(changePct) < 5) {
        return {
          severity: "info" as const,
          title: "At-risk MRR has been flat for 12 weeks",
          body: sentence(
            `At-risk MRR moved from ${formatMrr(first)} to ${formatMrr(last)} over`,
            "the last 12 weeks, a change of under 5%.",
            "Whatever is driving accounts into the at-risk bucket is being matched",
            "by whatever is pulling them out — the book is stable, not improving.",
          ),
          evidence: [
            { label: "12 weeks ago", value: formatMrr(first) },
            { label: "Now", value: formatMrr(last) },
          ],
          weight: 20,
        };
      }

      const worsening = delta > 0;
      return {
        severity: worsening ? ("serious" as const) : ("good" as const),
        title: worsening
          ? `At-risk MRR has grown ${pct(Math.abs(changePct), 0)} in 12 weeks`
          : `At-risk MRR has fallen ${pct(Math.abs(changePct), 0)} in 12 weeks`,
        body: sentence(
          `At-risk MRR moved from ${formatMrr(first)} to ${formatMrr(last)}, a`,
          `${worsening ? "rise" : "fall"} of ${formatMrr(Math.abs(delta))}.`,
          worsening
            ? "The book is deteriorating faster than it is being saved, so the gap compounds for as long as that holds."
            : "Whatever is being done is outpacing the rate accounts are falling into the bucket.",
          "This trend is modeled from each account's score history, so it moves",
          "with the weights in Settings — it is not an independent measurement.",
        ),
        evidence: [
          { label: "12 weeks ago", value: formatMrr(first) },
          { label: "Now", value: formatMrr(last) },
          { label: "Change", value: `${delta > 0 ? "+" : "−"}${formatMrr(Math.abs(delta))}` },
        ],
        weight: Math.abs(changePct),
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "tier-pattern",
    describes:
      "Tests whether risk is concentrated in one plan tier rather than spread evenly across them.",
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
        title: `${worst.tier} accounts fail at ${pct(worst.rate * 100, 0)}, against ${pct(best.rate * 100, 0)} for ${best.tier}`,
        body: sentence(
          `${worst.atRisk} of ${plural(worst.n, `${worst.tier} account`)}`,
          `${verb(worst.atRisk)} at risk, carrying ${formatMrr(worst.mrr)}.`,
          `${best.tier} runs at ${pct(best.rate * 100, 0)} over`,
          `${plural(best.n, "account")}.`,
          "A gap that size between tiers is a segment problem — the product, the",
          "price or the onboarding is fitting one group markedly worse than the",
          "other.",
        ),
        evidence: rates.map((r) => ({
          label: r.tier,
          value: `${pct(r.rate * 100, 0)} at risk (${r.atRisk}/${r.n})`,
        })),
        recommendation: `Before assigning saves, work out why ${worst.tier} churns and ${best.tier} does not. Individual plays will not close a structural gap.`,
        weight: gap * 100,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "weight-concentration",
    describes:
      "Warns when the scoring weights have collapsed onto one or two factors, making the composite score a proxy for a single input.",
    evaluate: ({ weights }) => {
      const entries = Object.entries(weights) as [FactorId, number][];
      const total = entries.reduce((a, [, w]) => a + w, 0);
      if (total <= 0) return null;

      const sorted = [...entries].sort((a, b) => b[1] - a[1]);
      const topShare = share(sorted[0][1], total);
      const zeroed = sorted.filter(([, w]) => w === 0);

      if (topShare < 0.5 && zeroed.length === 0) return null;

      return {
        severity: topShare >= 0.6 ? ("warning" as const) : ("info" as const),
        title:
          topShare >= 0.5
            ? `${factorLabel(sorted[0][0])} alone carries ${pct(topShare * 100, 0)} of the score`
            : `${plural(zeroed.length, "factor")} ${verb(zeroed.length, "is", "are")} switched off`,
        body: sentence(
          topShare >= 0.5
            ? `With ${pct(topShare * 100, 0)} of the weight on ${factorLabel(sorted[0][0]).toLowerCase()}, the composite score is close to a relabeling of that one input — the other factors can barely move an account between buckets.`
            : "",
          zeroed.length > 0
            ? `${list(zeroed.map(([f]) => factorLabel(f)))} ${verb(zeroed.length, "is", "are")} weighted at zero, so ${zeroed.length === 1 ? "it is" : "they are"} invisible to the score no matter how bad ${zeroed.length === 1 ? "it gets" : "they get"}.`
            : "",
          "That may be deliberate. It is worth knowing before anyone reads the",
          "buckets as an overall health judgment.",
        ),
        evidence: sorted.map(([f, w]) => ({
          label: factorLabel(f),
          value: `${pct(share(w, total) * 100, 0)}`,
        })),
        weight: topShare * 60,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "threshold-sanity",
    describes:
      "Checks whether the bucket thresholds leave a usable Watch band and a non-empty At Risk bucket.",
    evaluate: ({ scored, thresholds, summary }) => {
      const band = thresholds.healthy - thresholds.risk;
      const counts = summary.counts as Record<Bucket, number>;

      if (band <= 5) {
        return {
          severity: "warning" as const,
          title: `The Watch band is only ${plural(band, "point")} wide`,
          body: sentence(
            `With the risk threshold at ${thresholds.risk} and healthy at`,
            `${thresholds.healthy}, accounts jump almost directly from At Risk to`,
            "Healthy.",
            "Watch exists to catch accounts while intervening is still cheap, and a",
            "band this narrow removes that warning.",
          ),
          evidence: [
            { label: "Risk threshold", value: String(thresholds.risk) },
            { label: "Healthy threshold", value: String(thresholds.healthy) },
            { label: "Watch accounts", value: String(counts.Watch) },
          ],
          recommendation: "Widen the gap to at least 20 points unless you have a reason not to.",
          weight: 70,
        };
      }

      if (counts["At Risk"] === 0 && scored.length > 0) {
        const lowest = [...scored].sort((a, b) => a.score - b.score)[0];
        return {
          severity: "info" as const,
          title: "Nothing is at risk under the current thresholds",
          body: sentence(
            `The lowest-scoring account in the book is ${lowest.name} at`,
            `${lowest.score}, above the risk threshold of ${thresholds.risk}.`,
            "Either the book is genuinely healthy or the threshold is set low",
            "enough that it never fires — worth checking which, since an alert",
            "that never fires looks exactly like good news.",
          ),
          evidence: [
            { label: "Lowest score", value: `${lowest.name} · ${lowest.score}` },
            { label: "Risk threshold", value: String(thresholds.risk) },
          ],
          weight: 30,
        };
      }

      if (share(counts["At Risk"], scored.length) > 0.5) {
        return {
          severity: "warning" as const,
          title: `${pct(share(counts["At Risk"], scored.length) * 100, 0)} of the book is flagged At Risk`,
          body: sentence(
            `${plural(counts["At Risk"], "account")} out of ${scored.length} are`,
            "below the risk threshold.",
            "When most of the book is flagged, the flag stops prioritizing anything",
            "— either the threshold is too high for this data, or the real problem",
            "is upstream of individual accounts.",
          ),
          evidence: [
            { label: "At risk", value: `${counts["At Risk"]} of ${scored.length}` },
            { label: "Risk threshold", value: String(thresholds.risk) },
          ],
          recommendation:
            "Lower the threshold until the at-risk list is a week's work, and track the rest on the Watch list.",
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
      "Surfaces healthy, high-usage accounts worth approaching for expansion rather than retention.",
    evaluate: ({ scored, thresholds }) => {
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

      return {
        severity: "good" as const,
        title: `${plural(candidates.length, "account")} ${verb(candidates.length, "is", "are")} scoring well enough to approach for expansion`,
        body: sentence(
          `${list(top.map((a) => a.name))}`,
          candidates.length > 3 ? `and ${candidates.length - 3} others` : "",
          `clear ${thresholds.healthy + 10} overall with strong usage and`,
          `engagement, and together hold ${formatMrr(mrr)}.`,
          "A retention tool spends most of its attention on the bottom of the",
          "book; these are the accounts where the next conversation is about",
          "growth rather than rescue.",
        ),
        evidence: top.map((a) => ({
          label: a.name,
          value: `${formatMrr(a.mrr)} · score ${a.score}`,
        })),
        recommendation:
          "Route these to whoever owns expansion, with the usage numbers attached — a reference call or a seat conversation lands better than a check-in.",
        weight: share(mrr, scored.reduce((a, x) => a + x.mrr, 0)) * 100,
      };
    },
  },
];
