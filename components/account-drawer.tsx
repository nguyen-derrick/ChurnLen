"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";
import { BucketChip, formatMrr } from "@/components/bucket";
import { playbook } from "@/lib/score";
import { useLens } from "@/lib/store";
import { FACTORS, type ScoredAccount } from "@/lib/types";

export function AccountDrawer({
  account: a,
  onClose,
}: {
  account: ScoredAccount;
  onClose: () => void;
}) {
  const { weights } = useLens();
  const radarData = FACTORS.map((f) => ({
    factor: f.label,
    value: a.subscores[f.id],
  }));

  const scoreTone =
    a.bucket === "Healthy" ? "text-healthy" : a.bucket === "Watch" ? "text-watch" : "text-risk";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="h-full w-full max-w-lg overflow-y-auto border-l border-edge-strong bg-panel p-6 shadow-2xl shadow-black/50"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Account ${a.name}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-medium text-ink">{a.name}</h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-ink-dim">
              <span>{a.tier}</span>
              <span>·</span>
              <span className="font-mono">{formatMrr(a.mrr)} MRR</span>
              <span>·</span>
              <span>{a.seats.toLocaleString("en-US")} seats</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-ink-faint transition-colors hover:text-ink"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Score + bucket */}
        <div className="mt-5 flex items-center gap-4 rounded-lg border border-edge bg-surface p-4">
          <div className={`font-mono text-4xl tracking-tight ${scoreTone}`}>{a.score}</div>
          <div>
            <BucketChip bucket={a.bucket} />
            <p className="mt-1 text-xs text-ink-faint">
              Weighted blend of five subscores; weights live in Settings
            </p>
          </div>
        </div>

        {/* Drivers */}
        <section className="mt-5">
          <h3 className="text-xs text-ink-faint">Top drivers</h3>
          <ul className="mt-2 space-y-2">
            {a.drivers.map((d) => {
              const tone =
                d.severity === "high"
                  ? "border-risk/40 text-risk"
                  : d.severity === "medium"
                    ? "border-watch/40 text-watch"
                    : "border-edge text-ink-faint";
              return (
                <li
                  key={d.factor}
                  className="flex items-center justify-between gap-3 rounded-md border border-edge bg-surface p-3"
                >
                  <span className="text-sm leading-snug text-ink">{d.text}</span>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[11px] ${tone}`}
                  >
                    −{d.penalty.toFixed(1)} pts
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Radar + breakdown */}
        <section className="mt-5 rounded-lg border border-edge bg-surface p-3">
          <h3 className="px-1 text-xs text-ink-faint">Subscores</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="var(--color-edge-strong)" />
                <PolarAngleAxis
                  dataKey="factor"
                  tick={{ fill: "var(--color-ink-dim)", fontSize: 11 }}
                />
                <Radar
                  dataKey="value"
                  stroke="var(--color-accent)"
                  fill="var(--color-accent)"
                  fillOpacity={0.22}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 px-1 pb-1">
            {FACTORS.map((f) => (
              <div key={f.id} className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-xs text-ink-dim">{f.label}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-edge">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${a.subscores[f.id]}%`,
                      backgroundColor:
                        a.subscores[f.id] >= 70
                          ? "var(--color-healthy)"
                          : a.subscores[f.id] >= 40
                            ? "var(--color-watch)"
                            : "var(--color-risk)",
                    }}
                  />
                </div>
                <span className="w-20 shrink-0 whitespace-nowrap text-right font-mono text-xs text-ink">
                  {a.subscores[f.id]}
                  <span className="text-ink-faint"> ·{weights[f.id]}%</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Raw fields */}
        <section className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-edge bg-surface p-4 text-sm">
          <Field label="Logins (30d)" value={a.logins30.toLocaleString("en-US")} />
          <Field label="Feature adoption" value={`${a.featureAdoptionPct}%`} />
          <Field label="NPS" value={`${a.nps}/10`} />
          <Field label="Tenure" value={`${a.tenureMonths} months`} />
          <Field label="Tickets (90d)" value={`${a.tickets90}`} />
          <Field label="Payment failures" value={`${a.paymentFailures}`} />
          <Field label="Last QBR" value={`${a.lastQbrDays} days ago`} />
          <Field label="Account ID" value={a.id} mono />
        </section>

        {/* Playbook */}
        <section className="mt-5 rounded-lg border border-accent/30 bg-accent/5 p-4">
          <h3 className="text-xs font-medium text-accent">Suggested play</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink">{playbook(a)}</p>
        </section>
      </aside>
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className={`mt-0.5 text-ink ${mono ? "font-mono text-xs" : "text-sm"}`}>{value}</dd>
    </div>
  );
}
