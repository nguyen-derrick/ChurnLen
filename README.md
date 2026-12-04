# ChurnLens

Churn-risk scoring for a SaaS book of business. Load a book — synthetic or your
own CSV — score every account with a model you can read in full, and see who is
at risk, why, and who is worth saving first.

Three pages:

- **Overview** — MRR at risk as the headline figure, bucket counts, the score
  distribution with the live thresholds drawn on it, a 12-week at-risk MRR
  trend, a generated written brief on the book, and the largest at-risk accounts
- **Accounts** — a sortable, filterable table; any row opens a breakdown with
  the top three drivers, a subscore profile, the underlying fields, and a
  suggested play
- **Settings** — weight sliders and bucket thresholds with live rescoring,
  regenerate, CSV upload and download, clear stored data

## Privacy by architecture

Everything runs in the browser, in TypeScript: no backend, no API keys, no
telemetry. An uploaded CSV is parsed, scored and rendered on the page, and the
only copy outside it is in that browser's `localStorage`, which one button
clears. That is what makes it safe to point at a real book of business without a
security review first.

## How the model works

Five factors, each mapped to a 0–100 subscore by a formula you can read in
[lib/score.ts](lib/score.ts):

| Factor | Default weight | Subscore |
| --- | --- | --- |
| Usage | 30% | Logins per seat per 30d (8/seat = full credit), blended 55/45 with feature adoption % |
| Engagement | 20% | NPS (0–10) blended 70/30 with tenure (24 mo = full cushion) |
| Billing health | 20% | Payment failures in 90d: 0→100, 1→55, 2→25, 3+→8 |
| Support signals | 15% | Tickets per seat per quarter, neutral at ~1 per 2 seats |
| Relationship recency | 15% | Days since the last QBR: full credit ≤45d, zero by 240d |

The score is a weight-normalized blend, bucketed **Healthy (70+) / Watch (40–69)
/ At Risk (<40)**. Weights and thresholds are editable with live rescoring; if
the weights do not sum to 100 they are normalized at scoring time, so only their
relative sizes matter.

**Drivers.** Each account's top three drivers are the factors costing it the
most *weighted* points right now, phrased with the underlying stat ("No QBR in
210 days", "2 payment failures in the last 90 days", "−12.4 pts"). Because a
driver's penalty is defined as the weighted points that factor is losing,
"fixing the top driver" recovers exactly that many points — no modeling
assumption is involved in that claim.

## Why weighted scoring instead of a trained model

Because the consumer is a CS team, not a model registry.

1. **Explainability is the product.** "You are at 34 because logins collapsed
   and the card failed twice" survives contact with an account exec. A SHAP plot
   does not.
2. **The intervention needs the driver, not the probability.** The right play
   changes depending on *which* factor is dragging — billing outreach, a QBR,
   enablement. A transparent decomposition gives you that for free; a single
   churn probability does not.
3. **N is small and the labels are murky.** A few hundred accounts with a
   disputed definition of churn is exactly where a trained model overfits and
   loses trust in its first pipeline review. A weighted model is arguable in a
   meeting, tunable in Settings, and wrong in ways everyone can see.

The honest trade-off: **the weights encode opinion, not evidence.** Once there
are a few hundred labeled churn events, fit a logistic regression offline,
compare its coefficients against these weights, and move the sliders. The
dashboard does not change; only the numbers in Settings do.

## The written brief is rule-based, not a language model

The Overview page writes a short brief on the book — what is concentrated where,
which factor is the book-wide drag, how much is recoverable, whether the trend
is deteriorating. It is labeled **Rule-based** in the UI and it is not an LLM.

It is a registry of pure functions in [lib/insights/rules.ts](lib/insights/rules.ts)
run by a tiny engine in [lib/insights/engine.ts](lib/insights/engine.ts). Each
rule either returns a finding or returns `null`, and every finding carries the
figures it quotes as `evidence`, rendered beside the prose. The design
properties that follow from that:

- **It cannot hallucinate a number.** Every figure in a sentence is also in that
  finding's receipts, and the test suite asserts the pair exists.
- **It is reproducible.** The same book produces the same findings in the same
  order, every time, with no key and no per-request cost.
- **It can say nothing.** A rule with nothing to report returns `null` rather
  than padding. A brief that always has five bullet points is decoration.
- **Two of the rules criticize the configuration, not the data.**
  `weight-concentration` fires when the weights have collapsed onto one factor,
  so the composite is a relabeling of a single input; `threshold-sanity` fires
  when the thresholds leave no usable Watch band, flag most of the book, or
  make an alert that can never fire. A scoring tool that only ever comments on
  the data lets a user quietly tune their way to good news.

What this approach cannot do is answer a free-form question about the book, or
notice a pattern nobody wrote a rule for. That is the real trade, and an LLM
would be the right tool for a question box. For a dashboard brief that has to be
correct every time, auditable, and free to run, rules win.

## Design system

`app/tokens.css`, `lib/design/viz.ts` and `components/ds/` are a small design
system shared byte-for-byte with a sibling app, differing only in the accent
hue (ChurnLens is violet; the accent is deliberately *not* in the green/amber/red
family the status colors occupy, so a brand color can never be mistaken for a
health signal). Charts draw from a categorical palette validated for
colour-vision deficiency, and every chart has a table view behind a toggle.

One decision worth calling out, because it is the kind of thing that looks like
a downgrade until you ask why: **the score histogram is a single hue.** An
earlier version coloured each bar by its bucket. That encodes the x-axis a
second time — the bucket is *derived* from the score the axis already shows —
and it does so using the one hue pair (green against red) that red/green colour
blindness cannot separate. The thresholds are the part a reader cannot otherwise
see, and they move when the sliders in Settings move, so the chart draws those
instead.

## Synthetic data

The generator ([lib/generate.ts](lib/generate.ts)) draws each account from a
latent health variable, so the risk factors correlate the way they do in a real
book: the account that stopped logging in is also the one with failing payments
and a stale QBR. That correlation is asserted in the test suite rather than
assumed. Seeded and deterministic; "Regenerate" draws a new seed.

## CSV schema

```
name,tier,mrr,seats,tenure_months,logins_30d,tickets_90d,nps,last_qbr_days,payment_failures,feature_adoption_pct
```

Only `name` and `mrr` are required. Missing columns get **neutral defaults
rather than zeros**, so a partial export does not score every account as a
disaster. Header aliases from common CRM exports are recognized (account, plan,
licenses, logins, days_since_qbr, …), and currency symbols and `%` are stripped.
Download a sample from Settings to see the exact shape.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000 — opens on a fully scored book, no empty state
npm test        # 54 tests
npm run build
```

The suite covers subscore bounds and edge cases, bucket boundaries, driver
ordering, the generator's factor correlations, and the rule engine: that each
rule fires on its condition and stays silent otherwise, that findings are
ordered by severity, that every finding carries evidence, and that one rule
throwing cannot blank the page.

Deploy: push to GitHub, import in Vercel. No environment variables.
