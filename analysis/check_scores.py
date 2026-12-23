"""Rebuild ChurnLens's opening numbers in Python, without the app's code.

Scores the 380 sample accounts from the raw columns with pandas, following the
rules in the README, then compares the totals with what the app shows.

    pip install -r analysis/requirements.txt
    python analysis/check_scores.py
"""

import sys
from pathlib import Path

import numpy as np
import pandas as pd

WEIGHTS = {"Product Use": 30, "Satisfaction": 20, "Payments": 20, "Support Tickets": 15, "Account Reviews": 15}
AT_RISK_BELOW, HEALTHY_FROM = 40, 70

# What the app shows when it opens.
APP = {
    "Accounts at risk": 34,
    "Accounts to watch": 155,
    "Healthy accounts": 191,
    "Monthly revenue at risk ($k)": 87.2,
    "Share held by the first three (%)": 71,
    "First to save": "Halcyon Legal, Veldt Robotics, Vantage Realty",
    "Their health scores": "36, 29, 23",
    "Costliest signal": "Product Use",
    "Points it costs": 23,
}


def half_up(x):
    """Round .5 upward, as the app does."""
    return np.floor(x + 0.5)


def signals(a: pd.DataFrame) -> pd.DataFrame:
    """Five signals from 0 to 100, higher is healthier."""
    logins = (a.logins_30d / a.seats / 8 * 100).clip(0, 100)
    survey = (a.nps * 10).clip(0, 100)
    tenure = (a.tenure_months / 24 * 100).clip(0, 100)
    return pd.DataFrame({
        "Product Use": half_up(0.55 * logins + 0.45 * a.feature_adoption_pct.clip(0, 100)),
        "Satisfaction": half_up(0.7 * survey + 0.3 * tenure),
        "Payments": a.payment_failures.clip(upper=3).map({0: 100, 1: 55, 2: 25, 3: 8}),
        "Support Tickets": half_up((100 - a.tickets_90d / a.seats * 160).clip(0, 100)),
        "Account Reviews": half_up((100 - (a.last_qbr_days - 45) * 100 / 195).clip(0, 100)),
    })


def main() -> int:
    accounts = pd.read_csv(Path(__file__).parent / "sample-accounts.csv")
    weights = pd.Series(WEIGHTS)
    score = signals(accounts)
    accounts["health"] = half_up((score * weights).sum(axis=1) / weights.sum())

    risk = accounts[accounts.health < AT_RISK_BELOW].sort_values("mrr", ascending=False)
    first = risk.head(3)
    lost = ((100 - score.loc[risk.index]) * weights / weights.sum()).mean()

    python = {
        "Accounts at risk": len(risk),
        "Accounts to watch": int(accounts.health.between(AT_RISK_BELOW, HEALTHY_FROM - 1).sum()),
        "Healthy accounts": int((accounts.health >= HEALTHY_FROM).sum()),
        "Monthly revenue at risk ($k)": round(risk.mrr.sum() / 1000, 1),
        "Share held by the first three (%)": int(half_up(first.mrr.sum() / risk.mrr.sum() * 100)),
        "First to save": ", ".join(first.name),
        "Their health scores": ", ".join(first.health.astype(int).astype(str)),
        "Costliest signal": lost.idxmax(),
        "Points it costs": int(half_up(lost.max())),
    }
    table = pd.DataFrame({"Python": python, "App": APP})
    table["Match"] = table["Python"] == table["App"]
    print(table.to_string())
    matches = bool(table["Match"].all())
    print("\nEvery number matches." if matches else "\nSome numbers differ.")
    return 0 if matches else 1


if __name__ == "__main__":
    sys.exit(main())
