# ChurnLens

Churn risk scoring for a SaaS book of business. Load a book (synthetic or your own CSV), score every account with a fully transparent weighted model, and see who is at risk, why, and who is worth saving first.

- **Overview** — total MRR, MRR at risk, bucket counts, score distribution, 12-week at-risk MRR trend, and the top at-risk accounts by MRR
- **Accounts** — sortable/filterable table; row click opens a breakdown drawer with the top-3 drivers, a subscore radar, raw fields, and a suggested play
- **Settings** — weight sliders and thresholds with live rescoring, regenerate, CSV upload/download, clear stored data

## Privacy by architecture

Everything runs client-side in TypeScript: no backend, no API keys, no telemetry. An uploaded CSV is parsed, scored, and rendered entirely in the browser, and persists only to that browser's localStorage (one click clears it). That makes it safe to point at a real book of business without a security review.

## How the model works

Five factors, each mapped to a 0–100 subscore with a formula you can read in [lib/score.ts](lib/score.ts):

| Factor | Default weight | Subscore |
| --- | --- | --- |
| Usage | 30% | Logins per seat per 30d (8/seat = full credit), blended 55/45 with feature adoption % |
| Engagement | 20% | NPS (0–10) blended 70/30 with tenure (24 mo = full cushion) |
| Billing health | 20% | Payment failures in 90d: 0→100, 1→55, 2→25, 3+→8 |
| Support signals | 15% | Tickets per seat per quarter, neutral at ~1 per 2 seats |
| Relationship recency | 15% | Days since last QBR: full credit ≤45d, zero by 240d |

Final score = weight-normalized blend, bucketed **Healthy (70+) / Watch (40–69) / At Risk (<40)**. Weights and thresholds are editable with live rescoring; if the weights don't sum to 100 they're normalized at scoring time.

**Drivers**: each account's top 3 drivers are the factors costing it the most weighted points right now, phrased with the underlying stat ("No QBR in 210 days", "2 payment failures in the last 90 days", "−12.4 pts"). Fixing the top driver reads directly as points recoverable.

## Why weighted scoring instead of ML

Because the consumer is a CS team, not a model registry.

1. **Explainability is the product.** "You're at 34 because logins collapsed and the card failed twice" survives contact with an account exec; a SHAP plot does not.
2. **The intervention needs the driver, not the probability.** The play changes based on *which* factor is dragging (billing outreach vs QBR vs enablement) — a transparent decomposition gives you that for free.
3. **N is small and the labels are murky.** A few hundred accounts with disputed churn definitions is where trained models overfit and lose trust in the first pipeline review. A weighted model is arguable in a meeting, tunable in Settings, and wrong in ways everyone can see and fix.

The honest trade-off: weights encode opinion, not evidence. Once there are a few hundred labeled churn events, fit a logistic regression offline, compare its coefficients to the weights, and adjust — the dashboard doesn't change, only the numbers in Settings do.

## Synthetic data

The generator ([lib/generate.ts](lib/generate.ts)) draws each account from a latent health variable so risk factors correlate the way they do in a real book: the account that stopped logging in is also the one with failing payments and a stale QBR. That correlation is verified in the test suite (at-risk accounts carry a 30+ pt higher payment-failure rate than healthy ones). Seeded and deterministic; "Regenerate" draws a new seed.

## CSV schema

```
name,tier,mrr,seats,tenure_months,logins_30d,tickets_90d,nps,last_qbr_days,payment_failures,feature_adoption_pct
```

Only `name` and `mrr` are required; missing columns get neutral defaults. Header aliases from common CRM exports are recognized (account, plan, licenses, logins, days_since_qbr, …), currency symbols and `%` are stripped. Download a sample from Settings to see the exact shape.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000 — loads with a full scored book, no empty states
npm test        # vitest: subscore bounds, bucket edges, driver ordering, generator correlations
npm run build
```

Deploy: push to GitHub → import in Vercel. No env vars.

## Stack

Next.js (App Router) + TypeScript + Tailwind v4 + Recharts. Scoring, generation, and CSV parsing are pure TypeScript modules with unit tests.
