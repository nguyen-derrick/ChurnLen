"use client";

import { useMemo, useState } from "react";
import { AccountDrawer } from "@/components/account-drawer";
import { Change, StatusPill } from "@/components/bits";
import { money } from "@/lib/format";
import { healthChange, shortReasons } from "@/lib/score";
import { useLens } from "@/lib/store";
import type { Bucket, PlanTier, ScoredAccount } from "@/lib/types";

export type StatusFilter = Bucket | "all";
export type SortKey = "name" | "mrr" | "score" | "change";
export interface Sort {
  key: SortKey;
  dir: 1 | -1;
}

const STATUSES: StatusFilter[] = ["all", "At Risk", "Watch", "Healthy"];

export function StatusChoice({ value, onChange }: { value: StatusFilter; onChange: (s: StatusFilter) => void }) {
  const { scored, summary } = useLens();
  return (
    <div className="choice" role="group" aria-label="Show accounts by status">
      {STATUSES.map((s) => (
        <button key={s} type="button" aria-pressed={value === s} onClick={() => onChange(s)}>
          {s === "all" ? "All" : s} <span>{s === "all" ? scored.length : summary.counts[s]}</span>
        </button>
      ))}
    </div>
  );
}

export function useAccountRows(filter: {
  status: StatusFilter;
  tier?: PlanTier | "all";
  minRevenue?: number;
  search?: string;
  sort: Sort;
}): ScoredAccount[] {
  const { scored } = useLens();
  const { status, tier = "all", minRevenue = 0, search = "", sort } = filter;
  const { key, dir } = sort;
  return useMemo(() => {
    const q = search.trim().toLowerCase();
    // Accounts without a history sort after everything that has one.
    const change = (a: ScoredAccount) => healthChange(a)?.pct ?? Infinity * dir;
    return scored
      .filter(
        (a) =>
          (status === "all" || a.bucket === status) &&
          (tier === "all" || a.tier === tier) &&
          a.mrr >= minRevenue &&
          a.name.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (key === "name") return a.name.localeCompare(b.name) * dir;
        if (key === "change") {
          const [x, y] = [change(a), change(b)];
          return x === y ? b.mrr - a.mrr : (x - y) * dir;
        }
        return (a[key] - b[key]) * dir || b.mrr - a.mrr;
      });
  }, [scored, status, tier, minRevenue, search, key, dir]);
}

export function AccountTable({
  rows,
  sort,
  onSort,
  openId = null,
}: {
  rows: ScoredAccount[];
  sort: Sort;
  onSort: (s: Sort) => void;
  openId?: string | null;
}) {
  const { scored } = useLens();
  const [open, setOpen] = useState<string | null>(openId);
  const account = scored.find((a) => a.id === open);

  const head = (label: string, key: SortKey, className = "") => {
    const active = sort.key === key;
    return (
      <th
        scope="col"
        className={className}
        aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
      >
        <button
          type="button"
          onClick={() => onSort({ key, dir: active ? (sort.dir === 1 ? -1 : 1) : key === "mrr" ? -1 : 1 })}
        >
          {label}
          <span aria-hidden="true" className={active ? "" : "opacity-40"}>
            {active ? (sort.dir === 1 ? "↑" : "↓") : "↕"}
          </span>
        </button>
      </th>
    );
  };

  return (
    <>
      <table className="accounts">
        <caption className="sr-only">Accounts with monthly revenue, health and main reason. Select a name for details.</caption>
        <thead>
          <tr>
            {head("Account", "name")}
            <th scope="col" className="max-sm:hidden">
              Plan
            </th>
            {head("Revenue", "mrr", "right")}
            {head("Health", "score")}
            {head("12 Weeks", "change", "right max-sm:hidden")}
            <th scope="col" className="max-lg:hidden">
              Main Reason
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => {
            const change = healthChange(a);
            return (
              <tr key={a.id} onClick={() => setOpen(a.id)}>
                <td>
                  <button type="button" className="open">
                    {a.name}
                  </button>
                  <span className="block text-[13px] text-dim sm:hidden">{a.tier}</span>
                </td>
                <td className="text-dim max-sm:hidden">{a.tier}</td>
                <td className="right num">{money(a.mrr)}</td>
                <td>
                  <span className="flex items-center gap-2 max-sm:flex-col max-sm:items-start max-sm:gap-0.5">
                    <span className="num w-7 font-semibold">{a.score}</span>
                    <StatusPill bucket={a.bucket} />
                  </span>
                </td>
                <td className="right max-sm:hidden">
                  {change ? <Change pct={change.pct} /> : <span className="text-[13px] text-dim">No history</span>}
                </td>
                <td className="text-[14px] text-dim max-lg:hidden">
                  {a.bucket === "Healthy" ? "None, in good shape" : reasonLine(a)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="m-0 px-5 py-10 text-center text-dim">No accounts match. Try a wider search.</p>
      )}
      {account && <AccountDrawer account={account} onClose={() => setOpen(null)} />}
    </>
  );
}

function reasonLine(a: ScoredAccount): string {
  const { title, detail } = shortReasons(a);
  return detail ? `${title}: ${detail}` : title;
}
