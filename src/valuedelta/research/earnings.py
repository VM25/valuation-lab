"""Earnings per share for a case. Kept beside the economic result, never inside it."""

from __future__ import annotations

from valuedelta.data.case import Case, CompanyInputs
from valuedelta.financials.statements import BalanceSheet
from valuedelta.transactions.accounting import EarningsView, earnings
from valuedelta.types import InvalidInputError

DEFAULT_LIFE = 10.0


def opening_sheet(inputs: CompanyInputs) -> BalanceSheet:
    """Filed book balances on the valuation's own cash, debt and working capital.

    Everything not listed is netted into ``other``.
    """
    c, filed = inputs.company, inputs.filed
    if "equity" not in filed:
        raise InvalidInputError(f"{c.name}: no filed value for equity")
    working = c.plan.nwc_intensity * c.plan.revenue_base
    names = ("fixed_assets", "goodwill", "intangibles", "deferred_tax")
    fixed, goodwill, intangibles, deferred = (filed.get(n, 0.0) for n in names)
    claims = filed["equity"] + c.debt + deferred
    return BalanceSheet(
        cash=c.cash,
        working_capital=working,
        fixed_assets=fixed,
        goodwill=goodwill,
        intangibles=intangibles,
        other=claims - c.cash - working - fixed - goodwill - intangibles,
        debt=c.debt,
        deferred_tax=deferred,
        equity=filed["equity"],
    )


def remaining_life(inputs: CompanyInputs) -> float:
    """Years left on existing intangibles at the current pace of amortization."""
    yearly = inputs.filed.get("trailing_amortization", 0.0)
    balance = inputs.filed.get("intangibles", 0.0)
    return balance / yearly if yearly > 0 and balance > 0 else DEFAULT_LIFE


def case_earnings(case: Case) -> EarningsView:
    return earnings(
        case.deal,
        case.deal.terms.weights,
        opening_sheet(case.acquirer),
        opening_sheet(case.target),
        case.record.allocation,
        remaining_life(case.acquirer),
    )
