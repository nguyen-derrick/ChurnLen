"use client";

import Link from "next/link";
import { useId } from "react";
import { StatusPill } from "@/components/bits";
import { Intro } from "@/components/shell";
import { money } from "@/lib/format";
import { saveFirst } from "@/lib/score";
import { useLens } from "@/lib/store";
import { FACTORS, type FactorId } from "@/lib/types";

/** What each signal measures, and what earns full marks. Matches lib/score.ts. */
const HOW: Record<FactorId, string> = {
  usage: "Full marks at 8 logins per seat a month with every feature in use.",
  engagement: "Full marks for a 10 out of 10 survey score after two years as a customer.",
  billing: "Full marks with no declined payments in 90 days. One drops it to 55, two to 25.",
  support: "Full marks with no tickets. One ticket for every three seats in 90 days roughly halves it.",
  relationship: "Full marks when reviewed in the last 45 days, falling to zero at 240 days.",
};

export function ScoringView() {
  const { weights, setWeights, thresholds, setThresholds, resetDefaults, scored, summary } = useLens();
  const total = Object.values(weights).reduce((s, w) => s + w, 0);
  const top = saveFirst(scored, 3);

  return (
    <>
      <Intro
        title="How Accounts Are Scored"
        actions={
          <button type="button" className="s-btn" onClick={resetDefaults}>
            Reset to Defaults
          </button>
        }
      >
        Five signals make up each health score. Move a slider and every account is scored again right away.
      </Intro>

      <div className="mb-10 grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="s-card">
          <h2>How Much Each Signal Counts</h2>
          <div className="mt-4 grid gap-5">
            {FACTORS.map((f) => (
              <Slider
                key={f.id}
                label={f.label}
                hint={HOW[f.id]}
                value={weights[f.id]}
                min={0}
                max={60}
                step={5}
                shown={`${total > 0 ? Math.round((weights[f.id] / total) * 100) : 0}% of score`}
                onChange={(v) => setWeights({ ...weights, [f.id]: v })}
              />
            ))}
          </div>
          {total === 0 && (
            <p className="mb-0 mt-4 font-medium text-bad">Give at least one signal some weight to score accounts.</p>
          )}
        </section>

        <div className="grid gap-5 lg:sticky lg:top-20">
          <section className="s-card">
            <h2>Where the Lines Are</h2>
            <div className="mt-4 grid gap-5">
              <Slider
                label="At Risk Below"
                value={thresholds.risk}
                min={10}
                max={65}
                shown={String(thresholds.risk)}
                onChange={(risk) => setThresholds({ ...thresholds, risk })}
              />
              <Slider
                label="Healthy From"
                value={thresholds.healthy}
                min={30}
                max={95}
                shown={String(thresholds.healthy)}
                onChange={(healthy) =>
                  setThresholds({ risk: Math.min(thresholds.risk, healthy - 5), healthy })
                }
              />
            </div>
          </section>

          <section className="s-card" aria-live="polite">
            <h2>Result</h2>
            <p className="num m-0 mt-2">
              <strong className="text-[28px] font-semibold tracking-tight">{money(summary.atRiskMrr)}</strong>{" "}
              <span className="text-dim">a month at risk</span>
            </p>
            <ul className="num m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
              {(["At Risk", "Watch", "Healthy"] as const).map((b) => (
                <li key={b} className="flex items-center gap-2">
                  <StatusPill bucket={b} />
                  <b className="font-semibold">{summary.counts[b]}</b>
                </li>
              ))}
            </ul>
            <p className="mb-0 mt-3 text-dim">
              {top.length > 0 ? `Save first: ${top.map((a) => a.name).join(", ")}.` : "No account is at risk."}{" "}
              <Link href="/" className="font-medium text-brand underline underline-offset-4">
                Open Overview
              </Link>
            </p>
          </section>
        </div>
      </div>
    </>
  );
}

function Slider({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  shown,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  shown: string;
  onChange: (n: number) => void;
}) {
  const id = useId();
  const fill = ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <output htmlFor={id} className="num font-semibold text-brand">
          {shown}
        </output>
      </div>
      {hint && <p className="m-0 text-[14px] text-dim">{hint}</p>}
      <input
        id={id}
        type="range"
        className="slider"
        style={{ "--fill": `${fill}%` } as React.CSSProperties}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
