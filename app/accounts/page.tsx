"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BucketChip, ScoreText, formatMrr } from "@/components/bucket";
import { AccountDrawer } from "@/components/account-drawer";
import { atRiskToCsv, downloadCsv } from "@/lib/csv";
import { useLens } from "@/lib/store";
import type { Bucket, PlanTier, ScoredAccount } from "@/lib/types";

type SortKey = "name" | "tier" | "mrr" | "seats" | "score";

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
    (params.get("bucket") as Bucket) || "all"
  );
  const [tier, setTier] = useState<PlanTier | "all">("all");
  const [minMrr, setMinMrr] = useState(0);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("mrr");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [openId, setOpenId] = useState<string | null>(params.get("open"));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = scored.filter(
      (a) =>
        (bucket === "all" || a.bucket === bucket) &&
        (tier === "all" || a.tier === tier) &&
        a.mrr >= minMrr &&
        (q === "" || a.name.toLowerCase().includes(q))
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

  const open = scored.find((a) => a.id === openId) ?? null;

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(key === "name" || key === "tier" ? 1 : -1);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-medium tracking-tight text-ink">Accounts</h1>
          <p className="mt-1 text-sm text-ink-dim">
            {filtered.length} of {scored.length} accounts · click a row for the
            score breakdown
          </p>
        </div>
        <button
          onClick={() => downloadCsv("at-risk-accounts.csv", atRiskToCsv(scored))}
          className="rounded-md border border-edge px-3 py-1.5 text-xs text-ink-dim transition-colors hover:border-edge-strong hover:text-ink active:scale-[0.98]"
        >
          Export at-risk CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-edge bg-panel/60 p-3">
        <div className="flex overflow-hidden rounded-md border border-edge">
          {(["all", "Healthy", "Watch", "At Risk"] as const).map((b) => (
            <button
              key={b}
              onClick={() => setBucket(b as Bucket | "all")}
              className={`px-3 py-1.5 text-xs transition-colors ${
                bucket === b ? "bg-edge text-ink" : "text-ink-dim hover:text-ink"
              }`}
            >
              {b === "all" ? "All" : b}
            </button>
          ))}
        </div>
        <select
          value={tier}
          onChange={(e) => setTier(e.target.value as PlanTier | "all")}
          className="rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs text-ink outline-none focus-visible:border-accent"
          aria-label="Plan tier"
        >
          <option value="all">All tiers</option>
          <option value="Starter">Starter</option>
          <option value="Growth">Growth</option>
          <option value="Enterprise">Enterprise</option>
        </select>
        <label className="flex items-center gap-2 text-xs text-ink-faint">
          Min MRR
          <input
            type="number"
            value={minMrr || ""}
            placeholder="0"
            min={0}
            step={500}
            onChange={(e) => setMinMrr(Number(e.target.value) || 0)}
            className="w-24 rounded-md border border-edge bg-panel px-2 py-1.5 text-right font-mono text-xs text-ink outline-none placeholder:text-ink-faint focus-visible:border-accent"
          />
        </label>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search accounts"
          className="ml-auto w-48 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs text-ink outline-none placeholder:text-ink-faint focus-visible:border-accent"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-edge">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-edge bg-panel/60 text-left text-xs text-ink-faint">
              <Th label="Account" onClick={() => sortBy("name")} active={sortKey === "name"} dir={sortDir} />
              <Th label="Tier" onClick={() => sortBy("tier")} active={sortKey === "tier"} dir={sortDir} className="hidden sm:table-cell" />
              <Th label="MRR" onClick={() => sortBy("mrr")} active={sortKey === "mrr"} dir={sortDir} right />
              <Th label="Seats" onClick={() => sortBy("seats")} active={sortKey === "seats"} dir={sortDir} right className="hidden md:table-cell" />
              <Th label="Score" onClick={() => sortBy("score")} active={sortKey === "score"} dir={sortDir} right />
              <th className="px-3 py-2.5 font-normal">Bucket</th>
              <th className="hidden px-3 py-2.5 font-normal lg:table-cell">Top driver</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink-faint">
                  No accounts match these filters.
                </td>
              </tr>
            ) : (
              filtered.map((a) => <Row key={a.id} account={a} onOpen={() => setOpenId(a.id)} />)
            )}
          </tbody>
        </table>
      </div>

      {open && <AccountDrawer account={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Th({
  label,
  onClick,
  active,
  dir,
  right,
  className = "",
}: {
  label: string;
  onClick: () => void;
  active: boolean;
  dir: 1 | -1;
  right?: boolean;
  className?: string;
}) {
  return (
    <th className={`px-3 py-2.5 font-normal first:px-4 ${right ? "text-right" : ""} ${className}`}>
      <button
        onClick={onClick}
        className={`inline-flex items-center gap-1 transition-colors hover:text-ink ${active ? "text-ink" : ""}`}
      >
        {label}
        {active && <span className="font-mono">{dir === 1 ? "↑" : "↓"}</span>}
      </button>
    </th>
  );
}

function Row({ account: a, onOpen }: { account: ScoredAccount; onOpen: () => void }) {
  return (
    <tr
      onClick={onOpen}
      className="cursor-pointer border-b border-edge/60 transition-colors last:border-0 hover:bg-panel/40"
    >
      <td className="px-4 py-2.5">
        <div className="text-ink">{a.name}</div>
        <div className="text-xs text-ink-faint">{a.tenureMonths} mo tenure</div>
      </td>
      <td className="hidden px-3 py-2.5 text-xs text-ink-dim sm:table-cell">{a.tier}</td>
      <td className="px-3 py-2.5 text-right font-mono text-ink">{formatMrr(a.mrr)}</td>
      <td className="hidden px-3 py-2.5 text-right font-mono text-ink-dim md:table-cell">
        {a.seats.toLocaleString("en-US")}
      </td>
      <td className="px-3 py-2.5 text-right text-sm">
        <ScoreText score={a.score} bucket={a.bucket} />
      </td>
      <td className="px-3 py-2.5">
        <BucketChip bucket={a.bucket} />
      </td>
      <td className="hidden max-w-72 truncate px-3 py-2.5 text-xs text-ink-dim lg:table-cell">
        {a.drivers[0]?.text}
      </td>
    </tr>
  );
}
