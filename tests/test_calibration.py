from __future__ import annotations

from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from valuedelta.data.facts import FactStore, annual
from valuedelta.simulation.calibrate import OperatingModel, estimate, nearest_psd
from valuedelta.simulation.panel import MEASURES, ratios
from valuedelta.types import InvalidInputError

PHI, LEVEL = 0.5, 0.04


def synthetic(companies: int = 400, years: int = 9, seed: int = 3) -> pd.DataFrame:
    """Companies with a fixed mean, AR(1) deviations and a shared yearly shock."""
    rng = np.random.default_rng(seed)
    rows = []
    common = rng.normal(size=(years + 20, len(MEASURES))) * np.sqrt(0.15)
    for c in range(companies):
        own = rng.normal(size=(years + 20, len(MEASURES))) * np.sqrt(0.85)
        z = np.zeros(len(MEASURES))
        mean = rng.normal(0.1, 0.05, len(MEASURES))
        revenue = float(np.exp(rng.normal(6.5, 1.0)))
        for y in range(years + 20):
            z = PHI * z + LEVEL * (common[y] + own[y])
            if y >= 20:
                rows.append((c, 2000 + y, revenue, *(mean + z), 0.15))
    return pd.DataFrame(rows, columns=["cik", "year", "revenue", *MEASURES, "intensity"])


@pytest.fixture(scope="module")
def fitted() -> OperatingModel:
    return estimate(synthetic())


def test_persistence_and_volatility_are_recovered(fitted: OperatingModel) -> None:
    assert fitted.persistence == pytest.approx(PHI, abs=0.12)
    assert fitted.volatility(float(np.exp(6.5))) == pytest.approx(LEVEL, rel=0.2)


def test_correlation_splits_into_valid_common_and_own_parts(fitted: OperatingModel) -> None:
    assert np.diag(fitted.correlation) == pytest.approx(1.0)
    for part in (fitted.common(), fitted.own()):
        assert np.linalg.eigvalsh(part).min() >= -1e-9
    assert fitted.common() + fitted.own() == pytest.approx(fitted.correlation, abs=0.02)
    assert ((fitted.shared > 0) & (fitted.shared < 0.5)).all()


def test_volatility_is_held_at_the_edge_of_the_observed_sizes(fitted: OperatingModel) -> None:
    assert np.array_equal(fitted.volatility(1e9), fitted.volatility(fitted.size_range[1]))


def test_short_history_is_rejected() -> None:
    with pytest.raises(InvalidInputError):
        estimate(synthetic(companies=30, years=3))


def test_repaired_matrix_is_valid_and_keeps_its_diagonal() -> None:
    fixed = nearest_psd(np.array([[1.0, 0.9, -0.9], [0.9, 1.0, 0.9], [-0.9, 0.9, 1.0]]))
    assert np.linalg.eigvalsh(fixed).min() > 0
    assert np.diag(fixed) == pytest.approx(1.0)


def fact(tag: str, value: float, start: str | None, end: str, filed: str) -> dict[str, object]:
    return {
        "cik": "0000000001",
        "tag": tag,
        "unit": "USD",
        "val": value,
        "start_date": start,
        "end_date": end,
        "accn": f"x-{filed}",
        "form": "10-K",
        "filed_date": filed,
    }


def test_later_restatements_stay_invisible_before_their_filing_date(tmp_path: Path) -> None:
    path = tmp_path / "facts.parquet"
    rows = [
        fact("Revenues", 100.0, "2014-01-01", "2014-12-31", "2015-02-20"),
        fact("Revenues", 90.0, "2014-01-01", "2014-12-31", "2016-02-20"),
        fact("Revenues", 120.0, "2015-01-01", "2015-12-31", "2016-02-20"),
    ]
    pd.DataFrame(rows).to_parquet(path)
    early = annual(FactStore(path, date(2015, 6, 30)).load([1], ["revenue"]))
    late = annual(FactStore(path, date(2016, 6, 30)).load([1], ["revenue"]))
    assert early["revenue"].tolist() == [100.0]
    assert late["revenue"].tolist() == [90.0, 120.0]


def test_working_capital_measure_excludes_growth_at_the_planned_ratio() -> None:
    index = pd.MultiIndex.from_tuples(
        [(1, pd.Timestamp("2014-12-31")), (1, pd.Timestamp("2015-12-31"))], names=["cik", "end"]
    )
    wide = pd.DataFrame(
        {
            "revenue": [1000e6, 1100e6],
            "operating_income": [100e6, 110e6],
            "depreciation_amortization": [30e6, 33e6],
            "capex": [30e6, 33e6],
            "receivables": [200e6, 220e6],
            "payables": [50e6, 55e6],
        },
        index=index,
    )
    row = ratios(wide).iloc[0]
    assert row["growth"] == pytest.approx(0.10)
    assert row["margin"] == pytest.approx(0.13)
    assert row["nwc"] == pytest.approx(0.0)
