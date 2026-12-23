"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AccountTable, StatusChoice, useAccountRows, type Sort, type StatusFilter } from "@/components/account-table";
import { IconDownload } from "@/components/bits";
import { Intro } from "@/components/shell";
import { atRiskToCsv, downloadCsv } from "@/lib/csv";
import { money, plural } from "@/lib/format";
import { useLens } from "@/lib/store";
import type { PlanTier } from "@/lib/types";

/** Rows shown at a time. The line above the table always states the full count. */
const PAGE = 25;

export function AccountsView() {
  const { scored, summary } = useLens();
  const params = useSearchParams();
  const asked = params.get("bucket");

  const [status, setStatus] = useState<StatusFilter>(
    asked === "At Risk" || asked === "Watch" || asked === "Healthy" ? asked : "all",
  );
  const [tier, setTier] = useState<PlanTier | "all">("all");
  const [minRevenue, setMinRevenue] = useState(0);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "mrr", dir: -1 });
  const [shown, setShown] = useState(PAGE);

  const rows = useAccountRows({ status, tier, minRevenue, search, sort });
  const total = rows.reduce((s, a) => s + a.mrr, 0);
  const remaining = rows.length - shown;

  /** Any new filter or sort starts from the top of the list again. */
  const fresh =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setShown(PAGE);
    };

  return (
    <>
      <Intro
        title="All Accounts"
        actions={
          <button
            type="button"
            className="s-btn s-btn-main"
            disabled={summary.counts["At Risk"] === 0}
            onClick={() => downloadCsv("churnlens-save-these-first.csv", atRiskToCsv(scored))}
          >
            <IconDownload />
            Download At-Risk List
          </button>
        }
      >
        Every account with its health score and main reason. Select one to see the full picture.
      </Intro>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <StatusChoice value={status} onChange={fresh(setStatus)} />
        <input
          type="search"
          value={search}
          onChange={(e) => fresh(setSearch)(e.target.value)}
          placeholder="Search by name"
          aria-label="Search accounts by name"
          className="field w-full sm:w-52 lg:ml-auto"
        />
        <select
          value={tier}
          onChange={(e) => fresh(setTier)(e.target.value as PlanTier | "all")}
          aria-label="Plan"
          className="field min-w-0 flex-1 sm:flex-none"
        >
          <option value="all">All Plans</option>
          <option value="Starter">Starter</option>
          <option value="Growth">Growth</option>
          <option value="Enterprise">Enterprise</option>
        </select>
        <select
          value={minRevenue}
          onChange={(e) => fresh(setMinRevenue)(Number(e.target.value))}
          aria-label="Monthly revenue"
          className="field min-w-0 flex-1 sm:flex-none"
        >
          <option value={0}>Any Revenue</option>
          <option value={1000}>$1,000 or More</option>
          <option value={5000}>$5,000 or More</option>
          <option value={10000}>$10,000 or More</option>
        </select>
      </div>

      <p className="num mb-3 mt-0 text-[14px] text-dim" aria-live="polite">
        {plural(rows.length, "account")}, {money(total)} in monthly revenue
      </p>

      <div className="flush overflow-hidden rounded-2xl border border-edge bg-panel">
        <AccountTable rows={rows.slice(0, shown)} sort={sort} onSort={fresh(setSort)} openId={params.get("open")} />
      </div>

      {remaining > 0 && (
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" className="s-btn" onClick={() => setShown(shown + PAGE)}>
            Show {Math.min(PAGE, remaining)} More
          </button>
          <button type="button" className="s-btn" onClick={() => setShown(rows.length)}>
            Show All {rows.length}
          </button>
        </div>
      )}
      <div className="h-10" />
    </>
  );
}
