from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from tests.test_calibration import fact
from valuedelta.data.case import (
    Case,
    CaseRecord,
    CompanyRecord,
    Consideration,
    Forecast,
    build,
    calendarize,
    extend,
    filed_debt,
    stepped_maturities,
)
from valuedelta.data.facts import FactStore, latest_balances, run_rate, trailing
from valuedelta.data.market import Market
from valuedelta.transactions.accounting import PurchaseAllocation
from valuedelta.transactions.deal import Evaluator, Scenarios
from valuedelta.transactions.synergy import SynergyPlan
from valuedelta.types import HORIZON, InvalidInputError

MONTHS = [f"{y}-{m:02d}-01" for y in range(1990, 2023) for m in range(1, 13)]
MONTHS += ["2023-01-01", "2023-02-01", "2023-03-01"]

MARKET: dict[str, Any] = {
    "treasury": {"2023-04-10": 0.0341, "2023-04-11": 0.0343, "2023-04-12": 0.0341},
    "baa_spread": {"2023-02-01": 0.0190, "2023-03-01": 0.0205, "2023-04-01": 0.0222},
    "equity_premium": dict.fromkeys(MONTHS, 0.05) | {"2023-04-01": 0.0620, "2023-05-01": 0.90},
    "long_rate": dict.fromkeys(MONTHS, 0.02) | {"2023-04-01": 0.0320, "2023-05-01": 0.90},
    "asset_beta": {
        "2017": {"Machinery": 9.0},
        "2022": {"Machinery": 1.05},
        "2023": {"Machinery": 1.10},
        "2024": {"Machinery": 9.0},
    },
    "spread_shape": {
        "large": {"floor": [-1e5, 2.5, 8.5], "multiple": [5.0, 1.0, 0.5]},
        "small": {"floor": [-1e5, 4.0, 12.5], "multiple": [5.0, 1.0, 0.5]},
    },
}


def test_market_inputs_use_only_what_was_published_by_the_cutoff() -> None:
    m = Market.model_validate(MARKET).as_of(date(2023, 4, 11), "Machinery", large=True)
    assert m.risk_free == 0.0343
    # Sixty start-of-month values to the cutoff, never a later one.
    assert m.equity_premium == pytest.approx(0.0502)
    assert m.long_rate == pytest.approx(0.0202)
    # March is the last complete month of spreads.
    assert m.baa_spread == 0.0205
    # Averaged over tables from the five years to the cutoff.
    assert m.asset_beta == pytest.approx(1.075)
    assert m.required_return == pytest.approx(0.0202 + 1.075 * 0.0502)


def test_short_premium_history_is_rejected() -> None:
    short = {"2023-03-01": 0.05, "2023-04-01": 0.05}
    market = Market.model_validate(MARKET | {"equity_premium": short})
    with pytest.raises(InvalidInputError, match="history"):
        market.as_of(date(2023, 4, 11), "Machinery", large=True)


def test_spread_table_is_scaled_to_the_dated_market_spread() -> None:
    m = Market.model_validate(MARKET).as_of(date(2023, 4, 11), "Machinery", large=True)
    assert float(m.table(3.0)) == pytest.approx(0.0205)
    assert float(m.table(10.0)) == pytest.approx(0.01025)


def test_missing_market_date_is_rejected() -> None:
    with pytest.raises(InvalidInputError):
        Market.model_validate(MARKET).as_of(date(2020, 1, 1), "Machinery", large=True)


def test_fiscal_years_are_blended_into_years_after_the_reference_date() -> None:
    years = {date(2022, 9, 30): 100.0, date(2023, 9, 30): 120.0, date(2024, 9, 30): 140.0}
    first = calendarize(years, date(2022, 12, 31))
    share = (date(2022, 12, 31) - date(2022, 9, 30)).days / 365
    assert first[0] == pytest.approx(100 * (1 - share) + 120 * share)
    assert first[1] == pytest.approx(120 * (1 - share) + 140 * share, rel=1e-3)
    assert len(first) == 2


def test_matching_fiscal_years_pass_through_unchanged() -> None:
    years = {date(2020, 12, 31): 10.0, date(2021, 12, 31): 11.0, date(2022, 12, 31): 12.0}
    assert calendarize(years, date(2020, 12, 31)) == pytest.approx([10.0, 11.0, 12.0])


def test_year_end_a_few_days_off_counts_as_matching() -> None:
    years = {date(2021, 1, 3): 10.0, date(2022, 1, 2): 11.0}
    assert calendarize(years, date(2020, 12, 31)) == pytest.approx([10.0, 11.0])


def test_growth_after_the_last_forecast_year_runs_toward_the_long_run_rate() -> None:
    growth = extend((0.08, 0.06, 0.05), 0.02)
    assert len(growth) == HORIZON
    assert growth[:3] == (0.08, 0.06, 0.05)
    steps = np.diff((0.05, *growth[3:]))
    assert steps == pytest.approx((0.02 - 0.05) / 7)


def test_mixed_consideration_is_valued_at_the_reference_quote() -> None:
    c = Consideration(
        cash_per_share=28.0,
        exchange_ratio=0.0718,
        target_shares=100.0,
        awards=50.0,
        quote=390.0,
        quote_date=date(2020, 12, 31),
        cash_on_hand=300.0,
    )
    assert c.price == pytest.approx(100 * (28 + 0.0718 * 390) + 50)
    assert sum(c.weights) == pytest.approx(1.0)
    assert c.weights[2] * c.price == pytest.approx(100 * 0.0718 * 390)
    assert c.weights[0] * c.price == pytest.approx(300.0)


def test_awards_follow_the_stock_when_no_cash_is_paid() -> None:
    c = Consideration(
        exchange_ratio=0.5,
        target_shares=100.0,
        awards=20.0,
        quote=40.0,
        quote_date=date(2020, 12, 31),
    )
    assert c.weights == pytest.approx((0.0, 0.0, 1.0))


def test_cash_on_hand_beyond_the_cash_owed_is_rejected() -> None:
    c = Consideration(
        cash_per_share=1.0,
        target_shares=10.0,
        quote=1.0,
        quote_date=date(2020, 12, 31),
        cash_on_hand=11.0,
    )
    with pytest.raises(InvalidInputError):
        _ = c.weights


def test_forecast_lengths_must_agree() -> None:
    with pytest.raises(ValueError, match="same number"):
        Forecast(ends=(date(2021, 12, 31),), revenue=(1.0, 2.0), ebitda=(0.1,), source="x")


def test_maturities_cover_total_debt_without_inventing_any() -> None:
    assert stepped_maturities((10, 20, 0, 0, 30), debt=100.0) == (10, 20, 0, 0, 30)
    # Disclosed repayments are scaled back when debt has since been repaid.
    assert sum(stepped_maturities((50, 50, 0, 0, 100), debt=100.0)) == pytest.approx(100.0)


def test_trailing_year_adds_the_current_part_and_drops_the_prior_part(tmp_path: Path) -> None:
    def quarter(value: float, start: str, end: str, filed: str) -> dict[str, object]:
        return fact("Revenues", value, start, end, filed) | {"form": "10-Q"}

    rows = [
        fact("Revenues", 400.0, "2021-01-01", "2021-12-31", "2022-02-20"),
        quarter(270.0, "2021-01-01", "2021-09-30", "2021-11-01"),
        quarter(330.0, "2022-01-01", "2022-09-30", "2022-11-01"),
        quarter(115.0, "2022-07-01", "2022-09-30", "2022-11-01"),
    ]
    path = tmp_path / "facts.parquet"
    pd.DataFrame(rows).to_parquet(path)
    frame = FactStore(path, date(2022, 12, 14)).load([1], ["revenue"])
    assert trailing(frame, 1, "revenue", date(2022, 9, 30)) == pytest.approx(460.0)
    assert trailing(frame, 1, "revenue", date(2021, 12, 31)) == pytest.approx(400.0)
    assert trailing(frame, 1, "capex", date(2022, 9, 30)) is None


def company_facts(cik: int, scale: float) -> list[dict[str, object]]:
    """Two fiscal years, then a later quarter whose balances postdate the reference date."""
    flows = {
        "Revenues": 1000.0,
        "OperatingIncomeLoss": 120.0,
        "DepreciationDepletionAndAmortization": 50.0,
        "Depreciation": 30.0,
        "PaymentsToAcquirePropertyPlantAndEquipment": 35.0,
        "ShareBasedCompensation": 10.0,
        "IncomeTaxExpenseBenefit": 25.0,
        "InterestExpense": 15.0,
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxes"
        "ExtraordinaryItemsNoncontrollingInterest": 100.0,
        "PaymentsOfDividends": 20.0,
    }
    stocks = {
        "AccountsReceivableNetCurrent": 150.0,
        "InventoryNet": 100.0,
        "AccountsPayableCurrent": 80.0,
        "CashAndCashEquivalentsAtCarryingValue": 90.0,
        "LongTermDebtNoncurrent": 300.0,
    }
    rows = []
    for year in (2020, 2021):
        for tag, value in flows.items():
            dates = (f"{year}-01-01", f"{year}-12-31", f"{year + 1}-02-20")
            rows.append(fact(tag, value * scale * 1e6, *dates))
        for tag, value in stocks.items():
            rows.append(fact(tag, value * scale * 1e6, None, f"{year}-12-31", f"{year + 1}-02-20"))
    for tag, value in stocks.items():
        rows.append(fact(tag, 5 * value * scale * 1e6, None, "2022-03-31", "2022-05-01"))
    shares = fact(
        "EntityCommonStockSharesOutstanding", 50e6 * scale, None, "2022-02-10", "2022-02-20"
    )
    rows.append(shares | {"unit": "shares"})
    return [r | {"cik": f"{cik:010d}"} for r in rows]


def small_market() -> Market:
    return Market.model_validate(
        MARKET
        | {"treasury": {"2022-06-01": 0.03}}
        | {"baa_spread": {f"{y}-05-01": 0.02 + 0.001 * (y % 3) for y in range(1990, 2023)}}
    )


def small_case(tmp_path: Path) -> Case:
    path = tmp_path / "facts.parquet"
    pd.DataFrame(company_facts(1, 5.0) + company_facts(2, 1.0)).to_parquet(path)
    market = small_market()
    record = CaseRecord(
        case_id="small",
        title="A buys T",
        structure="cash",
        announced=date(2022, 2, 1),
        cutoff=date(2022, 6, 1),
        reference_date=date(2021, 12, 31),
        acquirer=CompanyRecord(name="A", cik=1, industry="Machinery", revolver=100.0),
        target=CompanyRecord(
            name="T",
            cik=2,
            industry="Machinery",
            revolver=0.0,
            forecast=Forecast(
                ends=(date(2022, 12, 31), date(2023, 12, 31)),
                revenue=(1100.0, 1188.0),
                ebitda=(209.0, 231.66),
                stock_compensation_deducted=False,
                source="test",
            ),
        ),
        consideration=Consideration(
            cash_per_share=20.0, target_shares=50.0, quote=30.0, quote_date=date(2022, 1, 31)
        ),
        fees=20.0,
        redemption=300.0,
        synergy=SynergyPlan(savings=(5, 10, 20, 20, 20), costs=(10, 5, 5, 0, 0)),
        allocation=PurchaseAllocation(intangibles=200.0, life=12.0),
        sources={"terms": "test"},
    )
    return build(record, path, market, sector_growth=0.04)


def test_balances_are_taken_at_the_reference_date(tmp_path: Path) -> None:
    case = small_case(tmp_path)
    assert case.target.company.cash == pytest.approx(90.0)
    assert case.target.company.debt == pytest.approx(300.0)
    assert case.target.company.shares == pytest.approx(50.0)


def test_own_quarter_end_may_follow_the_reference_date(tmp_path: Path) -> None:
    case = small_case(tmp_path)
    later = case.record.target.model_copy(update={"balance_date": date(2022, 1, 31)})
    record = CaseRecord.model_validate(case.record.model_dump() | {"target": later.model_dump()})
    rows = company_facts(1, 5.0) + company_facts(2, 1.0)
    rows += [
        fact("CashAndCashEquivalentsAtCarryingValue", 70e6, None, "2022-01-31", "2022-03-05")
        | {"cik": f"{cik:010d}"}
        for cik in (1, 2)
    ]
    path = tmp_path / "later.parquet"
    pd.DataFrame(rows).to_parquet(path)
    built = build(record, path, small_market(), sector_growth=0.04)
    assert built.deal.target.cash == pytest.approx(70.0)
    assert built.deal.acquirer.cash == pytest.approx(450.0)
    assert built.deal.target.plan.revenue_base == case.deal.target.plan.revenue_base


@pytest.mark.parametrize("day", [date(2021, 11, 30), date(2022, 3, 31)])
def test_own_quarter_end_stays_near_the_reference_date(tmp_path: Path, day: date) -> None:
    record = small_case(tmp_path).record
    moved = record.target.model_copy(update={"balance_date": day})
    with pytest.raises(ValueError, match="quarter-end"):
        CaseRecord.model_validate(record.model_dump() | {"target": moved.model_dump()})


def test_disclosed_forecast_becomes_the_target_plan(tmp_path: Path) -> None:
    plan = small_case(tmp_path).target.company.plan
    assert plan.revenue_base == pytest.approx(1000.0)
    assert plan.growth[:2] == pytest.approx((0.10, 0.08))
    # Forecast profit of 19.0% and 19.5% excludes stock compensation of 1% of revenue.
    assert plan.margin[:3] == pytest.approx((0.18, 0.185, 0.185))
    assert plan.depreciation[0] == pytest.approx(0.03)
    assert plan.tax_rate == pytest.approx(0.25)


def test_company_without_a_forecast_uses_filed_margins_and_sector_growth(tmp_path: Path) -> None:
    plan = small_case(tmp_path).acquirer.company.plan
    assert plan.revenue_base == pytest.approx(5000.0)
    assert plan.growth[0] == pytest.approx(0.04)
    assert plan.margin == pytest.approx((0.17,) * 5)


def test_filed_margin_replaces_an_untagged_history(tmp_path: Path) -> None:
    case = small_case(tmp_path)
    acquirer = case.record.acquirer.model_copy(update={"values": {"margin": 0.153}})
    record = case.record.model_copy(update={"acquirer": acquirer})
    built = build(record, tmp_path / "facts.parquet", small_market(), sector_growth=0.04)
    assert built.deal.acquirer.plan.margin == pytest.approx((0.153,) * HORIZON)


def test_case_terms_carry_price_mix_and_proven_access(tmp_path: Path) -> None:
    terms = small_case(tmp_path).deal.terms
    assert terms.price == pytest.approx(1000.0)
    assert terms.weights == pytest.approx((0.0, 1.0, 0.0))
    assert terms.retired_claim == pytest.approx(300.0)
    assert terms.issuance_cap == 0.5
    assert terms.closing_leverage_cap == 4.5


def test_current_debt_older_than_long_term_debt_is_ignored(tmp_path: Path) -> None:
    rows = company_facts(1, 1.0)
    rows.append(fact("DebtCurrent", 480e6, None, "2021-09-30", "2021-11-01"))
    path = tmp_path / "facts.parquet"
    pd.DataFrame(rows).to_parquet(path)
    frame = FactStore(path, date(2022, 6, 1)).load([1])
    balances = latest_balances(frame[frame["end"] <= "2022-01-10"], 1)
    assert balances.loc["current_debt", "end_date"] == "2021-09-30"
    assert filed_debt(balances) == pytest.approx(300.0)


def test_forecast_years_already_ended_are_rejected(tmp_path: Path) -> None:
    record = small_case(tmp_path).record
    forecast = Forecast(
        ends=(date(2021, 12, 31), date(2022, 12, 31)),
        revenue=(900.0, 1100.0),
        ebitda=(150.0, 209.0),
        source="test",
    )
    fields = record.model_dump()
    fields["target"]["forecast"] = forecast.model_dump()
    with pytest.raises(ValueError, match="already ended"):
        CaseRecord.model_validate(fields)


def test_interest_rate_uses_the_twelve_months_to_the_reference_date(tmp_path: Path) -> None:
    rows = company_facts(1, 5.0) + company_facts(2, 1.0)
    rows += [
        fact("InterestExpense", 9e6, "2021-01-01", "2021-03-31", "2022-05-01")
        | {"cik": f"{2:010d}"},
        fact("InterestExpense", 4e6, "2020-01-01", "2020-03-31", "2021-05-01")
        | {"cik": f"{2:010d}"},
    ]
    path = tmp_path / "more.parquet"
    pd.DataFrame(rows).to_parquet(path)
    record = small_case(tmp_path).record
    fields: dict[str, Any] = record.model_dump() | {"reference_date": date(2021, 3, 31)}
    fields["target"]["forecast"] = None
    fields["target"]["values"] = {"debt": 300.0, "cash": 90.0, "receivables": 1.0, "payables": 1.0}
    fields["acquirer"]["values"] = fields["target"]["values"]
    market = small_market()
    case = build(CaseRecord.model_validate(fields), path, market, sector_growth=0.04)
    # 15 for 2020 plus 9 less 4, over debt of 300.
    assert case.target.company.debt_rate == pytest.approx(20 / 300)


def test_dividends_run_at_the_pace_paid_since_the_last_year_end(tmp_path: Path) -> None:
    rows = [
        fact("PaymentsOfDividends", 335e6, "2021-01-01", "2021-12-31", "2022-03-01"),
        fact("PaymentsOfDividends", 22e6, "2022-01-01", "2022-03-31", "2022-05-01"),
        fact("PaymentsOfDividends", 68e6, "2022-01-01", "2022-09-30", "2022-11-01"),
    ]
    path = tmp_path / "dividends.parquet"
    pd.DataFrame(rows).to_parquet(path)
    frame = FactStore(path, date(2022, 12, 1)).load([1])
    paid = run_rate(frame, 1, "dividends", date(2022, 9, 30))
    assert paid == pytest.approx(68e6 * 365 / 273)
    assert run_rate(frame, 1, "dividends", date(2021, 12, 31)) == pytest.approx(335e6)
    assert run_rate(frame, 1, "interest", date(2022, 9, 30)) is None


def test_acquirer_with_recent_losses_is_planned_from_its_quote(tmp_path: Path) -> None:
    record = small_case(tmp_path).record
    rows = company_facts(1, 5.0) + company_facts(2, 1.0)
    for row in rows:
        loss = row["cik"] == f"{1:010d}" and row["tag"] == "OperatingIncomeLoss"
        if loss and row["end_date"] == "2020-12-31":
            row["val"] = -100e6
    path = tmp_path / "loss.parquet"
    pd.DataFrame(rows).to_parquet(path)
    case = build(record, path, small_market(), sector_growth=0.04)
    assert case.acquirer.unproven and not case.target.unproven
    value = Evaluator(case.deal, Scenarios.planned()).a.residual[0]
    assert value / case.deal.acquirer.shares == pytest.approx(record.consideration.quote)
