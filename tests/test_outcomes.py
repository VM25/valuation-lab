from __future__ import annotations

from datetime import date

import numpy as np
import pandas as pd
import pytest

from tests.conftest import make_deal
from tests.test_draw import sample
from valuedelta.research.outcomes import against, expected, reported
from valuedelta.transactions.deal import Evaluator


def history(**changes: object) -> pd.DataFrame:
    """Annual values by fiscal year end, USD, as the facts module returns them."""
    values: dict[str, object] = {
        "revenue": [900e6, 1000e6, 1500e6, 1600e6],
        "operating_income": [90e6, 100e6, 150e6, 200e6],
        "depreciation_amortization": [30e6, 40e6, 60e6, 60e6],
        "impairment": [np.nan, np.nan, 20e6, np.nan],
        "interest": [5e6, 5e6, 23e6, 26e6],
        "long_debt": [100e6, 100e6, 600e6, 500e6],
        "current_debt": [np.nan, np.nan, 20e6, 20e6],
        "cash": [50e6, 50e6, 160e6, 260e6],
        "short_investments": [np.nan] * 4,
        "total_debt": [np.nan] * 4,
    }
    ends = pd.to_datetime(["2020-12-31", "2021-12-31", "2022-12-31", "2023-12-31"])
    return pd.DataFrame(values | changes, index=ends)


def figure(table: pd.DataFrame, year: int, name: str) -> float:
    return float(table[name].to_dict()[year])


def test_reported_years_follow_the_reference_date_and_mark_the_closing_year() -> None:
    table = reported(history(), date(2021, 12, 31), closed=date(2022, 6, 30))
    assert list(table.index) == [1, 2]
    assert figure(table, 1, "revenue") == pytest.approx(1500.0)
    assert figure(table, 1, "margin") == pytest.approx((150 + 60 + 20) / 1500)
    assert figure(table, 1, "leverage") == pytest.approx((620 - 160) / 230)
    assert figure(table, 1, "coverage") == pytest.approx(10.0)
    assert list(table["whole_year"]) == [False, True]


def test_odd_quarter_reference_uses_the_nearest_fiscal_year() -> None:
    table = reported(history(), date(2021, 9, 30), closed=date(2021, 12, 1))
    assert table["end"].to_dict()[1] == date(2022, 12, 31)
    assert table["whole_year"].to_dict()[1]


def test_years_follow_each_other_and_a_near_tie_takes_the_later() -> None:
    ends = pd.to_datetime(["2016-10-01", "2017-09-30", "2018-09-29", "2019-09-28"])
    table = reported(history().set_index(ends), date(2016, 3, 31), closed=date(2016, 11, 7))
    assert list(table["end"]) == [date(2017, 9, 30), date(2018, 9, 29), date(2019, 9, 28)]


def test_short_investments_count_as_cash_as_in_the_model() -> None:
    table = reported(
        history(short_investments=[0.0, 0.0, 60e6, 0.0]), date(2021, 12, 31), date(2022, 1, 1)
    )
    assert figure(table, 1, "leverage") == pytest.approx((620 - 160 - 60) / 230)


def test_debt_filed_under_the_total_tag_is_used_when_the_usual_one_is_absent() -> None:
    table = reported(
        history(long_debt=[np.nan] * 4, total_debt=[100e6, 100e6, 600e6, 500e6]),
        date(2021, 12, 31),
        date(2022, 1, 1),
    )
    assert figure(table, 1, "leverage") == pytest.approx((620 - 160) / 230)


def test_profit_is_missing_when_depreciation_is_not_filed() -> None:
    parts = {"depreciation_amortization": [np.nan] * 4, "amortization": [20e6] * 4}
    without = reported(history(**parts), date(2021, 12, 31), date(2022, 1, 1))
    assert np.isnan(figure(without, 1, "margin"))
    both = reported(history(**parts, depreciation=[40e6] * 4), date(2021, 12, 31), date(2022, 1, 1))
    assert figure(both, 1, "margin") == pytest.approx((150 + 60 + 20) / 1500)


def test_missing_figures_stay_missing() -> None:
    table = reported(history(interest=[np.nan] * 4), date(2021, 12, 31), closed=date(2022, 1, 1))
    assert np.isnan(figure(table, 1, "coverage"))
    assert figure(table, 1, "revenue") > 0


def test_expected_ranges_are_ordered_and_match_the_paths() -> None:
    deal = make_deal()
    evaluator = Evaluator(deal, sample(3000))
    table = expected(evaluator, deal.terms.price, deal.terms.weights)
    for measure in ("revenue", "margin", "leverage", "coverage"):
        rows = table.xs(measure, level="measure")
        assert (rows["q10"] <= rows["q50"]).all() and (rows["q50"] <= rows["q90"]).all()
    direct = float(np.median(evaluator.revenue[:, 1]))
    assert table.xs(("revenue", 2))["q50"] == pytest.approx(direct)


def test_comparison_places_each_result_against_its_range() -> None:
    made = pd.DataFrame(
        {"q05": [80.0], "q10": [90.0], "q50": [100.0], "q90": [110.0], "q95": [120.0]},
        index=pd.MultiIndex.from_tuples([("revenue", 1)], names=["measure", "year"]),
    )
    seen = pd.DataFrame({"revenue": [115.0], "whole_year": [True]}, index=[1])
    row = against(made, seen).iloc[0]
    assert row["error"] == pytest.approx(0.15)
    assert not row["inside 80%"]
    assert row["inside 90%"]
