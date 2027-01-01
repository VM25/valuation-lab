"""Annual debt, interest, tax benefit and liquidity schedules."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from valuedelta.types import FADE, HORIZON, Bools, Floats
from valuedelta.valuation.present_value import annual_value, perpetuity


class SpreadTable(BaseModel):
    """Credit spread over Treasury by EBIT interest coverage, from a dated public table."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    coverage_floor: tuple[float, ...]
    spread: tuple[float, ...]

    def __call__(self, coverage: Floats | float) -> Floats:
        floors = np.asarray(self.coverage_floor)
        index = np.clip(np.searchsorted(floors, coverage, side="right") - 1, 0, None)
        value: Floats = np.asarray(self.spread)[index]
        return value


class CreditPolicy(BaseModel):
    """Conditions applied alike to standalone and combined companies."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    base_rate: float
    table: SpreadTable
    interest_cap: float | None = Field(default=0.30, description="deductible share of EBITDA")
    refinancing_leverage: float = 5.0
    sweep: float = Field(default=0.75, ge=0, le=1)
    amortization: float = Field(default=0.05, ge=0, le=1)
    minimum_cash_share: float = 0.02
    long_run_leverage: float = 2.0
    distress_cost: float = 0.0
    distress_leverage: float = 4.0
    endogenous_spread: bool = True
    flat_spread: float = 0.02
    floating_new_debt: bool = False


@dataclass(frozen=True)
class Claims:
    """Financial position at the reference date."""

    cash: float
    debt: float
    debt_rate: float
    maturities: tuple[float, ...]
    revolver: float
    other_claims: float = 0.0
    nonoperating: float = 0.0
    dividends: float = 0.0
    new_debt: float = 0.0
    new_rate: float = 0.0


@dataclass(frozen=True)
class Schedule:
    """Results by path and year over the explicit horizon."""

    interest: Floats
    tax_benefit: Floats
    debt: Floats
    cash: Floats
    revolver: Floats
    shortfall: Floats
    leverage: Floats
    coverage: Floats
    equity_cash: Floats

    @property
    def any_shortfall(self) -> Bools:
        flag: Bools = (self.shortfall > 1e-6).any(axis=1)
        return flag


def tax_benefit(
    interest: Floats, ebitda: Floats, taxable: Floats, rate: float, cap: float | None
) -> Floats:
    """Cash tax saved by interest. Disallowed interest is not carried forward."""
    limit = np.maximum(taxable, 0.0)
    if cap is not None:
        limit = np.minimum(limit, cap * np.maximum(ebitda, 0.0))
    value: Floats = rate * np.minimum(interest, limit)
    return value


def closing_rate(ebit: float, legacy_interest: float, new_debt: float, p: CreditPolicy) -> float:
    """Fixed rate on new borrowing given the coverage that borrowing itself produces."""
    if new_debt <= 0:
        return p.base_rate + p.flat_spread
    if not p.endogenous_spread:
        return p.base_rate + p.flat_spread
    rate = p.base_rate + float(p.table.spread[-1])
    for spread in sorted(p.table.spread):
        rate = p.base_rate + spread
        coverage = ebit / (legacy_interest + new_debt * rate)
        if float(p.table(coverage)) <= spread + 1e-12:
            return rate
    return rate


def run_schedule(
    fcff: Floats,
    ebitda: Floats,
    taxable: Floats,
    revenue: Floats,
    tax_rate: float,
    claims: Claims,
    policy: CreditPolicy,
    credit_shock: Floats | None = None,
) -> Schedule:
    """Roll debt and cash forward. Unfunded needs are recorded, never plugged."""
    n = fcff.shape[0]
    shape = (n, HORIZON)
    out = {k: np.empty(shape) for k in ("i", "t", "d", "c", "r", "s", "l", "v", "e")}
    legacy = np.full(n, claims.debt)
    new = np.full(n, claims.new_debt)
    new_rate = np.full(n, claims.new_rate)
    cash = np.full(n, claims.cash)
    drawn = np.zeros(n)
    scheduled = policy.amortization * claims.new_debt
    for y in range(HORIZON):
        shock = 0.0 if credit_shock is None else credit_shock[:, y]
        drawn_rate = np.maximum(policy.base_rate + policy.flat_spread + shock, 0.0)
        rate = np.maximum(new_rate + shock, 0.0) if policy.floating_new_debt else new_rate
        interest = legacy * claims.debt_rate + new * rate + drawn * drawn_rate
        saved = tax_benefit(interest, ebitda[:, y], taxable[:, y], tax_rate, policy.interest_cap)
        amortized = np.minimum(new, scheduled)
        maturing = np.minimum(legacy, claims.maturities[y])
        gross = legacy + new + drawn
        earning = np.maximum(ebitda[:, y], 1e-9)
        access = (ebitda[:, y] > 0) & ((gross - cash) / earning <= policy.refinancing_leverage)
        rolled = np.where(access, maturing, 0.0)
        coverage_ebit = np.maximum(taxable[:, y], 0.0) / np.maximum(interest, 1e-9)
        spread = policy.table(coverage_ebit) if policy.endogenous_spread else policy.flat_spread
        roll_rate = np.maximum(policy.base_rate + spread + shock, 0.0)
        equity_cash = fcff[:, y] - interest + saved
        cash = cash + equity_cash - claims.dividends - amortized - maturing + rolled
        legacy = legacy - maturing
        new = new - amortized
        total = new + rolled
        new_rate = np.where(
            total > 1e-9, (new * new_rate + rolled * roll_rate) / np.maximum(total, 1e-9), new_rate
        )
        new = total
        floor = policy.minimum_cash_share * revenue[:, y]
        draw = np.clip(floor - cash, 0.0, claims.revolver - drawn)
        cash, drawn = cash + draw, drawn + draw
        gap = np.maximum(floor - cash, 0.0)
        excess = np.maximum(cash - floor, 0.0)
        repay = np.minimum(excess, drawn)
        cash, drawn, excess = cash - repay, drawn - repay, excess - repay
        swept = np.minimum(policy.sweep * excess, new) if claims.new_debt > 0 else 0.0
        cash, new = cash - swept, new - swept
        gross = legacy + new + drawn
        out["i"][:, y], out["t"][:, y] = interest, saved
        out["d"][:, y], out["c"][:, y], out["r"][:, y] = gross, cash, drawn
        out["s"][:, y] = gap
        out["l"][:, y] = np.where(ebitda[:, y] > 0, np.maximum(gross - cash, 0.0) / earning, np.inf)
        out["v"][:, y] = np.where(
            interest > 1e-9, ebitda[:, y] / np.maximum(interest, 1e-9), np.inf
        )
        out["e"][:, y] = equity_cash
    return Schedule(*(out[k] for k in ("i", "t", "d", "c", "r", "s", "l", "v", "e")))


def horizon_benefit(
    schedule: Schedule,
    ebitda: Floats,
    required_return: float,
    debt_rate: float,
    policy: CreditPolicy,
) -> Floats:
    """Value of interest tax savings over five years less modeled distress cost."""
    value = annual_value(schedule.tax_benefit, debt_rate)
    if policy.distress_cost > 0:
        over = np.maximum(np.minimum(schedule.leverage, 20.0) - policy.distress_leverage, 0.0)
        cost = policy.distress_cost * over * np.maximum(ebitda[:, :HORIZON], 0.0)
        value = value - annual_value(cost, required_return)
    return value


def long_run_benefit(
    ebitda: Floats, tax_rate: float, growth: float, required_return: float, policy: CreditPolicy
) -> Floats:
    """Interest tax savings after year five at one debt multiple common to all companies.

    The value attaches to each business, so a transaction earns no permanent tax credit for
    the leverage it opens with.
    """
    rate = policy.base_rate + policy.flat_spread
    later = tax_rate * rate * policy.long_run_leverage * np.maximum(ebitda[:, HORIZON:], 0.0)
    times = np.arange(HORIZON, HORIZON + FADE) + 0.5
    value: Floats = later @ ((1 + required_return) ** -times) + perpetuity(
        later[:, -1] * (1 + growth), required_return, growth, HORIZON + FADE
    )
    return value
