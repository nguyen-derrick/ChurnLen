"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { BUCKET_COLOR, Change, HealthLine, IconClose, ScoreRing, StatusPill, healthRange } from "@/components/bits";
import { moneyFull } from "@/lib/format";
import { bucketFor, healthChange, nextStep } from "@/lib/score";
import { useLens } from "@/lib/store";
import { FACTORS, type ScoredAccount } from "@/lib/types";

/** One account in full: score, next step, reasons, and the figures behind them. */
export function AccountDrawer({ account: a, onClose }: { account: ScoredAccount; onClose: () => void }) {
  const { thresholds } = useLens();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Dialog manners: focus moves in and comes back, Escape closes, Tab stays
  // inside, and the page behind does not scroll.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const stops = panelRef.current.querySelectorAll<HTMLElement>("button, [href], [tabindex='0']");
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  const change = healthChange(a);
  const reasons = a.drivers.filter((d) => d.penalty >= 0.5);
  const perSeat = a.seats > 0 ? a.logins30 / a.seats : 0;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onClick={onClose}>
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-name"
        onClick={(e) => e.stopPropagation()}
        className="drawer h-full w-full max-w-[520px] overflow-y-auto bg-page p-5 shadow-2xl sm:border-l sm:border-edge sm:p-7"
      >
        <div className="flex items-start gap-4">
          <ScoreRing score={a.score} bucket={a.bucket} size={68} />
          <div className="min-w-0 flex-1">
            <h2 id="account-name" className="m-0 text-[22px] font-semibold leading-tight tracking-tight">
              {a.name}
            </h2>
            <p className="num m-0 mt-1 text-dim">
              {moneyFull(a.mrr)} a month, {a.tier} plan
            </p>
            <div className="mt-1.5">
              <StatusPill bucket={a.bucket} />
            </div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close details" className="s-theme shrink-0">
            <IconClose />
          </button>
        </div>

        <section className="mt-5 rounded-2xl bg-brand-soft p-4">
          <h3 className="m-0 text-[15px] font-semibold text-brand">Next Step</h3>
          <p className="m-0 mt-1 text-[16px]">{nextStep(a)}</p>
        </section>

        {a.history && change && (
          <section className="s-card mt-4">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h3 className="m-0 text-[16px] font-semibold">Health, Last 12 Weeks</h3>
              <span className="num text-[14px] text-dim">
                <Change pct={change.pct} className="text-[16px]" /> ({change.from} to {change.to})
              </span>
            </div>
            <HealthLine
              history={a.history}
              line={thresholds.risk}
              height={84}
              {...healthRange([a.history], thresholds.risk)}
            />
            <p className="m-0 mt-3 text-[14px] text-dim">
              The dashed line is {thresholds.risk}. Below it, an account is at risk.
            </p>
          </section>
        )}

        {reasons.length > 0 && (
          <section className="s-card mt-4">
            <h3 className="m-0 text-[16px] font-semibold">What Is Lowering the Score</h3>
            <ul className="m-0 mt-2 list-none p-0">
              {reasons.map((d) => (
                <li key={d.factor} className="flex items-baseline justify-between gap-4 border-edge py-2.5 [&+&]:border-t">
                  <span>{d.text}</span>
                  <span className="num shrink-0 font-semibold text-bad">−{d.penalty.toFixed(0)} points</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="s-card mt-4">
          <h3 className="m-0 text-[16px] font-semibold">Score by Signal, Out of 100</h3>
          <dl className="m-0 mt-3 grid gap-3">
            {FACTORS.map((f) => {
              const value = a.subscores[f.id];
              return (
                <div key={f.id} className="grid grid-cols-[132px_1fr_34px] items-center gap-3">
                  <dt>{f.label}</dt>
                  <dd className="bar m-0" aria-hidden="true">
                    <span style={{ width: `${value}%`, background: BUCKET_COLOR[bucketFor(value, thresholds)] }} />
                  </dd>
                  <dd className="num m-0 text-right font-semibold">{value}</dd>
                </div>
              );
            })}
          </dl>
        </section>

        <section className="s-card mt-4">
          <h3 className="m-0 text-[16px] font-semibold">Account Data</h3>
          <dl className="m-0 mt-3 grid grid-cols-2 gap-x-5 gap-y-3">
            <Fact label="Seats" value={a.seats.toLocaleString("en-US")} />
            <Fact label="Customer for" value={`${a.tenureMonths} months`} />
            <Fact label="Logins per seat, 30 days" value={perSeat.toFixed(1)} />
            <Fact label="Features used" value={`${Math.round(a.featureAdoptionPct)}%`} />
            <Fact label="Survey score" value={`${a.nps} out of 10`} />
            <Fact label="Last review" value={`${a.lastQbrDays} days ago`} />
            <Fact label="Support tickets, 90 days" value={String(a.tickets90)} />
            <Fact label="Declined payments, 90 days" value={String(a.paymentFailures)} />
          </dl>
        </section>
      </aside>
    </div>,
    document.body,
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[13px] text-dim">{label}</dt>
      <dd className="num m-0 font-medium">{value}</dd>
    </div>
  );
}
