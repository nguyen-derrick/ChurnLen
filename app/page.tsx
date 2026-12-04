"use client";

import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BucketChip, formatMrr, formatMrrFull } from "@/components/bucket";
import { InsightList } from "@/components/insight-list";
import {
  ChartFrame,
  HeroFigure,
  Panel,
  PanelHeader,
  StatTile,
  TooltipCard,
  type TableView,
} from "@/components/ds";
import {
  BAR_RADIUS,
  LINE_WIDTH,
  cursorStyle,
  barCursorStyle,
  gridProps,
  xAxisProps,
  yAxisProps,
} from "@/lib/design/viz";
import { BOOK_RULES } from "@/lib/insights/rules";
import { useLens } from "@/lib/store";

const ACCENT = "var(--viz-7)";
const RISK = "var(--critical)";

export default function OverviewPage() {
  const { summary, scored, thresholds, insights } = useLens();
  const atRiskShare =
    summary.totalMrr > 0 ? summary.atRiskMrr / summary.totalMrr : 0;

  const topSaves = scored
    .filter((a) => a.bucket === "At Risk")
    .sort((a, b) => b.mrr - a.mrr)
    .slice(0, 5);

  const trendValues = summary.trend.map((t) => t.atRiskMrr);
  const trendDelta =
    trendValues.length > 1 && trendValues[0] > 0
      ? ((trendValues[trendValues.length - 1] - trendValues[0]) / trendValues[0]) * 100
      : null;

  /* --- histogram ---------------------------------------------------------
     Single hue, with the thresholds drawn on. The previous version colored
     each bar by bucket, which encoded the x-axis a second time (bucket is
     derived from score) using the one hue pair that fails red/green color
     blindness. The thresholds are the part a reader cannot otherwise see,
     and they move when the sliders in Settings move.                        */
  const histogramTable: TableView = {
    caption:
      "Account count per 10-point score bin, with the bucket each bin falls into.",
    columns: ["Score bin", "Accounts", "Healthy", "Watch", "At Risk"],
    rows: summary.histogram.map((h) => [
      `${h.from}–${h.from === 90 ? 100 : h.from + 9}`,
      h.total,
      h.Healthy,
      h.Watch,
      h["At Risk"],
    ]),
  };

  const trendTable: TableView = {
    caption: "Modeled MRR below the risk threshold over the last 12 weeks.",
    columns: ["Week", "MRR at risk"],
    rows: summary.trend.map((t) => [t.week, formatMrrFull(t.atRiskMrr)]),
  };

  return (
    <div className="space-y-6">
      {/* Hero ------------------------------------------------------------ */}
      <section className="rounded-lg border border-line bg-surface-1 p-6 shadow-e1 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <HeroFigure
            label="MRR at risk"
            value={formatMrr(summary.atRiskMrr)}
            tone={atRiskShare > 0.15 ? "critical" : "neutral"}
            delta={
              trendDelta === null
                ? undefined
                : {
                    value: trendDelta,
                    format: (n) => `${n > 0 ? "+" : ""}${n.toFixed(1)}% in 12w`,
                    // At-risk MRR going UP is bad.
                    goodDirection: "down",
                  }
            }
            sub={
              <>
                {(atRiskShare * 100).toFixed(1)}% of {formatMrr(summary.totalMrr)}{" "}
                across {scored.length} accounts, scoring below {thresholds.risk}.
                Every score here is reproducible from the weights in{" "}
                <Link href="/settings" className="text-accent-ink hover:underline">
                  Settings
                </Link>
                .
              </>
            }
          />
        </div>
      </section>

      {/* Tiles ------------------------------------------------------------ */}
      <section
        aria-label="Book measures"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatTile
          label="Total MRR"
          value={formatMrr(summary.totalMrr)}
          sub={`${scored.length} accounts in the book`}
        />
        <StatTile
          label="At Risk"
          value={`${summary.counts["At Risk"]}`}
          tone="critical"
          sub={`accounts under ${thresholds.risk} · ${formatMrr(summary.atRiskMrr)}`}
        />
        <StatTile
          label="Watch"
          value={`${summary.counts.Watch}`}
          tone="warning"
          sub={`in the ${thresholds.risk}–${thresholds.healthy - 1} band · ${formatMrr(
            summary.watchMrr,
          )}`}
        />
        <StatTile
          label="Healthy"
          value={`${summary.counts.Healthy}`}
          tone="good"
          sub={`at ${thresholds.healthy}+ · expansion candidates`}
        />
      </section>

      {/* Charts ----------------------------------------------------------- */}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <ChartFrame
          title="Score distribution"
          subtitle="Accounts per 10-point bin, with the current thresholds marked"
          table={histogramTable}
          height={280}
          footnote="One hue on purpose. Coloring these bars by bucket would restate the x-axis — the bucket is derived from the score — and would do it with the green/red pair that red/green color blindness cannot separate. The thresholds are the part worth drawing, and they move with the sliders in Settings."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={summary.histogram}
              margin={{ top: 16, right: 8, left: 4, bottom: 0 }}
            >
              <CartesianGrid {...gridProps} />
              <XAxis
                dataKey="bin"
                {...xAxisProps}
                tickFormatter={(v: string) => v}
              />
              <YAxis {...yAxisProps} width={34} allowDecimals={false} />

              <ReferenceLine
                x={`${Math.floor(thresholds.risk / 10) * 10}`}
                stroke={RISK}
                strokeDasharray="4 3"
                label={{
                  value: `risk ${thresholds.risk}`,
                  position: "top",
                  fill: "var(--critical-ink)",
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                x={`${Math.floor(thresholds.healthy / 10) * 10}`}
                stroke="var(--good)"
                strokeDasharray="4 3"
                label={{
                  value: `healthy ${thresholds.healthy}`,
                  position: "top",
                  fill: "var(--good-ink)",
                  fontSize: 10,
                }}
              />

              <Tooltip
                cursor={barCursorStyle}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const h = payload[0].payload as (typeof summary.histogram)[number];
                  return (
                    <TooltipCard
                      heading={`Score ${h.from}–${h.from === 90 ? 100 : h.from + 9}`}
                      rows={[
                        { label: "Accounts", value: String(h.total) },
                        ...(h.Healthy ? [{ label: "Healthy", value: String(h.Healthy) }] : []),
                        ...(h.Watch ? [{ label: "Watch", value: String(h.Watch) }] : []),
                        ...(h["At Risk"]
                          ? [{ label: "At Risk", value: String(h["At Risk"]) }]
                          : []),
                      ]}
                      note={String(label)}
                    />
                  );
                }}
              />
              <Bar
                dataKey="total"
                fill={ACCENT}
                radius={BAR_RADIUS}
                maxBarSize={44}
                isAnimationActive={false}
                className="viz-mark"
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>

        <ChartFrame
          title="MRR at risk, last 12 weeks"
          subtitle="MRR below the risk threshold, modeled from account score history"
          table={trendTable}
          height={280}
          footnote="Modeled, not measured: each account carries a synthetic 12-week score history, so this line moves when the weights change. A real deployment would snapshot the book weekly instead."
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={summary.trend}
              margin={{ top: 4, right: 8, left: 4, bottom: 0 }}
            >
              <defs>
                <linearGradient id="clRisk" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={RISK} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={RISK} stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="week" {...xAxisProps} minTickGap={16} />
              <YAxis
                {...yAxisProps}
                tickFormatter={(v: number) => formatMrr(v)}
                width={56}
              />
              <Tooltip
                cursor={cursorStyle}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const v = payload[0].value as number;
                  return (
                    <TooltipCard
                      heading={label === "now" ? "Now" : `${label} ago`}
                      rows={[
                        {
                          label: "MRR at risk",
                          value: formatMrrFull(v),
                          color: RISK,
                          shape: "area",
                        },
                      ]}
                    />
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="atRiskMrr"
                stroke={RISK}
                strokeWidth={LINE_WIDTH}
                fill="url(#clRisk)"
                isAnimationActive={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface-1)" }}
                className="viz-mark"
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartFrame>
      </div>

      {/* Insights --------------------------------------------------------- */}
      <InsightList
        insights={insights}
        rules={BOOK_RULES}
        title="What the book says"
        subtitle="Generated from the scored accounts and the current weights, not written by hand"
      />

      {/* Worth saving first ------------------------------------------------ */}
      <Panel>
        <PanelHeader
          level={2}
          title="Worth saving first"
          subtitle="The largest MRR currently sitting in the At Risk bucket"
          actions={
            <Link
              href="/accounts?bucket=At+Risk"
              className="text-xs font-medium text-accent-ink hover:underline"
            >
              Full at-risk list →
            </Link>
          }
        />
        <div className="mt-4">
          {topSaves.length === 0 ? (
            <p className="text-sm text-ink-2">
              Nothing is in the At Risk bucket with the current thresholds.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {topSaves.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/accounts?open=${a.id}`}
                    className="-mx-2 flex items-center justify-between gap-4 rounded-md px-2 py-3 transition-colors hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink-1">
                          {a.name}
                        </span>
                        <BucketChip bucket={a.bucket} size="sm" />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-2">
                        {a.drivers[0]?.text}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-semibold tabular-nums text-ink-1">
                        {formatMrr(a.mrr)}
                      </div>
                      <div className="text-xs tabular-nums text-critical-ink">
                        score {a.score}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </div>
  );
}
