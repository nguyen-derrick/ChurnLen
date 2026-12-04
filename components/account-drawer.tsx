"use client";

import { useEffect, useRef } from "react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";
import {
  BUCKET_INK,
  BucketChip,
  formatMrr,
  formatMrrFull,
} from "@/components/bucket";
import { Panel, StatusBadge, type Tone } from "@/components/ds";
import { playbook } from "@/lib/score";
import { useLens } from "@/lib/store";
import { FACTORS, type ScoredAccount } from "@/lib/types";

const SEVERITY_TONE: Record<"high" | "medium" | "low", Tone> = {
  high: "critical",
  medium: "warning",
  low: "neutral",
};

function subscoreTone(value: number): Tone {
  if (value >= 70) return "good";
  if (value >= 40) return "warning";
  return "critical";
}

export function AccountDrawer({
  account: a,
  onClose,
}: {
  account: ScoredAccount;
  onClose: () => void;
}) {
  const { weights } = useLens();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  /**
   * Dialog behavior the previous version was missing entirely: Escape to
   * close, focus moved into the panel on open and returned to wherever it was
   * on close, and Tab kept inside while it is open. A dialog you cannot close
   * or escape from with a keyboard is not usable without a mouse.
   */
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    // Stop the page behind the drawer scrolling under it.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const radarData = FACTORS.map((f) => ({
    factor: f.label,
    value: a.subscores[f.id],
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        ref={panelRef}
        className="h-full w-full max-w-lg overflow-y-auto border-l border-line-strong bg-plane p-5 shadow-e3 md:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Score breakdown for ${a.name}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink-1">
              {a.name}
            </h2>
            <p className="mt-1 text-xs text-ink-2">
              {a.tier} · {formatMrrFull(a.mrr)} MRR ·{" "}
              {a.seats.toLocaleString("en-US")} seats
            </p>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close score breakdown"
            className="-mr-1 -mt-1 rounded-md p-1.5 text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-1"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Score ---------------------------------------------------------- */}
        <div className="mt-5 flex items-center gap-5 rounded-lg border border-line bg-surface-1 p-5 shadow-e1">
          <div
            className={`text-3xl font-semibold leading-none tracking-[-0.03em] ${BUCKET_INK[a.bucket]}`}
          >
            {a.score}
          </div>
          <div className="min-w-0">
            <BucketChip bucket={a.bucket} />
            <p className="mt-1.5 text-xs leading-snug text-ink-2">
              Weighted blend of five subscores. Every point is traceable to the
              weights in Settings.
            </p>
          </div>
        </div>

        {/* Drivers -------------------------------------------------------- */}
        <section className="mt-5" aria-labelledby="drawer-drivers">
          <h3
            id="drawer-drivers"
            className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-2"
          >
            Top drivers
          </h3>
          <ul className="mt-2.5 space-y-2">
            {a.drivers.map((d) => (
              <li
                key={d.factor}
                className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface-1 p-3"
              >
                <span className="text-sm leading-snug text-ink-1">{d.text}</span>
                <StatusBadge tone={SEVERITY_TONE[d.severity]} size="sm">
                  −{d.penalty.toFixed(1)} pts
                </StatusBadge>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-micro leading-snug text-ink-3">
            Each figure is the weighted points that factor is costing right now,
            so fixing the top driver recovers exactly that many points.
          </p>
        </section>

        {/* Subscores ------------------------------------------------------ */}
        <Panel className="mt-5" as="section">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-2">
            Subscores
          </h3>

          <div className="mt-2 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="70%">
                <PolarGrid stroke="var(--line-strong)" />
                <PolarAngleAxis
                  dataKey="factor"
                  tick={{ fill: "var(--ink-2)", fontSize: 10 }}
                />
                {/* Fixing the radius domain to 0-100 matters: left to auto,
                    Recharts rescales per account and two accounts with very
                    different subscores draw the identical shape. */}
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  dataKey="value"
                  stroke="var(--accent)"
                  fill="var(--accent)"
                  fillOpacity={0.22}
                  isAnimationActive={false}
                  className="viz-mark"
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* The radar is the overview; this list is the accessible version
              of the same five numbers. */}
          <dl className="mt-1 space-y-2">
            {FACTORS.map((f) => {
              const value = a.subscores[f.id];
              const tone = subscoreTone(value);
              return (
                <div key={f.id} className="flex items-center gap-3">
                  <dt className="w-32 shrink-0 text-xs text-ink-2">{f.label}</dt>
                  <dd className="flex flex-1 items-center gap-3">
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3"
                      role="img"
                      aria-label={`${f.label}: ${value} out of 100`}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${value}%`,
                          backgroundColor: `var(--${tone})`,
                        }}
                      />
                    </div>
                    <span className="w-20 shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-ink-1">
                      {value}
                      <span className="text-ink-3"> · {weights[f.id]}%</span>
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </Panel>

        {/* Raw fields ----------------------------------------------------- */}
        <Panel className="mt-5" as="section">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-2">
            Underlying fields
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
            <Field label="Logins (30d)" value={a.logins30.toLocaleString("en-US")} />
            <Field label="Feature adoption" value={`${a.featureAdoptionPct}%`} />
            <Field label="NPS" value={`${a.nps}/10`} />
            <Field label="Tenure" value={`${a.tenureMonths} months`} />
            <Field label="Tickets (90d)" value={`${a.tickets90}`} />
            <Field label="Payment failures" value={`${a.paymentFailures}`} />
            <Field label="Last QBR" value={`${a.lastQbrDays} days ago`} />
            <Field label="MRR per seat" value={formatMrr(a.mrr / Math.max(1, a.seats))} />
          </dl>
        </Panel>

        {/* Playbook ------------------------------------------------------- */}
        <section className="mt-5 rounded-lg border-l-2 border-accent bg-accent-wash p-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-accent-ink">
            Suggested play
          </h3>
          <p className="mt-1.5 text-sm leading-normal text-ink-1">{playbook(a)}</p>
        </section>
      </aside>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-sm tabular-nums text-ink-1">{value}</dd>
    </div>
  );
}
