"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { IconDownload, IconUpload } from "@/components/bits";
import { Intro } from "@/components/shell";
import { accountsToCsv, downloadCsv, parseAccountsCsv } from "@/lib/csv";
import { plural } from "@/lib/format";
import { useLens } from "@/lib/store";

const COLUMNS: [string, string][] = [
  ["Account Name", "Required"],
  ["MRR or Monthly Revenue", "Required"],
  ["Plan", "Starter, Growth or Enterprise"],
  ["Seats", "Also Users or Licenses"],
  ["Logins", "Last 30 days"],
  ["Feature Adoption %", "Share of features used"],
  ["NPS", "Survey score, 0 to 10"],
  ["Tenure Months", "How long a customer"],
  ["Tickets", "Last 90 days"],
  ["Declined Payments", "Last 90 days"],
  ["Days Since QBR", "Or Days Since Last Review"],
];

export function ImportView() {
  const { accounts, source, loadCsv, regenerate, clearStored } = useLens();
  const fileRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  const onFile = async (file: File) => {
    let text: string;
    try {
      text = await file.text();
    } catch {
      setDone(null);
      setNotes([`${file.name} could not be opened. Try exporting it again.`]);
      return;
    }
    const result = parseAccountsCsv(text);
    setNotes(result.errors);
    if (result.accounts.length === 0) {
      setDone(null);
      return;
    }
    loadCsv(result.accounts, file.name);
    setDone(`${plural(result.accounts.length, "account")} imported from ${file.name}.`);
  };

  const act = (run: () => void, message: string) => () => {
    run();
    setNotes([]);
    setDone(message);
  };

  return (
    <>
      <Intro title="Import Accounts">
        Upload a Salesforce report, or a CSV file from any CRM. The file is read in your browser and never sent
        anywhere.
      </Intro>

      <section
        className={`flex flex-col items-center rounded-[20px] border-2 border-dashed px-5 py-9 text-center transition-colors ${
          over ? "border-brand bg-brand-soft" : "border-edge-2 bg-panel"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer.files[0];
          if (file) void onFile(file);
        }}
      >
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <IconUpload size={26} />
        </span>
        <h2 className="m-0 mt-3 text-[20px] font-semibold tracking-tight">Drop Your File Here</h2>
        <p className="m-0 mt-1 text-dim">A .csv file with one account per row</p>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label="Accounts file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onFile(file);
            e.target.value = "";
          }}
        />
        <button type="button" className="s-btn s-btn-main mt-4" onClick={() => fileRef.current?.click()}>
          Choose File
        </button>
      </section>

      <div aria-live="polite">
        {done && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-(--s-good-soft) px-5 py-3.5">
            <span className="font-medium text-good">{done}</span>
            <Link href="/" className="s-btn">
              See Who to Save First
            </Link>
          </div>
        )}
        {notes.length > 0 && (
          <div className="mt-4 rounded-2xl bg-(--s-warn-soft) px-5 py-3.5 text-(--s-warn)">
            <b className="font-semibold">{done ? "Worth Checking" : "This File Could Not Be Read"}</b>
            <ul className="m-0 mt-1 list-none p-0">
              {notes.slice(0, 5).map((n) => (
                <li key={n}>{n}</li>
              ))}
              {notes.length > 5 && <li>And {notes.length - 5} more like this.</li>}
            </ul>
          </div>
        )}
      </div>

      <div className="mb-10 mt-5 grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          <section className="s-card">
            <h2>From Salesforce</h2>
            <ol className="s-steps mt-3!">
              <li>
                <span>
                  <b>Open</b> your accounts report.
                </span>
              </li>
              <li>
                <span>
                  <b>Choose Export</b>, then Details Only.
                </span>
              </li>
              <li>
                <span>
                  <b>Pick the .csv format</b> and drop the file above.
                </span>
              </li>
            </ol>
          </section>
          <section className="s-card">
            <h2>Accounts in Use Now</h2>
            <p className="mb-0 mt-2 text-dim">
              {plural(accounts.length, "account")} from {source.kind === "csv" ? source.label : "sample data"}.
              Changes are saved in this browser only.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="s-btn"
                onClick={() => downloadCsv("churnlens-sample.csv", accountsToCsv(accounts.slice(0, 40)))}
              >
                <IconDownload />
                Download Example File
              </button>
              <button type="button" className="s-btn" onClick={act(regenerate, "New sample accounts are ready.")}>
                New Sample Accounts
              </button>
              <button
                type="button"
                className="s-btn"
                onClick={act(clearStored, "Saved data cleared. The original sample is back.")}
              >
                Clear Saved Data
              </button>
            </div>
          </section>
        </div>

        <section className="s-card">
          <h2>Columns It Reads</h2>
          <dl className="num m-0 mt-2">
            {COLUMNS.map(([name, note]) => (
              <div key={name} className="flex justify-between gap-4 border-edge py-2 [&+&]:border-t">
                <dt className="font-medium">{name}</dt>
                <dd className={`m-0 text-right ${note === "Required" ? "font-semibold text-brand" : "text-dim"}`}>
                  {note}
                </dd>
              </div>
            ))}
          </dl>
          <p className="s-sub mb-0 mt-3">Missing details get a typical value. Missing payments and tickets count as none.</p>
        </section>
      </div>
    </>
  );
}
