"use client";

import { titleCase } from "@/lib/format";
import { RiskTrend } from "@/components/charts";
import { Intro } from "@/components/shell";
import type { Severity } from "@/lib/insights/engine";
import { useLens } from "@/lib/store";

const LABEL: Record<Severity, [string, string]> = {
  critical: ["Act First", "s-pill s-pill-bad"],
  serious: ["Act Soon", "s-pill s-pill-bad"],
  warning: ["Keep an Eye On", "s-pill s-pill-warn"],
  info: ["Good to Know", "s-pill"],
  good: ["Good News", "s-pill s-pill-good"],
};

export function InsightsView() {
  const { insights, summary } = useLens();
  // The chart already tells the trend, so it does not need a card as well.
  const cards = summary.hasHistory ? insights.filter((i) => i.id !== "trend-direction") : insights;
  return (
    <>
      <Intro title="What Stands Out">
        The biggest patterns across all accounts, most urgent first. Written rules check the numbers, so the same
        accounts always give the same notes.
      </Intro>
      <RiskTrend />
      <ol className="m-0 mb-10 mt-5 grid list-none gap-5 p-0 lg:grid-cols-2">
        {cards.map((i) => {
          const [label, pill] = LABEL[i.severity];
          return (
            <li key={i.id} className="s-card flex flex-col lg:last:odd:col-span-2">
              <span className={`${pill} self-start`}>{label}</span>
              <h2 className="mt-2.5!">{titleCase(i.title)}</h2>
              <p className="mb-0 mt-1.5 text-dim">{i.body}</p>
              <dl className="mb-0 mt-3 flex flex-wrap gap-x-7 gap-y-2">
                {i.evidence.map((e) => (
                  <div key={e.label}>
                    <dt className="text-[13px] text-dim">{e.label}</dt>
                    <dd className="num m-0 font-semibold">{e.value}</dd>
                  </div>
                ))}
              </dl>
              {i.recommendation && (
                <p className="m-0 mt-auto pt-3">
                  <span className="block border-t border-edge pt-3">
                    <b className="font-semibold">What to do:</b> {i.recommendation}
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
