"""Forecast ranges made at past dates compared with what companies later reported."""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.stats import norm

from valuedelta.simulation.calibrate import OperatingModel
from valuedelta.simulation.panel import MEASURES
from valuedelta.types import Floats

HORIZONS = (1, 2, 3)
LEVELS = (0.5, 0.8, 0.9)
TESTED = ("growth", "margin")
METHODS = ("model", "no persistence", "last value", "company average")


def crps(actual: Floats, center: Floats, spread: Floats) -> Floats:
    """Continuous ranked probability score of a normal forecast; lower is better."""
    safe = np.where(spread > 0, spread, 1.0)
    z = (actual - center) / safe
    score = safe * (z * (2 * norm.cdf(z) - 1) + 2 * norm.pdf(z) - 1 / np.sqrt(np.pi))
    value: Floats = np.where(spread > 0, score, np.abs(actual - center))
    return value


def forecasts(
    known: pd.DataFrame, model: OperatingModel, realized: pd.DataFrame, origin: int
) -> pd.DataFrame:
    """Ranges for companies reporting in the origin year, from ``known`` rows only."""
    now = known[known["year"] == origin].set_index("cik")
    history = known[known["year"] <= origin].groupby("cik")
    enough = history.size()
    now = now.loc[now.index.intersection(enough[enough >= 3].index)]
    size = np.array([model.volatility(r) for r in now["revenue"].to_numpy(float)])
    rows = []
    for measure in TESTED:
        k = MEASURES.index(measure)
        phi, step = float(model.persistence[k]), size[:, k]
        mean = history[measure].mean().reindex(now.index).to_numpy(float)
        # Growth reverts to the sector's own rate, as the operating plans do.
        anchor = np.full(len(now), model.mean_growth) if measure == "growth" else mean
        last = now[measure].to_numpy(float)
        pooled = float((known[measure] - history[measure].transform("mean")).std())
        for h in HORIZONS:
            later = realized[realized["year"] == origin + h].set_index("cik")[measure]
            actual = later.reindex(now.index).to_numpy(float)
            grown = np.sqrt(sum(phi ** (2 * j) for j in range(h)))
            made = {
                "model": (anchor + phi**h * (last - anchor), step * grown),
                "no persistence": (anchor, step),
                "last value": (last, step * np.sqrt(h)),
                "company average": (mean, np.full(len(now), pooled)),
            }
            for method in METHODS:
                center, spread = made[method]
                rows.append(
                    pd.DataFrame(
                        {
                            "method": method,
                            "measure": measure,
                            "horizon": h,
                            "origin": origin,
                            "cik": now.index,
                            "actual": actual,
                            "center": center,
                            "spread": spread,
                        }
                    )
                )
    return pd.concat(rows, ignore_index=True)


def score(made: pd.DataFrame) -> pd.DataFrame:
    """Accuracy, range coverage and range width by method, measure and horizon."""
    d = made.dropna(subset=["actual", "center", "spread"]).copy()
    actual, center, spread = (d[c].to_numpy(float) for c in ("actual", "center", "spread"))
    d["error"] = np.abs(actual - center)
    d["square"] = (actual - center) ** 2
    d["crps"] = crps(actual, center, spread)
    for level in LEVELS:
        half = float(norm.ppf(0.5 + level / 2)) * spread
        d[f"inside {level:.0%}"] = (np.abs(actual - center) <= half).astype(float)
    d["width 80%"] = 2 * float(norm.ppf(0.9)) * spread
    keys = ["method", "measure", "horizon"]
    columns = ["error", "square", "crps", *(f"inside {x:.0%}" for x in LEVELS), "width 80%"]
    table = d.groupby(keys)[columns].mean()
    table["rmse"] = np.sqrt(table.pop("square"))
    table["count"] = d.groupby(keys).size()
    return table
