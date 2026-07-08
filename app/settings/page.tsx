"use client";

import { useRef, useState } from "react";
import { accountsToCsv, downloadCsv, parseAccountsCsv, CSV_COLUMNS } from "@/lib/csv";
import { useLens } from "@/lib/store";
import { FACTORS, type FactorId } from "@/lib/types";

export default function SettingsPage() {
  const {
    weights,
    setWeights,
    thresholds,
    setThresholds,
    regenerate,
    accounts,
    loadCsv,
    resetDefaults,
    clearStored,
    source,
    summary,
  } = useLens();
  const fileRef = useRef<HTMLInputElement>(null);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvOk, setCsvOk] = useState<string | null>(null);

  const totalWeight = Object.values(weights).reduce((s, w) => s + w, 0);

  const onFile = async (file: File) => {
    const text = await file.text();
    const { accounts: parsed, errors } = parseAccountsCsv(text);
    if (parsed.length === 0) {
      setCsvErrors(errors.length ? errors : ["No parseable rows."]);
      setCsvOk(null);
      return;
    }
    loadCsv(parsed, file.name);
    setCsvErrors(errors);
    setCsvOk(`Loaded ${parsed.length} accounts from ${file.name}. Scored instantly, all in-browser.`);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-lg font-medium tracking-tight text-ink">Settings</h1>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-dim">
          Weights and thresholds rescore the whole book live. Edits persist in
          this browser only.
        </p>
      </div>

      {/* Weights */}
      <section className="space-y-4 rounded-lg border border-edge bg-panel/60 p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-ink">Factor weights</h2>
          <span
            className={`font-mono text-xs ${totalWeight === 100 ? "text-ink-faint" : "text-watch"}`}
          >
            total {totalWeight}%{totalWeight !== 100 && " · normalized at scoring time"}
          </span>
        </div>
        {FACTORS.map((f) => (
          <div key={f.id}>
            <div className="flex items-baseline justify-between">
              <label htmlFor={`w-${f.id}`} className="text-sm text-ink">
                {f.label}
              </label>
              <span className="font-mono text-sm text-ink">{weights[f.id]}%</span>
            </div>
            <input
              id={`w-${f.id}`}
              type="range"
              min={0}
              max={60}
              step={5}
              value={weights[f.id]}
              onChange={(e) =>
                setWeights({ ...weights, [f.id]: Number(e.target.value) } as Record<
                  FactorId,
                  number
                >)
              }
              className="mt-1.5 w-full"
            />
            <p className="mt-1 text-xs text-ink-faint">{f.blurb}</p>
          </div>
        ))}
      </section>

      {/* Thresholds */}
      <section className="space-y-4 rounded-lg border border-edge bg-panel/60 p-5">
        <h2 className="text-sm font-medium text-ink">Bucket thresholds</h2>
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-sm text-ink">
            Healthy at
            <input
              type="number"
              min={thresholds.risk + 1}
              max={100}
              value={thresholds.healthy}
              onChange={(e) =>
                setThresholds({ ...thresholds, healthy: Number(e.target.value) })
              }
              className="w-20 rounded-md border border-edge bg-surface px-2 py-1.5 text-right font-mono text-sm text-ink focus-visible:border-accent focus-visible:outline-none"
            />
            +
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            At Risk below
            <input
              type="number"
              min={1}
              max={thresholds.healthy - 1}
              value={thresholds.risk}
              onChange={(e) => setThresholds({ ...thresholds, risk: Number(e.target.value) })}
              className="w-20 rounded-md border border-edge bg-surface px-2 py-1.5 text-right font-mono text-sm text-ink focus-visible:border-accent focus-visible:outline-none"
            />
          </label>
        </div>
        <p className="text-xs text-ink-dim">
          Current split: {summary.counts.Healthy} healthy · {summary.counts.Watch} watch ·{" "}
          {summary.counts["At Risk"]} at risk
        </p>
        <button
          onClick={resetDefaults}
          className="rounded-md border border-edge px-3 py-1.5 text-xs text-ink-dim transition-colors hover:text-ink active:scale-[0.98]"
        >
          Reset weights and thresholds
        </button>
      </section>

      {/* Data */}
      <section className="space-y-4 rounded-lg border border-edge bg-panel/60 p-5">
        <h2 className="text-sm font-medium text-ink">Data</h2>
        <p className="text-xs leading-relaxed text-ink-dim">
          Current book:{" "}
          <span className="font-mono text-ink">
            {source.kind === "csv" ? source.label : `synthetic (seed ${source.seed})`}
          </span>{" "}
          · {accounts.length} accounts. Uploads are parsed and scored locally;
          nothing is transmitted or logged anywhere.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={regenerate}
            className="rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-surface transition-transform active:scale-[0.98]"
          >
            Regenerate synthetic data
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-md border border-edge px-3 py-1.5 text-xs text-ink-dim transition-colors hover:border-edge-strong hover:text-ink active:scale-[0.98]"
          >
            Upload CSV
          </button>
          <button
            onClick={() => downloadCsv("churnlens-sample.csv", accountsToCsv(accounts.slice(0, 40)))}
            className="rounded-md border border-edge px-3 py-1.5 text-xs text-ink-dim transition-colors hover:border-edge-strong hover:text-ink active:scale-[0.98]"
          >
            Download sample CSV
          </button>
          <button
            onClick={clearStored}
            className="rounded-md border border-risk/40 px-3 py-1.5 text-xs text-risk transition-colors hover:bg-risk/10 active:scale-[0.98]"
          >
            Clear stored data
          </button>
        </div>

        {csvOk && (
          <p className="rounded-md border border-healthy/40 bg-healthy/10 p-3 text-xs text-healthy">
            {csvOk}
          </p>
        )}
        {csvErrors.length > 0 && (
          <ul className="space-y-1 rounded-md border border-watch/40 bg-watch/10 p-3 text-xs text-watch">
            {csvErrors.slice(0, 5).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
            {csvErrors.length > 5 && <li>…and {csvErrors.length - 5} more.</li>}
          </ul>
        )}

        <div className="rounded-md border border-edge bg-surface p-3">
          <div className="text-xs text-ink-faint">Expected CSV columns</div>
          <code className="mt-1 block break-words font-mono text-[11px] leading-relaxed text-ink-dim">
            {CSV_COLUMNS.join(", ")}
          </code>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">
            Common aliases work too (account, plan, licenses, logins,
            days_since_qbr…). Only name and mrr are required; missing columns
            get neutral defaults.
          </p>
        </div>
      </section>
    </div>
  );
}
