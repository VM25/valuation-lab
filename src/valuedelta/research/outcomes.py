"""Later reported results beside the ranges expected before closing.

Descriptive only. Later deals, disposals and accounting changes also move these figures.
"""

from __future__ import annotations

from datetime import date

import numpy as np
import pandas as pd

from valuedelta.optimization.search import Mix
from valuedelta.transactions.deal import Evaluator

YEARS = (1, 2, 3)
RANGES = {"q05": 0.05, "q10": 0.10, "q50": 0.50, "q90": 0.90, "q95": 0.95}
NEAR_TIE = 10
FILED = (
    "operating_income",
    "depreciation_amortization",
    "depreciation",
    "amortization",
    "impairment",
    "interest",
    "long_debt",
    "total_debt",
    "current_debt",
    "cash",
    "short_investments",
)


def expected(evaluator: Evaluator, price: float, weights: Mix) -> pd.DataFrame:
    """Ranges for the combined company in the years after the reference date."""
    schedule = evaluator.evaluate(price, weights).schedule
    found = {
        "revenue": evaluator.revenue,
        "margin": evaluator.ebitda / evaluator.revenue,
        "leverage": schedule.leverage,
        "coverage": schedule.coverage,
    }
    rows = {
        (measure, year): {
            name: float(np.quantile(paths[:, year - 1], q, method="inverted_cdf"))
            if measure in ("leverage", "coverage")  # Loss years are infinite, so no averaging.
            else float(np.quantile(paths[:, year - 1], q))
            for name, q in RANGES.items()
        }
        for measure, paths in found.items()
        for year in YEARS
    }
    table = pd.DataFrame.from_dict(rows, orient="index")
    table.index = pd.MultiIndex.from_tuples(list(rows), names=["measure", "year"])
    return table


def reported(history: pd.DataFrame, reference: date, closed: date) -> pd.DataFrame:
    """Acquirer's three fiscal years from the one nearest a year after the reference date.

    A fiscal year that began before closing holds only part of the target.
    """
    h = history.sort_index().reindex(columns=["revenue", *FILED]) / 1e6
    # Amortization alone would understate profit, so depreciation has to be filed too.
    parts = h["depreciation"] + h["amortization"].fillna(0)
    noncash = h["depreciation_amortization"].fillna(parts)
    ebitda = h["operating_income"] + noncash + h["impairment"].fillna(0)
    debt = h["long_debt"].fillna(h["total_debt"]) + h["current_debt"].fillna(0)
    cash = h["cash"] + h["short_investments"].fillna(0)
    ends = pd.DatetimeIndex(h.index)
    distance = np.abs((ends - (pd.Timestamp(reference) + pd.DateOffset(years=1))).days.to_numpy())
    near = np.flatnonzero(distance <= distance.min() + NEAR_TIE)
    rows: dict[int, dict[str, object]] = {}
    for year, at in zip(YEARS, range(int(near[-1]), len(h)), strict=False):
        end = ends[at]
        profit = float(ebitda.iloc[at])
        net = max(float(debt.iloc[at] - cash.iloc[at]), 0.0)
        rows[year] = {
            "end": end.date(),
            "revenue": float(h["revenue"].iloc[at]),
            "margin": profit / float(h["revenue"].iloc[at]),
            "leverage": np.inf if profit <= 0 else net / profit,
            "coverage": profit / float(h["interest"].iloc[at]),
            "whole_year": bool(end - pd.DateOffset(years=1) >= pd.Timestamp(closed)),
        }
    return pd.DataFrame.from_dict(rows, orient="index")


def against(made: pd.DataFrame, seen: pd.DataFrame) -> pd.DataFrame:
    """One row per measure and year that was reported."""
    columns = [str(c) for c in made.columns]
    actuals = seen.to_dict(orient="index")
    rows = []
    for measure, year, *values in made.reset_index().itertuples(index=False, name=None):
        q = dict(zip(columns, values, strict=True))
        found = actuals.get(year, {})
        actual = float(found.get(measure, np.nan))
        if np.isnan(actual):
            continue
        middle = float(q["q50"])
        rows.append(
            {
                "measure": measure,
                "year": year,
                "actual": actual,
                "expected": middle,
                "error": actual / middle - 1 if middle > 0 else np.nan,
                "inside 80%": bool(q["q10"] <= actual <= q["q90"]),
                "inside 90%": bool(q["q05"] <= actual <= q["q95"]),
                "whole_year": bool(found["whole_year"]),
            }
        )
    return pd.DataFrame(rows)
