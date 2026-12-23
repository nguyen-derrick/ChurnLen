import { useId } from "react";
import type { Bucket } from "@/lib/types";

/* Small pieces every screen shares. */

const PILL: Record<Bucket, string> = {
  Healthy: "s-pill s-pill-good",
  Watch: "s-pill s-pill-warn",
  "At Risk": "s-pill s-pill-bad",
};

export const BUCKET_COLOR: Record<Bucket, string> = {
  Healthy: "var(--s-good)",
  Watch: "var(--s-warn)",
  "At Risk": "var(--brand)",
};

export function StatusPill({ bucket }: { bucket: Bucket }) {
  return <span className={`${PILL[bucket]} whitespace-nowrap`}>{bucket}</span>;
}

/** An arrow, a sign and a colour, so the direction never rests on colour alone. */
export function Change({
  pct,
  upIsGood = true,
  className = "",
}: {
  pct: number;
  upIsGood?: boolean;
  className?: string;
}) {
  const n = Math.round(pct);
  if (n === 0) {
    return <span className={`num whitespace-nowrap text-dim ${className}`}>No change</span>;
  }
  const up = n > 0;
  return (
    <span
      className={`num whitespace-nowrap font-semibold ${up === upIsGood ? "text-good" : "text-bad"} ${className}`}
    >
      <svg viewBox="0 0 10 10" aria-hidden="true" className="mr-1 inline-block h-[.68em] w-[.72em] align-baseline">
        <path d={up ? "M5 .5 10 10H0Z" : "M5 9.5 0 0h10Z"} fill="currentColor" />
      </svg>
      <span aria-hidden="true">
        {up ? "+" : "−"}
        {Math.abs(n)}%
      </span>
      <span className="sr-only">{`${up ? "up" : "down"} ${Math.abs(n)}%`}</span>
    </span>
  );
}

/** Health score out of 100, drawn as a ring. */
export function ScoreRing({ score, bucket, size = 56 }: { score: number; bucket: Bucket; size?: number }) {
  const r = 24;
  const around = 2 * Math.PI * r;
  return (
    <span
      role="img"
      aria-label={`Health score ${score} out of 100`}
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 56 56" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--track)" strokeWidth="6" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke={BUCKET_COLOR[bucket]}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * around} ${around}`}
        />
      </svg>
      <span
        aria-hidden="true"
        className="num relative font-semibold tracking-tight text-ink"
        style={{ fontSize: size * 0.34 }}
      >
        {score}
      </span>
    </span>
  );
}

/**
 * Twelve weeks of health. The dashed line is the at-risk line, and the filled
 * area is the time spent below it. Pass the same `min` and `max` to a group of
 * lines and they can be compared with each other.
 */
export function HealthLine({
  history,
  line,
  min,
  max,
  height,
}: {
  history: number[];
  line: number;
  min: number;
  max: number;
  height?: number;
}) {
  const id = useId();
  const w = 200;
  const h = 58;
  const span = Math.max(1, max - min);
  const x = (i: number) => (i / (history.length - 1)) * w;
  const y = (v: number) => h - ((v - min) / span) * h;
  const lineY = y(line);
  const points = history.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const last = history[history.length - 1];

  return (
    <span
      className="health"
      style={height ? { height } : undefined}
      role="img"
      aria-label={`Health over 12 weeks, from ${history[0]} to ${last}. The at-risk line is ${line}.`}
    >
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        <clipPath id={id}>
          <rect x="0" y={lineY} width={w} height={Math.max(0, h - lineY) + 10} />
        </clipPath>
        <polygon
          points={`0,${lineY} ${points.join(" ")} ${w},${lineY}`}
          fill="var(--brand)"
          opacity="0.16"
          clipPath={`url(#${id})`}
        />
        <line
          x1="0"
          x2={w}
          y1={lineY}
          y2={lineY}
          stroke="var(--s-faint)"
          strokeWidth="1.25"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          points={points.join(" ")}
          fill="none"
          stroke="var(--brand)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <i aria-hidden="true" style={{ left: "100%", top: `${(y(last) / h) * 100}%` }} />
    </span>
  );
}

/** Shared scale for a group of health lines, with a little air above and below. */
export function healthRange(histories: (number[] | undefined)[], line: number): { min: number; max: number } {
  const all = histories.flatMap((h) => h ?? []).concat(line);
  return { min: Math.min(...all) - 2, max: Math.max(...all) + 2 };
}

/* Icons -------------------------------------------------------------------- */

const icon = (path: React.ReactNode, size: number) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="shrink-0"
  >
    {path}
  </svg>
);

type IconProps = { size?: number };

export const IconUpload = ({ size = 18 }: IconProps) =>
  icon(<path d="M12 15V4M7.5 8 12 3.5 16.5 8M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4" />, size);
export const IconDownload = ({ size = 18 }: IconProps) =>
  icon(<path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4" />, size);
export const IconClose = ({ size = 20 }: IconProps) => icon(<path d="M6 6l12 12M18 6 6 18" />, size);
export const IconSun = ({ size = 19 }: IconProps) =>
  icon(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </>,
    size,
  );
export const IconMoon = ({ size = 19 }: IconProps) =>
  icon(<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />, size);
/** A lens over a falling line. */
export const IconLens = () =>
  icon(
    <>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16 16 5.5 5.5M7 8.2l2.6 2.6 1.6-1.2 2.6 3" />
    </>,
    20,
  );
