"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AccountDrawer } from "@/components/account-drawer";
import { money, moneyFull, plural } from "@/lib/format";
import { pointsLost, riskChange, saveFirst } from "@/lib/score";
import { useLens } from "@/lib/store";
import type { ScoredAccount } from "@/lib/types";

const tick = { fill: "var(--s-dim)", fontSize: 13 };

function Tip({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="rounded-xl border border-edge-2 bg-panel px-3 py-2 text-[14px] leading-snug shadow-lg">
      <b className="font-semibold">{title}</b>
      {lines.map((l) => (
        <div key={l} className="num text-dim">
          {l}
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

type Dot = ScoredAccount & { x: number; y: number };

/** Every account by health and revenue: why the first three come first. */
export function PriorityMap() {
  const { scored, thresholds } = useLens();
  const [openId, setOpenId] = useState<string | null>(null);
  const top = saveFirst(scored, 3);
  const topIds = new Set(top.map((a) => a.id));
  const dots: Dot[] = scored.map((a) => ({ ...a, x: a.score, y: a.mrr }));
  const peak = Math.max(1000, ...dots.map((d) => d.y));
  const ticks = axisTicks(peak);
  const ceiling = ticks[ticks.length - 1];
  const open = scored.find((a) => a.id === openId);

  /** Names go on the right, unless they would run off the edge or into a neighbour's name. */
  const nameOnLeft = (d: Dot) =>
    d.x > 72 ||
    (d.x > 25 &&
      top.some((o) => o.id !== d.id && Math.abs(o.mrr - d.y) < ceiling * 0.07 && d.x <= o.score && (d.x < o.score || d.y < o.mrr)));

  const draw = (props: unknown) => {
    const { cx, cy, payload } = props as { cx: number; cy: number; payload: Dot };
    const named = topIds.has(payload.id);
    const left = named && nameOnLeft(payload);
    const risky = payload.bucket === "At Risk";
    return (
      <g style={{ cursor: "pointer" }}>
        <circle
          cx={cx}
          cy={cy}
          r={named ? 7.5 : 4}
          fill={risky ? "var(--brand)" : "var(--dot)"}
          fillOpacity={named ? 1 : risky ? 0.75 : 0.6}
          stroke="var(--s-panel)"
          strokeWidth={named ? 2 : 0.75}
        />
        {named && (
          <text
            x={left ? cx - 13 : cx + 13}
            textAnchor={left ? "end" : "start"}
            y={cy + 4.5}
            fontSize={13.5}
            fontWeight={600}
            fill="var(--s-ink)"
            stroke="var(--s-panel)"
            strokeWidth={4}
            paintOrder="stroke"
          >
            {payload.name}
          </text>
        )}
      </g>
    );
  };

  const zone = (name: string, width: number) => ({
    value: width >= 18 ? name : "", // too narrow to hold its own name
    position: "insideTop" as const,
    fill: "var(--s-dim)",
    fontSize: 13,
    fontWeight: 550,
  });

  return (
    <section className="s-card flex flex-col">
      <h2>{["No Account Is in Poor Health", "Why This One Comes First", "Why These Two Come First", "Why These Three Come First"][top.length]}</h2>
      <p className="s-sub mt-1">Each dot is an account. Higher means more revenue.</p>
      <div
        className="mt-3 min-h-[230px] flex-1"
        role="img"
        aria-label={`Map of ${plural(scored.length, "account")} by health score and monthly revenue. ${
          top.length > 0
            ? `Highest priority: ${top.map((a) => `${a.name}, health ${a.score}, ${money(a.mrr)} a month`).join("; ")}.`
            : "None is at risk."
        } The table below lists every account.`}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 270 }}>
          <ScatterChart margin={{ top: 4, right: 6, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <ReferenceArea
              x1={0}
              x2={thresholds.risk}
              fill="var(--brand-soft)"
              fillOpacity={1}
              label={{ ...zone("At Risk", thresholds.risk), fill: "var(--brand)" }}
            />
            <ReferenceArea x1={thresholds.risk} x2={thresholds.healthy} fill="none" label={zone("Watch", thresholds.healthy - thresholds.risk)} />
            <ReferenceArea x1={thresholds.healthy} x2={100} fill="none" label={zone("Healthy", 100 - thresholds.healthy)} />
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <ReferenceLine x={thresholds.healthy} stroke="var(--s-edge-2)" strokeDasharray="4 4" />
            <XAxis
              type="number"
              dataKey="x"
              domain={[0, 100]}
              ticks={[0, thresholds.risk, thresholds.healthy, 100]}
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: "var(--s-edge-2)" }}
              height={42}
              label={{ value: "Health Score", position: "insideBottom", fill: "var(--s-dim)", fontSize: 13, offset: 2 }}
            />
            <YAxis
              type="number"
              dataKey="y"
              domain={[0, ceiling]}
              ticks={ticks}
              tick={tick}
              tickLine={false}
              axisLine={false}
              width={46}
              tickFormatter={(v: number) => (v >= 1000 ? `$${v / 1000}k` : `$${v}`)}
            />
            <Tooltip
              cursor={false}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as Dot | undefined) : undefined;
                return d ? <Tip title={d.name} lines={[`Health ${d.x}, ${d.bucket}`, `${money(d.y)} a month`]} /> : null;
              }}
            />
            <Scatter
              // Named accounts are drawn last, so nothing covers them.
              data={[...dots].sort((a, b) => Number(topIds.has(a.id)) - Number(topIds.has(b.id)))}
              shape={draw}
              isAnimationActive={false}
              onClick={(d: unknown) => {
                const hit = d as { payload?: Dot; id?: string };
                setOpenId(hit.payload?.id ?? hit.id ?? null);
              }}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      {open && <AccountDrawer account={open} onClose={() => setOpenId(null)} />}
    </section>
  );
}

/** Round axis steps from zero to just above the peak: 1, 2 or 5 times a power of ten. */
function axisTicks(peak: number): number[] {
  const raw = peak / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  return Array.from({ length: Math.ceil((peak * 1.12) / step) + 1 }, (_, i) => i * step);
}

/* -------------------------------------------------------------------------- */

const REASON: Record<string, string> = {
  usage: "Low Product Use",
  engagement: "Low Satisfaction",
  billing: "Declined Payments",
  support: "Too Many Support Tickets",
  relationship: "Overdue Account Reviews",
};

/** What is pulling the at-risk accounts down, in health points. */
export function Reasons() {
  const { scored, weights } = useLens();
  const atRisk = saveFirst(scored);
  const lost = pointsLost(atRisk, weights);
  const most = lost[0]?.points ?? 1;

  return (
    <section className="s-card flex flex-col">
      <h2>{lost.length ? `Top Reason: ${REASON[lost[0].factor]}` : "What Lowers Health"}</h2>
      <p className="s-sub mt-1">
        {lost.length
          ? "Average health points lost by an at-risk account."
          : "Nothing to explain, because no account is at risk."}
      </p>
      <dl className="mt-3 flex flex-1 flex-col justify-between gap-2">
        {lost.map((r, i) => (
          <div key={r.factor}>
            <div className="mb-0.5 flex items-baseline justify-between gap-3">
              <dt className={i === 0 ? "font-semibold" : ""}>{r.label}</dt>
              <dd className="num m-0 font-semibold">{r.points >= 0.5 ? `−${r.points.toFixed(0)}` : "0"}</dd>
            </div>
            <div className="bar" aria-hidden="true">
              <span
                style={{
                  width: `${(r.points / most) * 100}%`,
                  background: i === 0 ? "var(--brand)" : "color-mix(in srgb, var(--brand) 42%, var(--s-panel))",
                }}
              />
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* -------------------------------------------------------------------------- */

/** Revenue at risk week by week. Only shown when accounts have a history. */
export function RiskTrend() {
  const { summary, thresholds } = useLens();
  const { trend, hasHistory } = summary;
  if (!hasHistory) return null;

  const change = riskChange(summary);
  const ticks = axisTicks(Math.max(1000, ...trend.map((t) => t.atRiskMrr)));
  const first = trend[0].atRiskMrr;
  const last = trend[trend.length - 1].atRiskMrr;
  const title =
    change === null || Math.abs(change) < 1
      ? "Revenue at Risk Over 12 Weeks"
      : `Revenue at Risk Is ${change > 0 ? "Up" : "Down"} ${Math.abs(change).toFixed(0)}% in 12 Weeks`;

  return (
    <section className="s-card">
      <h2>{title}</h2>
      <p className="s-sub mt-1">
        From {money(first)} to {money(last)} a month, counting accounts that score below {thresholds.risk}.
      </p>
      <div
        className="mt-4 h-[230px]"
        role="img"
        aria-label={`Revenue at risk went from ${moneyFull(first)} in week 1 to ${moneyFull(last)} now.`}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 230 }}>
          <AreaChart data={trend} margin={{ top: 8, right: 14, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis
              dataKey="week"
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: "var(--s-edge-2)" }}
              ticks={["Week 1", "Week 4", "Week 8", "Now"]}
              interval={0}
              height={30}
              padding={{ left: 18, right: 6 }}
            />
            <YAxis
              tick={tick}
              tickLine={false}
              axisLine={false}
              width={52}
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1]]}
              tickFormatter={(v: number) => (v >= 1000 ? `$${v / 1000}k` : `$${v}`)}
            />
            <Tooltip
              cursor={{ stroke: "var(--s-faint)", strokeDasharray: "4 4" }}
              isAnimationActive={false}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <Tip title={String(label)} lines={[`${moneyFull(payload[0].value as number)} at risk`]} />
                ) : null
              }
            />
            <Area
              type="linear"
              dataKey="atRiskMrr"
              stroke="var(--brand)"
              strokeWidth={2.5}
              fill="var(--brand)"
              fillOpacity={0.12}
              isAnimationActive={false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--s-panel)" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
