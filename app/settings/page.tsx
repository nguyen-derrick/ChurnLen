"use client";

import { useRef, useState } from "react";
import {
  CSV_COLUMNS,
  accountsToCsv,
  downloadCsv,
  parseAccountsCsv,
} from "@/lib/csv";
import {
  Button,
  LabeledSlider,
  Panel,
  PanelDivider,
  PanelHeader,
  StatusBadge,
  inputClass,
} from "@/components/ds";
import { IconDownload, IconReset, IconUpload } from "@/components/ds/icons";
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
  const band = thresholds.healthy - thresholds.risk;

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
    setCsvOk(
      `Loaded ${parsed.length} accounts from ${file.name}. Parsed and scored in this browser — nothing left the page.`,
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-1">
          Settings
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-normal text-ink-2">
          Weights and thresholds rescore the whole book as you drag them. This
          is the model, exposed — the point of a weighted score is that you can
          argue with it in a meeting and then change it.
        </p>
      </header>

      {/* Weights --------------------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="Factor weights"
          subtitle="How much each signal contributes to the composite score"
          actions={
            <span
              className={`text-xs font-medium tabular-nums ${
                totalWeight === 100 ? "text-ink-2" : "text-warning-ink"
              }`}
            >
              total {totalWeight}%
            </span>
          }
        />

        {totalWeight !== 100 ? (
          <p className="mt-3 rounded-md border border-warning/45 bg-warning/10 p-2.5 text-xs leading-snug text-ink-2">
            These do not sum to 100, so they are normalized at scoring time. The
            relative sizes are what matter, not the absolute numbers.
          </p>
        ) : null}

        <div className="mt-5 space-y-5">
          {FACTORS.map((f) => (
            <LabeledSlider
              key={f.id}
              label={f.label}
              hint={f.blurb}
              value={weights[f.id]}
              min={0}
              max={60}
              step={5}
              format={(n) => `${n}%`}
              onChange={(v) =>
                setWeights({ ...weights, [f.id]: v } as Record<FactorId, number>)
              }
            />
          ))}
        </div>
      </Panel>

      {/* Thresholds ------------------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="Bucket thresholds"
          subtitle="Where the score is cut into Healthy, Watch and At Risk"
        />

        <div className="mt-4 flex flex-wrap items-end gap-6">
          <label className="flex flex-col text-xs font-medium text-ink-1">
            <span>Healthy at or above</span>
            <input
              type="number"
              min={thresholds.risk + 1}
              max={100}
              value={thresholds.healthy}
              onChange={(e) =>
                setThresholds({ ...thresholds, healthy: Number(e.target.value) })
              }
              className={`${inputClass} mt-1.5 w-24 text-right tabular-nums`}
            />
          </label>
          <label className="flex flex-col text-xs font-medium text-ink-1">
            <span>At Risk below</span>
            <input
              type="number"
              min={1}
              max={thresholds.healthy - 1}
              value={thresholds.risk}
              onChange={(e) =>
                setThresholds({ ...thresholds, risk: Number(e.target.value) })
              }
              className={`${inputClass} mt-1.5 w-24 text-right tabular-nums`}
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <StatusBadge tone="good" size="sm">
            {summary.counts.Healthy} healthy
          </StatusBadge>
          <StatusBadge tone="warning" size="sm">
            {summary.counts.Watch} watch
          </StatusBadge>
          <StatusBadge tone="critical" size="sm">
            {summary.counts["At Risk"]} at risk
          </StatusBadge>
          <span className="text-xs text-ink-3">
            Watch band is {band} point{band === 1 ? "" : "s"} wide
          </span>
        </div>

        <PanelDivider className="my-4" />

        <Button variant="ghost" size="sm" onClick={resetDefaults}>
          <IconReset size={13} />
          Reset weights and thresholds
        </Button>
      </Panel>

      {/* Data ------------------------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="Data"
          subtitle={`${accounts.length} accounts · ${
            source.kind === "csv" ? source.label : `synthetic, seed ${source.seed}`
          }`}
        />

        <p className="mt-3 max-w-2xl text-xs leading-normal text-ink-2">
          Uploads are parsed and scored in this browser. Nothing is transmitted,
          and the only copy outside this page is in this browser&rsquo;s local
          storage, which the last button here clears.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={regenerate}>
            Regenerate synthetic book
          </Button>

          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = "";
            }}
          />
          <Button onClick={() => fileRef.current?.click()}>
            <IconUpload size={14} />
            Upload CSV
          </Button>

          <Button
            onClick={() =>
              downloadCsv(
                "churnlens-sample.csv",
                accountsToCsv(accounts.slice(0, 40)),
              )
            }
          >
            <IconDownload size={14} />
            Download sample CSV
          </Button>

          <Button variant="danger" onClick={clearStored}>
            Clear stored data
          </Button>
        </div>

        {csvOk ? (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-good/35 bg-good/10 p-3">
            <StatusBadge tone="good" size="sm">
              Loaded
            </StatusBadge>
            <p className="text-xs leading-snug text-ink-2">{csvOk}</p>
          </div>
        ) : null}

        {csvErrors.length > 0 ? (
          <div
            role="alert"
            className="mt-4 rounded-md border border-warning/45 bg-warning/10 p-3"
          >
            <StatusBadge tone="warning" size="sm">
              {csvErrors.length} issue{csvErrors.length === 1 ? "" : "s"}
            </StatusBadge>
            <ul className="mt-2 space-y-1">
              {csvErrors.slice(0, 5).map((e) => (
                <li key={e} className="text-micro leading-snug text-ink-2">
                  {e}
                </li>
              ))}
              {csvErrors.length > 5 ? (
                <li className="text-micro text-ink-3">
                  …and {csvErrors.length - 5} more.
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}

        <PanelDivider className="my-4" />

        <h3 className="text-xs font-semibold text-ink-1">Expected CSV columns</h3>
        <pre className="mt-2 whitespace-pre-wrap break-all rounded-md border border-line bg-surface-2 p-3 font-mono text-micro leading-relaxed text-ink-2">
{CSV_COLUMNS.join(",")}
        </pre>
        <p className="mt-2 text-micro leading-snug text-ink-3">
          Only <code className="font-mono text-ink-2">name</code> and{" "}
          <code className="font-mono text-ink-2">mrr</code> are required; missing
          columns get neutral defaults rather than zeros, so a partial export
          does not score every account as a disaster. Header aliases from common
          CRM exports are recognized (account, plan, licenses, logins,
          days_since_qbr…), and currency symbols and percent signs are stripped.
        </p>
      </Panel>
    </div>
  );
}
