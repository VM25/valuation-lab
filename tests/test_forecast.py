from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from scipy.stats import norm

from valuedelta.simulation.calibrate import estimate
from valuedelta.validation.forecast import METHODS, crps, forecasts, score


def simulated(companies: int = 150, years: int = 14, phi: float = 0.6, seed: int = 1):  # type: ignore[no-untyped-def]
    """Companies whose margins and growth follow the process the model assumes."""
    rng = np.random.default_rng(seed)
    rows = []
    for c in range(companies):
        revenue = float(np.exp(rng.normal(6.5, 1.0)))
        center, gap = rng.normal(0.15, 0.04), 0.0
        for y in range(2005, 2005 + years):
            gap = phi * gap + rng.normal(0, 0.02)
            growth = 0.04 + rng.normal(0, 0.08)
            revenue *= 1 + growth
            rows.append(
                (c, y, revenue, growth, center + gap, rng.normal(0.03, 0.01), rng.normal(0, 0.02))
            )
    names = ["cik", "year", "revenue", "growth", "margin", "capex", "nwc"]
    return pd.DataFrame(rows, columns=names).assign(intensity=0.15)


def test_normal_score_matches_direct_integration() -> None:
    x = np.linspace(-12, 12, 200_001)
    direct = np.trapezoid((norm.cdf(x, 0.3, 1.5) - (x >= 1.1)) ** 2, x)
    found = crps(np.array([1.1]), np.array([0.3]), np.array([1.5]))
    assert found[0] == pytest.approx(direct, abs=1e-4)


def test_certain_forecast_scores_its_absolute_error() -> None:
    assert crps(np.array([2.0]), np.array([0.5]), np.array([0.0]))[0] == pytest.approx(1.5)


def test_forecasts_ignore_everything_after_the_origin() -> None:
    panel = simulated(40)
    known = panel[panel["year"] <= 2014]
    changed = panel.copy()
    changed.loc[changed["year"] > 2014, "margin"] = 9.0
    a = forecasts(known, estimate(known), panel, 2014)
    b = forecasts(known, estimate(known), changed, 2014)
    assert np.array_equal(a["center"], b["center"])
    assert np.array_equal(a["spread"], b["spread"])
    assert not np.array_equal(a["actual"], b["actual"])


def test_model_ranges_hold_their_stated_share_on_its_own_process() -> None:
    # A long history, so that each company's own average is known and only shocks remain.
    panel = simulated(300, years=44)
    known = panel[panel["year"] <= 2044]
    table = score(forecasts(known, estimate(known), panel, 2044))
    for measure in ("margin", "growth"):
        for horizon in (1, 3):
            row = table.xs(("model", measure, horizon))
            assert row["inside 80%"] == pytest.approx(0.80, abs=0.07)


def test_persistence_helps_when_margins_persist() -> None:
    panel = simulated(400, phi=0.8)
    known = panel[panel["year"] <= 2014]
    table = score(forecasts(known, estimate(known), panel, 2014))
    model = table.xs(("model", "margin", 1))
    assert model["crps"] < table.xs(("company average", "margin", 1))["crps"]
    assert set(METHODS) == set(table.index.get_level_values("method"))
