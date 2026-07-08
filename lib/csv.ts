import type { Account, PlanTier, ScoredAccount } from "./types";

/**
 * CSV in and out. The parser is deliberately tolerant about headers (case,
 * separators, a few aliases) because real exports from a CRM never match a
 * schema doc exactly. Everything runs in the browser; uploaded books never
 * leave the machine.
 */

export const CSV_COLUMNS = [
  "name",
  "tier",
  "mrr",
  "seats",
  "tenure_months",
  "logins_30d",
  "tickets_90d",
  "nps",
  "last_qbr_days",
  "payment_failures",
  "feature_adoption_pct",
] as const;

const HEADER_ALIASES: Record<string, string> = {
  account: "name",
  account_name: "name",
  company: "name",
  customer: "name",
  plan: "tier",
  plan_tier: "tier",
  mrr_usd: "mrr",
  monthly_revenue: "mrr",
  seat_count: "seats",
  licenses: "seats",
  users: "seats",
  tenure: "tenure_months",
  months: "tenure_months",
  tenure_mo: "tenure_months",
  logins: "logins_30d",
  logins30: "logins_30d",
  logins_last_30: "logins_30d",
  tickets: "tickets_90d",
  tickets90: "tickets_90d",
  support_tickets: "tickets_90d",
  nps_score: "nps",
  qbr_days: "last_qbr_days",
  last_qbr: "last_qbr_days",
  days_since_qbr: "last_qbr_days",
  failures: "payment_failures",
  failed_payments: "payment_failures",
  adoption: "feature_adoption_pct",
  feature_adoption: "feature_adoption_pct",
  adoption_pct: "feature_adoption_pct",
};

function normalizeHeader(h: string): string {
  const key = h.trim().toLowerCase().replace(/[\s\-\/]+/g, "_").replace(/%/g, "pct");
  return HEADER_ALIASES[key] ?? key;
}

function normalizeTier(raw: string): PlanTier {
  const t = raw.trim().toLowerCase();
  if (/^(enterprise|scale|premium|ent)/.test(t)) return "Enterprise";
  if (/^(growth|team|pro|business|mid)/.test(t)) return "Growth";
  return "Starter";
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let curr = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        curr += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(curr.trim());
      curr = "";
    } else {
      curr += ch;
    }
  }
  out.push(curr.trim());
  return out;
}

export function parseAccountsCsv(text: string): { accounts: Account[]; errors: string[] } {
  const errors: string[] = [];
  const accounts: Account[] = [];

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    return { accounts, errors: ["Need a header row and at least one data row."] };
  }

  const headers = splitCsvLine(lines[0]).map(normalizeHeader);
  const idx = (col: string) => headers.indexOf(col);
  if (idx("name") === -1 || idx("mrr") === -1) {
    return {
      accounts,
      errors: [
        `Header must include at least "name" and "mrr". Recognized columns: ${CSV_COLUMNS.join(", ")}.`,
      ],
    };
  }

  const num = (cols: string[], i: number, fallback: number) => {
    if (i === -1 || i >= cols.length) return fallback;
    const v = Number(cols[i].replace(/[$,%\s]/g, ""));
    return Number.isFinite(v) ? v : fallback;
  };

  for (let n = 1; n < lines.length; n++) {
    const cols = splitCsvLine(lines[n]);
    const name = idx("name") < cols.length ? cols[idx("name")] : "";
    if (!name) {
      errors.push(`Line ${n + 1}: missing account name, skipped.`);
      continue;
    }
    accounts.push({
      id: `U-${n.toString().padStart(4, "0")}`,
      name,
      tier: normalizeTier(idx("tier") !== -1 && idx("tier") < cols.length ? cols[idx("tier")] : ""),
      mrr: Math.max(0, num(cols, idx("mrr"), 0)),
      seats: Math.max(1, Math.round(num(cols, idx("seats"), 1))),
      tenureMonths: Math.max(0, Math.round(num(cols, idx("tenure_months"), 12))),
      logins30: Math.max(0, Math.round(num(cols, idx("logins_30d"), 0))),
      tickets90: Math.max(0, Math.round(num(cols, idx("tickets_90d"), 0))),
      nps: Math.min(10, Math.max(0, Math.round(num(cols, idx("nps"), 7)))),
      lastQbrDays: Math.max(0, Math.round(num(cols, idx("last_qbr_days"), 90))),
      paymentFailures: Math.max(0, Math.round(num(cols, idx("payment_failures"), 0))),
      featureAdoptionPct: Math.min(100, Math.max(0, num(cols, idx("feature_adoption_pct"), 50))),
    });
  }

  if (accounts.length === 0 && errors.length === 0) errors.push("No data rows found.");
  return { accounts, errors };
}

export function accountsToCsv(accounts: Account[]): string {
  const header = CSV_COLUMNS.join(",");
  const rows = accounts.map((a) =>
    [
      /[",]/.test(a.name) ? `"${a.name.replace(/"/g, '""')}"` : a.name,
      a.tier,
      a.mrr,
      a.seats,
      a.tenureMonths,
      a.logins30,
      a.tickets90,
      a.nps,
      a.lastQbrDays,
      a.paymentFailures,
      a.featureAdoptionPct,
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

export function atRiskToCsv(scored: ScoredAccount[]): string {
  const rows = scored
    .filter((a) => a.bucket === "At Risk")
    .sort((a, b) => b.mrr - a.mrr)
    .map((a) =>
      [
        /[",]/.test(a.name) ? `"${a.name.replace(/"/g, '""')}"` : a.name,
        a.tier,
        a.mrr,
        a.score,
        `"${a.drivers.map((d) => d.text).join("; ").replace(/"/g, '""')}"`,
      ].join(",")
    );
  return ["name,tier,mrr,score,top_drivers", ...rows].join("\n");
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
