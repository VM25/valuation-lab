from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest

from tests.test_case import small_case
from valuedelta.research.earnings import case_earnings, opening_sheet
from valuedelta.types import InvalidInputError


def with_book(case, **changes: float):  # type: ignore[no-untyped-def]
    """Fixture case with the book balances that only the accounting view needs."""
    book = {
        "fixed_assets": 200.0,
        "goodwill": 150.0,
        "intangibles": 80.0,
        "deferred_tax": 30.0,
        "equity": 400.0,
        "trailing_amortization": 20.0,
    }
    found = {}
    for side, scale in (("acquirer", 5.0), ("target", 1.0)):
        inputs = getattr(case, side)
        own = {k: v * scale for k, v in book.items()} | changes
        found[side] = replace(inputs, filed=inputs.filed | own)
    return replace(case, **found)


def test_opening_sheet_balances_on_the_same_cash_and_debt_as_the_valuation(tmp_path: Path) -> None:
    case = with_book(small_case(tmp_path))
    sheet = opening_sheet(case.target)
    assert sheet.gap == pytest.approx(0.0)
    assert sheet.cash == case.deal.target.cash
    assert sheet.debt == case.deal.target.debt
    assert sheet.equity == 400.0


def test_missing_equity_is_an_error_and_missing_goodwill_is_zero(tmp_path: Path) -> None:
    case = with_book(small_case(tmp_path))
    filed = {k: v for k, v in case.target.filed.items() if k not in ("equity", "goodwill")}
    with pytest.raises(InvalidInputError, match="equity"):
        opening_sheet(replace(case.target, filed=filed))
    assert opening_sheet(replace(case.target, filed=filed | {"equity": 400.0})).goodwill == 0.0


def test_larger_purchased_intangibles_lower_reported_but_not_adjusted_earnings(
    tmp_path: Path,
) -> None:
    case = with_book(small_case(tmp_path))
    allocation = case.record.allocation.model_copy(update={"intangibles": 400.0})
    more = replace(case, record=case.record.model_copy(update={"allocation": allocation}))
    few, many = case_earnings(case), case_earnings(more)
    assert many.combined[0] < few.combined[0]
    assert many.combined_adjusted[0] == pytest.approx(few.combined_adjusted[0])
    assert few.closing.sheet.gap == pytest.approx(0.0, abs=1e-6)
