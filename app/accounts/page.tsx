"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BucketChip, ScoreText, formatMrr } from "@/components/bucket";
import { AccountDrawer } from "@/components/account-drawer";
import { Button, Panel, Segmented, inputClass } from "@/components/ds";
import { IconDownload } from "@/components/ds/icons";
import { atRiskToCsv, downloadCsv } from "@/lib/csv";
import { useLens } from "@/lib/store";
import type { Bucket, PlanTier, ScoredAccount } from "@/lib/types";

type SortKey = "name" | "tier" | "mrr" | "seats" | "score";

const BUCKET_FILTERS = [
  { value: "all", label: "All" },
  { value: "At Risk", label: "At Risk" },
  { value: "Watch", label: "Watch" },
  { value: "Healthy", label: "Healthy" },
] as const;

export default function AccountsPage() {
  return (
    <Suspense fallback={null}>
      <AccountsView />
    </Suspense>
  );
}

function AccountsView() {
  const { scored } = useLens();
  const params = useSearchParams();

  const [bucket, setBucket] = useState<Bucket | "all">(
    (params.get("bucket") as Bucket) || "all",
  );
  const [tier, setTier] = useState<PlanTier | "all">("all");
  const [minMrr, setMinMrr] = useState(0);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("mrr");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [openId, setOpenId] = useState<string | null>(params.get("open"));
  /**
   * The book is a few hundred accounts and every row carries a status chip and
   * a driver sentence, so rendering all of them puts thousands of nodes on the
   * page for a list nobody scrolls to the end of. Paging in blocks keeps the
   * DOM small without hiding anything: the count above the table always states
   * the full match, and the control below says exactly what is left.
   */
  const PAGE = 50;
  const [shown, setShown] = useState(PAGE);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = scored.filter(
      (a) =>
        (bucket === "all" || a.bucket === bucket) &&
        (tier === "all" || a.tier === tier) &&
        a.mrr >= minMrr &&
        (q === "" || a.name.toLowerCase().includes(q)),
    );
    const dir = sortDir;
    return rows.sort((a, b) => {
      switch (sortKey) {
        case "name":
          return a.name.localeCompare(b.name) * dir;
        case "tier":
          return a.tier.localeCompare(b.tier) * dir;
        case "mrr":
          return (a.mrr - b.mrr) * dir;
        case "seats":
          return (a.seats - b.seats) * dir;
        case "score":
          return (a.score - b.score) * dir;
      }
    });
  }, [scored, bucket, tier, minMrr, search, sortKey, sortDir]);

  // Any change to the filters or the sort starts the window over, so page 4 of
  // one filter never carries into a different, shorter result set.
  const filterKey = `${bucket}|${tier}|${minMrr}|${search}|${sortKey}|${sortDir}`;
  const lastKey = useRef(filterKey);
  if (lastKey.current !== filterKey) {
    lastKey.current = filterKey;
    if (shown !== PAGE) setShown(PAGE);
  }

  const visible = filtered.slice(0, shown);
  const remaining = filtered.length - visible.length;

  const open = scored.find((a) => a.id === openId) ?? null;
  const shownMrr = filtered.reduce((a, x) => a + x.mrr, 0);

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(key === "name" || key === "tier" ? 1 : -1);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-1">
            Accounts
          </h1>
          <p className="mt-1.5 text-sm text-ink-2">
            {filtered.length} of {scored.length} accounts ·{" "}
            {formatMrr(shownMrr)} shown · open any row for the score breakdown
          </p>
        </div>
        <Button
          onClick={() => downloadCsv("at-risk-accounts.csv", atRiskToCsv(scored))}
        >
          <IconDownload size={14} />
          Export at-risk CSV
        </Button>
      </div>

      {/* Filters: one row above the table. */}
      <Panel className="!p-3">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Filter by bucket"
            value={bucket}
            onChange={(v) => setBucket(v as Bucket | "all")}
            options={BUCKET_FILTERS}
          />

          <label className="flex items-center gap-2 text-xs text-ink-2">
            <span className="sr-only sm:not-sr-only">Tier</span>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as PlanTier | "all")}
              aria-label="Plan tier"
              className="h-7 rounded-md border border-line-strong bg-surface-1 px-2 text-xs text-ink-1"
            >
              <option value="all">All tiers</option>
              <option value="Starter">Starter</option>
              <option value="Growth">Growth</option>
              <option value="Enterprise">Enterprise</option>
            </select>
          </label>

          <label className="flex items-center gap-2 whitespace-nowrap text-xs text-ink-2">
            Min MRR
            <input
              type="number"
              value={minMrr || ""}
              placeholder="0"
              min={0}
              step={500}
              onChange={(e) => setMinMrr(Number(e.target.value) || 0)}
              className={`${inputClass} h-7 w-24 text-right tabular-nums`}
            />
          </label>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search accounts"
            aria-label="Search accounts by name"
            className={`${inputClass} ml-auto h-7 w-full sm:w-52`}
          />
        </div>
      </Panel>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-line bg-surface-1 shadow-e1">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">
            Scored accounts, sortable by name, tier, MRR, seats and score.
          </caption>
          <thead>
            <tr className="border-b border-line bg-surface-2 text-left text-xs text-ink-2">
              <Th
                label="Account"
                sortKey="name"
                active={sortKey}
                dir={sortDir}
                onSort={sortBy}
              />
              <Th
                label="Tier"
                sortKey="tier"
                active={sortKey}
                dir={sortDir}
                onSort={sortBy}
                className="hidden sm:table-cell"
              />
              <Th
                label="MRR"
                sortKey="mrr"
                active={sortKey}
                dir={sortDir}
                onSort={sortBy}
                right
              />
              <Th
                label="Seats"
                sortKey="seats"
                active={sortKey}
                dir={sortDir}
                onSort={sortBy}
                right
                className="hidden md:table-cell"
              />
              <Th
                label="Score"
                sortKey="score"
                active={sortKey}
                dir={sortDir}
                onSort={sortBy}
                right
              />
              <th scope="col" className="px-3 py-2.5 font-semibold text-ink-1">
                Bucket
              </th>
              <th
                scope="col"
                className="hidden px-3 py-2.5 font-semibold text-ink-1 lg:table-cell"
              >
                Top driver
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm text-ink-2">
                  No accounts match these filters.
                </td>
              </tr>
            ) : (
              visible.map((a) => (
                <Row key={a.id} account={a} onOpen={() => setOpenId(a.id)} />
              ))
            )}
          </tbody>
        </table>
      </div>

      {remaining > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <p aria-live="polite" className="text-xs text-ink-2">
            Showing {visible.length} of {filtered.length}
          </p>
          <Button size="sm" onClick={() => setShown((n) => n + PAGE)}>
            Show {Math.min(PAGE, remaining)} more
          </Button>
          {remaining > PAGE ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShown(filtered.length)}
            >
              Show all {filtered.length}
            </Button>
          ) : null}
        </div>
      ) : null}

      {open && <AccountDrawer account={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Th({
  label,
  sortKey,
  active,
  dir,
  onSort,
  right,
  className = "",
}: {
  label: string;
  sortKey: SortKey;
  active: SortKey;
  dir: 1 | -1;
  onSort: (k: SortKey) => void;
  right?: boolean;
  className?: string;
}) {
  const isActive = active === sortKey;
  return (
    <th
      scope="col"
      // aria-sort is what tells a screen reader the table is sorted and which
      // way. Without it, a sortable table announces as a plain one.
      aria-sort={isActive ? (dir === 1 ? "ascending" : "descending") : "none"}
      className={`px-3 py-2.5 font-semibold first:pl-4 ${right ? "text-right" : ""} ${className}`}
    >
      <button
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 rounded-sm transition-colors hover:text-ink-1 ${
          isActive ? "text-ink-1" : "text-ink-2"
        }`}
      >
        {label}
        <span aria-hidden="true" className={isActive ? "" : "opacity-0"}>
          {dir === 1 ? "↑" : "↓"}
        </span>
      </button>
    </th>
  );
}

function Row({
  account: a,
  onOpen,
}: {
  account: ScoredAccount;
  onOpen: () => void;
}) {
  return (
    <tr
      onClick={onOpen}
      className="cursor-pointer border-b border-line/60 transition-colors last:border-0 hover:bg-surface-2"
    >
      <th scope="row" className="py-2.5 pl-4 pr-3 text-left font-normal">
        {/* A real button, so the row is reachable by keyboard. A click handler
            on the <tr> alone is mouse-only. */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          className="rounded-sm text-left"
        >
          <span className="block text-sm font-medium text-ink-1">{a.name}</span>
          <span className="block text-xs text-ink-3">
            {a.tenureMonths} mo tenure
          </span>
        </button>
      </th>
      <td className="hidden px-3 py-2.5 text-xs text-ink-2 sm:table-cell">
        {a.tier}
      </td>
      <td className="px-3 py-2.5 text-right text-sm tabular-nums text-ink-1">
        {formatMrr(a.mrr)}
      </td>
      <td className="hidden px-3 py-2.5 text-right text-sm tabular-nums text-ink-2 md:table-cell">
        {a.seats.toLocaleString("en-US")}
      </td>
      <td className="px-3 py-2.5 text-right text-sm">
        <ScoreText score={a.score} bucket={a.bucket} />
      </td>
      <td className="px-3 py-2.5">
        <BucketChip bucket={a.bucket} size="sm" />
      </td>
      <td className="hidden max-w-72 truncate px-3 py-2.5 text-xs text-ink-2 lg:table-cell">
        {a.drivers[0]?.text}
      </td>
    </tr>
  );
}
