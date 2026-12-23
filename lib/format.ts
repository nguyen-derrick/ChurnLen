/** $28.0k, $1.25M, $950. Short enough for a row, exact enough to compare. */
export function money(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 10_000) return `$${(value / 1000).toFixed(1)}k`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/** $28,020, for account details where the exact figure matters. */
export function moneyFull(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

/** "1 account" / "4 accounts" */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n.toLocaleString("en-US")} ${Math.abs(n) === 1 ? singular : pluralForm}`;
}

const SMALL_WORDS = new Set(["a", "an", "the", "of", "in", "on", "to", "by", "for", "from", "and", "or", "with", "than", "at", "per"]);

/** "Nothing is at risk" becomes "Nothing Is at Risk". Figures and names are left alone. */
export function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word, i) => (i > 0 && SMALL_WORDS.has(word) ? word : word.replace(/^[a-z]/, (c) => c.toUpperCase())))
    .join(" ")
    .replace(/-([a-z])/g, (_, c: string) => `-${c.toUpperCase()}`);
}
