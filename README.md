# ChurnLens

Customer health dashboard that finds the accounts most likely to leave, explains
why and suggests the next step. By [Derrick Nguyen](https://derricknguyen.vercel.app/).

**[Open the live tool](https://churnlens-dn.vercel.app)**

![ChurnLens overview: $87.2k of monthly revenue at risk, and the three accounts to save first, each with a health score, 12-week line, main reason and next step](docs/images/overview.png)

It opens on **Save These First**: the at-risk accounts with the most monthly
revenue, each with a health score, a 12-week line, the main reason and what to
do next. The app starts with 380 made-up sample accounts.

## Pages

- **Overview**: who to save first, a map of every account by health and revenue,
  the top reasons, and the start of the account list
- **Accounts**: every account, with search, filters, sorting and a download of
  the at-risk list. Select one for its full breakdown.
- **Insights**: the 12-week trend in revenue at risk, and short notes on what
  stands out
- **Scoring**: sliders for how much each signal counts and where at risk begins.
  Every account is scored again as they move.
- **Import Accounts**: upload a Salesforce report export or another CSV file

![Map of 380 accounts by health score and monthly revenue, with three large at-risk accounts named, next to the top reasons for lost health points, led by low product use](docs/images/account-map.png)

## How the Score Works

Five signals each score 0 to 100. Their weighted average is the health score.

| Signal | Default weight | How it is scored |
| --- | --- | --- |
| Product Use | 30% | 55% logins per seat in 30 days (8 is full marks), 45% share of features used |
| Satisfaction | 20% | 70% latest survey score out of 10, 30% time as a customer (24 months is full marks) |
| Payments | 20% | Declined payments in 90 days: none is 100, one is 55, two is 25, three or more is 8 |
| Support Tickets | 15% | Tickets per seat in 90 days. None is 100, about one for every three seats is 50. |
| Account Reviews | 15% | Days since the last review: 45 or fewer is 100, 240 or more is 0 |

70 and up is Healthy, 40 to 69 is Watch, and below 40 is At Risk. At-risk
accounts are ranked by monthly revenue.

The reasons are the signals costing an account the most points. The next step
and the notes come from written rules in [lib/score.ts](lib/score.ts) and
[lib/insights/rules.ts](lib/insights/rules.ts), so the same accounts always give
the same advice.

<img src="docs/images/account.png" width="480" alt="Breakdown for one account, Halcyon Legal: health 36, down from 44 in 12 weeks, the next step, and the points lost to low product use, no recent review and a poor survey score">

The weights are a starting point based on judgment. With a record of which
customers really left, they could be set from that evidence instead.

Below, payments count for more than the default and product use for less, which
changes the three accounts to save first.

![Scoring page with payments raised to 42% of the score and product use lowered to 17%, and the result: $77.0k a month at risk, 33 accounts at risk, 110 to watch and 237 healthy](docs/images/scoring.png)

### Checked in Python

[check_scores.py](analysis/check_scores.py) scores the 380 sample accounts again
with pandas, without the app's code, and gets the same totals, first three
accounts and top reason.

```bash
pip install -r analysis/requirements.txt
python analysis/check_scores.py
```

## Importing Accounts

In Salesforce, open an accounts report, choose Export, then Details Only and the
.csv format. ChurnLens reads the usual column names, custom fields such as
`MRR__c`, currency codes, and the total lines Salesforce adds at the bottom.

Only the account name and monthly revenue are required. The columns it reads:

```
name, tier, mrr, seats, tenure_months, logins_30d, tickets_90d, nps,
last_qbr_days, payment_failures, feature_adoption_pct
```

Missing columns and empty cells get a typical value, and missing payments or
tickets count as none. An imported file is one moment in time, so no 12-week
change is shown for it.

Files are read in the browser and never uploaded. Accounts and settings are
saved in that browser only, and Clear Saved Data removes them.

## Run It

```bash
npm install
npm run dev     # http://localhost:3000
npm test
npm run build
```

Built with Next.js, TypeScript, Recharts and Tailwind CSS. No environment
variables are needed.
