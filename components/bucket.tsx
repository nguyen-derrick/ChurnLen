import type { Bucket } from "@/lib/types";

export const BUCKET_COLOR: Record<Bucket, string> = {
  Healthy: "var(--color-healthy)",
  Watch: "var(--color-watch)",
  "At Risk": "var(--color-risk)",
};

export function BucketChip({ bucket }: { bucket: Bucket }) {
  const styles: Record<Bucket, string> = {
    Healthy: "border-healthy/40 bg-healthy/10 text-healthy",
    Watch: "border-watch/40 bg-watch/10 text-watch",
    "At Risk": "border-risk/40 bg-risk/10 text-risk",
  };
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] ${styles[bucket]}`}
    >
      {bucket}
    </span>
  );
}

export function ScoreText({ score, bucket }: { score: number; bucket: Bucket }) {
  const tone: Record<Bucket, string> = {
    Healthy: "text-healthy",
    Watch: "text-watch",
    "At Risk": "text-risk",
  };
  return <span className={`font-mono ${tone[bucket]}`}>{score}</span>;
}

export function formatMrr(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `$${(value / 1000).toFixed(1)}K`;
  return `$${value.toLocaleString("en-US")}`;
}
