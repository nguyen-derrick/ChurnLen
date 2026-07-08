import { compositeScore, subscores } from "./score";
import { DEFAULT_WEIGHTS, type Account, type PlanTier } from "./types";

/**
 * Synthetic book of business. Every account is drawn from a latent "health"
 * variable, so the risk factors correlate the way they do in a real book:
 * the account that stopped logging in is also the one whose card started
 * failing and whose QBR never got rescheduled. That correlation is what
 * gives the scoring model real signal to find.
 *
 * Deterministic per seed: the default seed renders the same book on server
 * and client (no hydration flicker), and "Regenerate" just draws a new seed.
 */

export const DEFAULT_SEED = 20260707;
export const DEFAULT_COUNT = 380;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PREFIX = [
  "Northwind", "Bluepeak", "Cinder", "Halcyon", "Marlow", "Vantage", "Copper",
  "Silverline", "Oakfield", "Brightwater", "Stonegate", "Fernhill", "Cascadia",
  "Ironwood", "Lakeshore", "Redwood", "Summit", "Harborview", "Meridian",
  "Wildoak", "Clearford", "Ashgrove", "Pinnacle", "Riverton", "Goldcrest",
  "Windermere", "Fairbank", "Larkspur", "Duneside", "Everline", "Kestrel",
  "Moorland", "Sablepoint", "Thornbury", "Veldt", "Wexford", "Yarrow",
  "Zephyr", "Alderman", "Beaconhill", "Cobaltbay", "Driftstone", "Elmsworth",
  "Foxglove", "Granton", "Hollybrook", "Ivywell", "Juniper", "Kilnworth",
];
const SUFFIX = [
  "Logistics", "Health", "Labs", "Retail Group", "Financial", "Media",
  "Manufacturing", "Software", "Consulting", "Insurance", "Foods", "Energy",
  "Travel", "Legal", "Robotics", "Analytics", "Realty", "Biotech",
  "Studios", "Systems", "Partners", "Supply Co", "Networks", "Clinics",
];

function pick<T>(rand: () => number, arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

/** Skew a uniform draw toward lo (k>1) or hi (k<1) */
function skew(rand: () => number, k: number): number {
  return Math.pow(rand(), k);
}

export function generateBook(
  seed: number = DEFAULT_SEED,
  count: number = DEFAULT_COUNT
): Account[] {
  const rand = mulberry32(seed);
  const accounts: Account[] = [];
  const usedNames = new Set<string>();

  for (let i = 0; i < count; i++) {
    // Latent health: most books skew healthy-ish with a real at-risk tail
    const h = skew(rand, 0.62); // 0 = dying, 1 = thriving
    const noise = () => (rand() - 0.5) * 0.22;
    const hv = (weight: number) => Math.min(1, Math.max(0, h * weight + (1 - weight) * rand()));

    let name = `${pick(rand, PREFIX)} ${pick(rand, SUFFIX)}`;
    while (usedNames.has(name)) name = `${pick(rand, PREFIX)} ${pick(rand, SUFFIX)}`;
    usedNames.add(name);

    const tierRoll = rand();
    const tier: PlanTier = tierRoll < 0.45 ? "Starter" : tierRoll < 0.8 ? "Growth" : "Enterprise";
    const seats =
      tier === "Starter"
        ? 3 + Math.floor(rand() * 12)
        : tier === "Growth"
          ? 15 + Math.floor(rand() * 60)
          : 75 + Math.floor(rand() * 425);
    const perSeatPrice = tier === "Starter" ? 29 : tier === "Growth" ? 42 : 55;
    const mrr = Math.round((seats * perSeatPrice * (0.85 + rand() * 0.4)) / 10) * 10;

    const tenureMonths = 1 + Math.floor(skew(rand, 0.8) * 54);

    // Correlated risk factors, each mostly driven by latent health
    const usageH = Math.min(1, Math.max(0, hv(0.75) + noise()));
    const logins30 = Math.round(seats * usageH * (4 + rand() * 7));
    const featureAdoptionPct = Math.round(Math.min(100, Math.max(2, usageH * 90 + rand() * 18)));

    const npsH = Math.min(1, Math.max(0, hv(0.7) + noise()));
    const nps = Math.round(Math.min(10, Math.max(0, npsH * 9.5 + rand() * 1.5)));

    const billingH = hv(0.65);
    const paymentFailures =
      billingH > 0.55 ? 0 : billingH > 0.35 ? (rand() < 0.6 ? 1 : 0) : rand() < 0.5 ? 2 : rand() < 0.7 ? 1 : 3;

    const supportH = hv(0.55);
    const tickets90 = Math.round(seats * (1 - supportH) * (0.12 + rand() * 0.5));

    const relH = hv(0.6);
    const lastQbrDays = Math.round(20 + (1 - relH) * 260 + rand() * 30);

    const account: Account = {
      id: `A-${(1000 + i).toString(36).toUpperCase()}${Math.floor(rand() * 46656)
        .toString(36)
        .toUpperCase()
        .padStart(3, "0")}`,
      name,
      tier,
      mrr,
      seats,
      tenureMonths,
      logins30,
      tickets90,
      nps,
      lastQbrDays,
      paymentFailures,
      featureAdoptionPct,
    };

    // 12-week modeled score history: declining accounts got worse recently,
    // improving accounts recovered. Drift direction leans on latent health.
    const current = compositeScore(subscores(account), DEFAULT_WEIGHTS);
    const drift = (h - 0.42) * 26 + (rand() - 0.5) * 12; // points gained over the window
    const history: number[] = [];
    for (let w = 0; w < 12; w++) {
      const back = (11 - w) / 11; // 1 = 11 weeks ago, 0 = now
      const past = current - drift * back + (rand() - 0.5) * 4;
      history.push(Math.round(Math.min(100, Math.max(0, past))));
    }
    history[11] = current;
    account.history = history;

    accounts.push(account);
  }

  return accounts;
}
