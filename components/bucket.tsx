import type { Bucket } from "@/lib/types";
import { StatusBadge, type Tone } from "@/components/ds";

/**
 * Bucket presentation.
 *
 * A bucket is a STATUS, so it uses the reserved status palette — and it is
 * never shown as color alone. `StatusBadge` pairs every tone with an icon and
 * the bucket's name, which is what makes it legible to a reader who cannot
 * distinguish the status green from the status red: those two sit at deutan
 * ΔE 4.0, the single worst pair in the system.
 */
export const BUCKET_TONE: Record<Bucket, Tone> = {
  Healthy: "good",
  Watch: "warning",
  "At Risk": "critical",
};

/** Fills, for the few places a bucket legitimately drives a mark's color. */
export const BUCKET_COLOR: Record<Bucket, string> = {
  Healthy: "var(--good)",
  Watch: "var(--warning)",
  "At Risk": "var(--critical)",
};

/** Text steps. The raw fills are illegal as small text on a light surface. */
export const BUCKET_INK: Record<Bucket, string> = {
  Healthy: "text-good-ink",
  Watch: "text-warning-ink",
  "At Risk": "text-critical-ink",
};

export function BucketChip({
  bucket,
  size = "md",
}: {
  bucket: Bucket;
  size?: "sm" | "md";
}) {
  return (
    <StatusBadge tone={BUCKET_TONE[bucket]} size={size}>
      {bucket}
    </StatusBadge>
  );
}

export function ScoreText({ score, bucket }: { score: number; bucket: Bucket }) {
  return (
    <span className={`font-semibold tabular-nums ${BUCKET_INK[bucket]}`}>
      {score}
    </span>
  );
}

export function formatMrr(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 10_000) return `$${(value / 1000).toFixed(1)}k`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/** Exact figure, for tooltips and tables where the rounding would matter. */
export function formatMrrFull(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}
