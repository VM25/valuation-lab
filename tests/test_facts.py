from __future__ import annotations

import pandas as pd
import pytest

from valuedelta.data.facts import annual

KEY = "0000000001"


def flow(
    concept: str, rank: int, value: float, filed: str, end: str = "2018-12-31"
) -> dict[str, object]:
    closing = pd.Timestamp(end)
    return {
        "cik": KEY,
        "concept": concept,
        "rank": rank,
        "val": value,
        "start": closing - pd.Timedelta(days=364),
        "end": closing,
        "filed": pd.Timestamp(filed),
        "days": 365,
    }


def table(*rows: dict[str, object]) -> pd.DataFrame:
    return annual(pd.DataFrame([flow("revenue", 0, 500.0, "2019-02-25"), *rows]))


def test_a_partial_impairment_does_not_hide_the_total() -> None:
    found = table(
        flow("impairment", 1, 122.8, "2019-02-25"),
        flow("impairment", 2, 375.2, "2019-02-25"),
    )
    assert float(found["impairment"].iloc[0]) == pytest.approx(375.2)


def test_other_measures_keep_the_preferred_tag() -> None:
    found = table(
        flow("interest", 0, 20.0, "2019-02-25"),
        flow("interest", 1, 25.0, "2019-02-25"),
    )
    assert float(found["interest"].iloc[0]) == pytest.approx(20.0)


def test_a_later_sign_slip_is_ignored() -> None:
    found = table(
        flow("operating_income", 0, 156.4, "2022-02-25"),
        flow("operating_income", 0, 156.4, "2023-02-24"),
        flow("operating_income", 0, -156.4, "2024-02-26"),
    )
    assert float(found["operating_income"].iloc[0]) == pytest.approx(156.4)


def test_a_corrected_sign_and_a_restated_value_are_kept() -> None:
    corrected = table(
        flow("operating_income", 0, 40.0, "2019-02-25"),
        flow("operating_income", 0, -40.0, "2020-02-25"),
        flow("operating_income", 0, -40.0, "2021-02-25"),
    )
    assert float(corrected["operating_income"].iloc[0]) == pytest.approx(-40.0)
    restated = table(
        flow("operating_income", 0, 40.0, "2019-02-25"),
        flow("operating_income", 0, 35.0, "2020-02-25"),
    )
    assert float(restated["operating_income"].iloc[0]) == pytest.approx(35.0)
