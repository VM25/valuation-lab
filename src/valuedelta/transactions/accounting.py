"""Purchase accounting and earnings per share, kept apart from economic value."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from valuedelta.financials.statements import (
    BalanceSheet,
    OperatingLines,
    Statements,
    integrate,
)
from valuedelta.transactions.bridge import Funding
from valuedelta.transactions.deal import Deal, Evaluator
from valuedelta.types import HORIZON, Floats


class PurchaseAllocation(BaseModel):
    """Pre-closing allocation estimate. Realized allocations belong to the outcome record."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    intangibles: float = Field(ge=0)
    life: float = Field(gt=0)
    fixed_asset_step_up: float = 0.0
    basis: str = "assumed"


@dataclass(frozen=True)
class Closing:
    sheet: BalanceSheet
    goodwill: float
    identifiable: float
    bargain_gain: float


def close(
    acquirer: BalanceSheet,
    target: BalanceSheet,
    funding: Funding,
    allocation: PurchaseAllocation,
    tax_rate: float,
) -> Closing:
    """Combined opening balance sheet. Transaction fees are expensed at closing.

    Redeemed target debt enters the acquired liabilities at its redemption amount.
    """
    acquirer.require_balance()
    target.require_balance()
    step_up = allocation.intangibles - target.intangibles + allocation.fixed_asset_step_up
    deferred = target.deferred_tax + tax_rate * step_up
    debt_acquired = target.debt - funding.retired_claim + funding.redemption
    identifiable = (
        target.cash
        + target.working_capital
        + target.fixed_assets
        + allocation.fixed_asset_step_up
        + allocation.intangibles
        + target.other
        - debt_acquired
        - deferred
    )
    residual = funding.price - identifiable
    goodwill, gain = max(residual, 0.0), max(-residual, 0.0)
    sheet = BalanceSheet(
        cash=acquirer.cash + target.cash - funding.cash,
        working_capital=acquirer.working_capital + target.working_capital,
        fixed_assets=acquirer.fixed_assets + target.fixed_assets + allocation.fixed_asset_step_up,
        goodwill=acquirer.goodwill + goodwill,
        intangibles=acquirer.intangibles + allocation.intangibles,
        other=acquirer.other + target.other,
        debt=acquirer.debt + target.debt - funding.retired_claim + funding.debt,
        deferred_tax=acquirer.deferred_tax + deferred,
        equity=acquirer.equity + funding.stock - funding.fees + gain,
    ).require_balance()
    return Closing(sheet, goodwill, identifiable, gain)


@dataclass(frozen=True)
class EarningsView:
    """Reported and adjusted earnings per share by year on the planned path."""

    standalone: Floats
    combined: Floats
    standalone_adjusted: Floats
    combined_adjusted: Floats
    accretion: tuple[float | None, ...]
    accretion_adjusted: tuple[float | None, ...]
    closing: Closing
    acquirer_statements: Statements
    combined_statements: Statements


def relative(new: Floats, old: Floats, minimum: float = 0.05) -> tuple[float | None, ...]:
    """Percentage change, or nothing where the base is too small or negative to be meaningful."""
    return tuple(float(n / o - 1) if o > minimum else None for n, o in zip(new, old, strict=True))


def runoff(balance: float, life: float) -> Floats:
    """Straight-line amortization over a remaining life, by year."""
    years = np.arange(HORIZON)
    used = np.clip(life - years, 0.0, 1.0)
    value: Floats = balance / life * used
    return value


def earnings(
    deal: Deal,
    weights: tuple[float, float, float],
    acquirer_sheet: BalanceSheet,
    target_sheet: BalanceSheet,
    allocation: PurchaseAllocation,
    acquirer_life: float,
) -> EarningsView:
    """Planned-path statements for the acquirer alone and for the combined company."""
    from valuedelta.transactions.deal import Scenarios

    evaluator = Evaluator(deal, Scenarios.planned())
    outcome = evaluator.evaluate(deal.terms.price, weights)
    a, t = evaluator.a.paths, evaluator.t.paths
    plan_a, plan_t = deal.acquirer.plan, deal.target.plan
    cut = slice(0, HORIZON)
    amort_a = runoff(acquirer_sheet.intangibles, acquirer_life)
    alone = OperatingLines(
        a.revenue[0, cut],
        a.ebitda[0, cut],
        a.depreciation[0, cut],
        amort_a,
        np.asarray(plan_a.tax_amortization),
        a.capex[0, cut],
        a.nwc_change[0, cut],
        a.other_cash[0, cut],
        a.tax[0, cut],
    )
    base = integrate(
        acquirer_sheet, alone, evaluator.a.schedule, plan_a.tax_rate, deal.acquirer.dividends
    )

    closing = close(
        acquirer_sheet, target_sheet, outcome.funding, allocation, deal.target.plan.tax_rate
    )
    flows = evaluator.synergy
    reinvest = flows.pretax[0] * (1 - plan_t.tax_rate) - flows.after_tax[0]
    together = OperatingLines(
        alone.revenue + t.revenue[0, cut],
        alone.ebitda + t.ebitda[0, cut] + flows.pretax[0],
        alone.depreciation + t.depreciation[0, cut],
        amort_a + runoff(allocation.intangibles, allocation.life),
        alone.tax_amortization + np.asarray(plan_t.tax_amortization),
        alone.capex + t.capex[0, cut] + reinvest,
        alone.nwc_change + t.nwc_change[0, cut],
        alone.other_cash + t.other_cash[0, cut],
        alone.operating_tax + t.tax[0, cut] + plan_t.tax_rate * flows.pretax[0],
    )
    shares = deal.acquirer.shares + outcome.funding.new_shares
    paid = deal.acquirer.dividends / deal.acquirer.shares * shares
    merged = integrate(closing.sheet, together, outcome.schedule, evaluator.tax_rate, paid)

    costs = np.asarray(deal.synergy.costs) * (1 - plan_t.tax_rate)
    add_a = amort_a * (1 - plan_a.tax_rate)
    add_m = add_a + runoff(allocation.intangibles, allocation.life) * (1 - plan_t.tax_rate) + costs
    eps_a = base.net_income / deal.acquirer.shares
    eps_m = merged.net_income / shares
    adj_a = (base.net_income + add_a) / deal.acquirer.shares
    adj_m = (merged.net_income + add_m) / shares
    return EarningsView(
        eps_a,
        eps_m,
        adj_a,
        adj_m,
        relative(eps_m, eps_a),
        relative(adj_m, adj_a),
        closing,
        base,
        merged,
    )
