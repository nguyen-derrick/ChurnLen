/**
 * Written rules that read the scored accounts and compose short notes.
 *
 * The same accounts always give the same notes: there is no model, no network
 * call and no key. A rule is a pure function, so "does this fire here, and
 * does it say the right thing" is an ordinary unit test. The limit is that it
 * only finds what somebody wrote a rule for.
 */

import { plural } from "@/lib/format";

export { plural };

/** Ordered worst-to-best. The order is the display order. */
export type Severity = "critical" | "serious" | "warning" | "info" | "good";

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  serious: 1,
  warning: 2,
  info: 3,
  good: 4,
};

/**
 * A number that appears in the prose, carried separately so the UI can show
 * the receipts next to the sentence. If a figure is in `body`, it belongs here
 * too — that invariant is what makes the narrative auditable.
 */
export interface Evidence {
  label: string;
  value: string;
}

export interface Insight {
  /** Stable across runs. Used for React keys and for the ordering tie-break. */
  id: string;
  severity: Severity;
  /** One declarative line: the finding, not a heading. */
  title: string;
  /** Two or three sentences, composed from the data. */
  body: string;
  evidence: Evidence[];
  /** What to actually do. Omitted when there is nothing to do yet. */
  recommendation?: string;
  /**
   * How much of the subject this finding covers — share of MRR, share of
   * accounts, size of the error. Breaks ties within a severity so the biggest
   * finding leads. Not a confidence score.
   */
  weight: number;
}

export interface Rule<TInput> {
  id: string;
  /** Short note on what this rule looks for. */
  describes: string;
  /** Returns null when the rule does not fire — the common case. */
  evaluate: (input: TInput) => Omit<Insight, "id"> | null;
}

/**
 * Runs every rule and returns the findings worst-first.
 *
 * Ordering is fully deterministic: severity, then weight descending, then rule
 * id alphabetically. The final tie-break on id matters — without it, two
 * equally-weighted findings could swap places between renders and the page
 * would appear to shuffle on its own.
 */
export function runRules<TInput>(
  rules: Rule<TInput>[],
  input: TInput,
  options: { limit?: number } = {},
): Insight[] {
  const found: Insight[] = [];

  for (const rule of rules) {
    let result: Omit<Insight, "id"> | null;
    try {
      result = rule.evaluate(input);
    } catch {
      // A rule that throws on unusual data must not take the page down with
      // it. Skipping one finding is a far better failure than an error screen.
      continue;
    }
    if (result) found.push({ ...result, id: rule.id });
  }

  found.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      b.weight - a.weight ||
      a.id.localeCompare(b.id),
  );

  return options.limit ? found.slice(0, options.limit) : found;
}

/* ===========================================================================
   Sentence composition
   ---------------------------------------------------------------------------
   Small helpers so rules read like prose and the output does not develop the
   telltale seams of string concatenation — "1 accounts", "a increase",
   double spaces, a stray comma before a period.
   =========================================================================== */

/** "is" / "are", agreeing with a count. */
export function verb(n: number, singular = "is", pluralForm = "are"): string {
  return Math.abs(n) === 1 ? singular : pluralForm;
}

/** Joins a list the way a person writes one: "a, b and c". */
export function list(items: string[], conjunction = "and"): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} ${conjunction} ${items[items.length - 1]}`;
}

/** Collapses the whitespace and punctuation seams left by template assembly. */
export function sentence(...parts: (string | false | null | undefined)[]): string {
  return parts
    .filter((p): p is string => typeof p === "string" && p.length > 0)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/([.,;:!?]){2,}/g, "$1")
    .trim();
}
