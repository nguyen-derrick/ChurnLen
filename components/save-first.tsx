"use client";

import Link from "next/link";
import { useState } from "react";
import { AccountDrawer } from "@/components/account-drawer";
import { Change, HealthLine, ScoreRing, healthRange } from "@/components/bits";
import { money, plural } from "@/lib/format";
import { healthChange, nextStep, riskChange, saveFirst, shortReasons } from "@/lib/score";
import { useLens } from "@/lib/store";

/** The answer: which accounts to save first, why, and what to do next. */
export function SaveFirst() {
  const { scored, summary, thresholds, source } = useLens();
  const [openId, setOpenId] = useState<string | null>(null);

  const atRisk = saveFirst(scored);
  const rows = atRisk.slice(0, 3);
  const held = rows.reduce((s, a) => s + a.mrr, 0);
  const heldShare = summary.atRiskMrr > 0 ? (held / summary.atRiskMrr) * 100 : 0;
  const change = riskChange(summary);
  const range = healthRange(rows.map((a) => a.history), thresholds.risk);
  const open = rows.find((a) => a.id === openId);

  const takeaway =
    atRisk.length > rows.length
      ? `These ${rows.length} accounts hold ${heldShare.toFixed(0)}% of the monthly revenue at risk.`
      : atRisk.length > 0
        ? atRisk.length === 1
          ? "One account is at risk."
          : `${atRisk.length} accounts are at risk, largest monthly revenue first.`
        : "No account is at risk right now.";

  return (
    <section className="save" aria-labelledby="save-title">
      <div className="save-top">
        <div>
          <h2 id="save-title">Save These First</h2>
          <p>{takeaway}</p>
        </div>
        <div className="save-total">
          <strong>{money(summary.atRiskMrr)}</strong>
          <small>
            <span className="block text-ink">Monthly revenue at risk</span>
            {change === null ? (
              `${plural(atRisk.length, "account")} of ${scored.length}`
            ) : (
              <>
                <Change pct={change} upIsGood={false} /> in 12 weeks
              </>
            )}
          </small>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="save-list p-6">
          <p>
            Every account scores {thresholds.risk} or more.{" "}
            <Link href="/accounts?bucket=Watch" className="font-medium text-brand underline underline-offset-4">
              See accounts to watch
            </Link>
          </p>
        </div>
      ) : (
        <div className="save-list">
          <div className="save-head" aria-hidden="true">
            <span>Health</span>
            <span>Account</span>
            <span>Last 12 Weeks</span>
            <span>Change</span>
            <span>Main Reason</span>
            <span>Next Step</span>
            <span className="invisible h-0 px-4 text-[15px]">Details</span>
          </div>
          <ol className="m-0 list-none p-0">
            {rows.map((a) => {
              const delta = healthChange(a);
              const why = shortReasons(a);
              return (
                <li key={a.id} className="save-row">
                  <span style={{ gridArea: "ring" }}>
                    <ScoreRing score={a.score} bucket={a.bucket} />
                  </span>
                  <div style={{ gridArea: "acct" }} className="min-w-0">
                    <b className="text-[17px]">{a.name}</b>
                    <span className="num text-dim">{money(a.mrr)} a month</span>
                  </div>
                  <div style={{ gridArea: "line" }}>
                    {a.history ? (
                      <HealthLine history={a.history} line={thresholds.risk} {...range} />
                    ) : (
                      <span className="cap">No history in this file</span>
                    )}
                  </div>
                  <div style={{ gridArea: "chg" }} className="max-[1139px]:text-right">
                    {delta ? (
                      <>
                        <Change pct={delta.pct} className="text-[17px]" />
                        <span className="cap num">
                          {delta.from} to {delta.to}
                        </span>
                      </>
                    ) : null}
                  </div>
                  <div style={{ gridArea: "why" }} className="why">
                    <span className="cap">Main Reason</span>
                    <b>{why.title}</b>
                    <span className="block text-[14px] leading-snug text-dim">{why.detail}</span>
                    {why.also && <span className="block text-[14px] leading-snug text-dim">Also {why.also}</span>}
                  </div>
                  <div style={{ gridArea: "next" }} className="next">
                    <span className="cap">Next Step</span>
                    <span className="block leading-snug">{nextStep(a)}</span>
                  </div>
                  <div style={{ gridArea: "go" }}>
                    <button type="button" className="s-btn open w-full" onClick={() => setOpenId(a.id)}>
                      Details<span className="sr-only"> for {a.name}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <p className="save-foot">
        {source.kind === "csv" ? `From ${source.label}.` : `Sample data: ${scored.length} made-up accounts.`}{" "}
        {rows.length > 0 &&
          `A health score below ${thresholds.risk}${rows.some((a) => a.history) ? " (dashed line)" : ""} is at risk.`}
      </p>

      {open && <AccountDrawer account={open} onClose={() => setOpenId(null)} />}
    </section>
  );
}
