"use client";

import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BUCKET_COLOR, BucketChip, formatMrr } from "@/components/bucket";
import { useLens } from "@/lib/store";

const TOOLTIP_STYLE = {
  backgroundColor: "var(--color-panel)",
  border: "1px solid var(--color-edge-strong)",
  borderRadius: 8,
  fontSize: 12,
  fontFamily: "var(--font-mono)",
};

export default function OverviewPage() {
  const { summary, scored, thresholds } = useLens();
  const atRiskShare = summary.totalMrr > 0 ? summary.atRiskMrr / summary.totalMrr : 0;

  const topSaves = scored
    .filter((a) => a.bucket === "At Risk")
    .sort((a, b) => b.mrr - a.mrr)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-medium tracking-tight text-ink">Book health</h1>
        <p className="mt-1 text-sm text-ink-dim">
          {scored.length} accounts scored on usage, engagement, billing,
          support, and relationship recency. Every score is reproducible from
          the weights in Settings.
        </p>
      </div>

      {/* KPI row */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Total MRR" value={formatMrr(summary.totalMrr)} sub={`${scored.length} accounts`} />
        <Kpi
          label="MRR at risk"
          value={formatMrr(summary.atRiskMrr)}
          tone="risk"
          sub={`${(atRiskShare * 100).toFixed(1)}% of book · ${summary.counts["At Risk"]} accounts`}
        />
        <Kpi
          label="Watch list"
          value={formatMrr(summary.watchMrr)}
          tone="watch"
          sub={`${summary.counts.Watch} accounts in the ${thresholds.risk}–${thresholds.healthy - 1} band`}
        />
        <Kpi
          label="Healthy"
          value={`${summary.counts.Healthy}`}
          tone="healthy"
          sub={`accounts at ${thresholds.healthy}+ · expansion candidates`}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Score distribution */}
        <section className="rounded-lg border border-edge bg-panel/60 p-4">
          <h2 className="text-sm font-medium text-ink">Score distribution</h2>
          <p className="mt-0.5 text-xs text-ink-faint">
            Accounts per 10-point score bin, colored by bucket
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.histogram} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-edge)" vertical={false} />
                <XAxis
                  dataKey="bin"
                  tick={{ fill: "var(--color-ink-faint)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                  axisLine={{ stroke: "var(--color-edge-strong)" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--color-ink-faint)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "#88888818" }} />
                <Bar dataKey="At Risk" stackId="s" fill={BUCKET_COLOR["At Risk"]} />
                <Bar dataKey="Watch" stackId="s" fill={BUCKET_COLOR.Watch} />
                <Bar dataKey="Healthy" stackId="s" fill={BUCKET_COLOR.Healthy} radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* At-risk MRR trend */}
        <section className="rounded-lg border border-edge bg-panel/60 p-4">
          <h2 className="text-sm font-medium text-ink">MRR at risk · 12 weeks</h2>
          <p className="mt-0.5 text-xs text-ink-faint">
            MRR under the risk threshold, modeled from account score history
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.trend} margin={{ top: 4, right: 8, left: -6, bottom: 0 }}>
                <defs>
                  <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-risk)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--color-risk)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-edge)" vertical={false} />
                <XAxis
                  dataKey="week"
                  tick={{ fill: "var(--color-ink-faint)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                  axisLine={{ stroke: "var(--color-edge-strong)" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => formatMrr(v)}
                  tick={{ fill: "var(--color-ink-faint)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(v) => [formatMrr(Number(v)), "MRR at risk"]}
                />
                <Area
                  type="monotone"
                  dataKey="atRiskMrr"
                  stroke="var(--color-risk)"
                  strokeWidth={1.75}
                  fill="url(#riskFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Worth saving first */}
      <section className="rounded-lg border border-edge bg-panel/60 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-ink">Worth saving first</h2>
          <Link
            href="/accounts?bucket=At+Risk"
            className="text-xs text-accent underline-offset-2 hover:underline"
          >
            Full at-risk list →
          </Link>
        </div>
        <p className="mt-0.5 text-xs text-ink-faint">
          The largest MRR currently sitting in the At Risk bucket
        </p>
        <div className="mt-3 divide-y divide-edge/60">
          {topSaves.length === 0 ? (
            <p className="py-4 text-sm text-ink-faint">
              Nothing in the At Risk bucket with the current thresholds.
            </p>
          ) : (
            topSaves.map((a) => (
              <Link
                key={a.id}
                href={`/accounts?open=${a.id}`}
                className="flex items-center justify-between gap-4 py-2.5 transition-colors hover:bg-panel/60"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm text-ink">{a.name}</span>
                    <BucketChip bucket={a.bucket} />
                  </div>
                  <div className="mt-0.5 truncate text-xs text-ink-dim">
                    {a.drivers[0]?.text}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-sm text-ink">{formatMrr(a.mrr)}</div>
                  <div className="font-mono text-xs text-risk">score {a.score}</div>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function Kpi({
  label,
  value,
  sub,
  tone = "plain",
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "plain" | "healthy" | "watch" | "risk";
}) {
  const tones = {
    plain: "text-ink",
    healthy: "text-healthy",
    watch: "text-watch",
    risk: "text-risk",
  };
  return (
    <div className="rounded-lg border border-edge bg-panel/60 p-4">
      <div className="text-xs text-ink-faint">{label}</div>
      <div className={`mt-1.5 font-mono text-2xl tracking-tight ${tones[tone]}`}>{value}</div>
      <div className="mt-1.5 text-xs leading-snug text-ink-dim">{sub}</div>
    </div>
  );
}
