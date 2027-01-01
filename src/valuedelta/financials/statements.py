"""Integrated income statement, balance sheet and cash flow on the planned path."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from pydantic import BaseModel, ConfigDict

from valuedelta.financing.schedule import Schedule
from valuedelta.types import HORIZON, Floats, InvalidInputError

TOLERANCE = 1e-6


class BalanceSheet(BaseModel):
    """Condensed balance sheet. ``other`` nets every remaining asset and liability."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    cash: float
    working_capital: float
    fixed_assets: float
    goodwill: float
    intangibles: float
    other: float
    debt: float
    deferred_tax: float
    equity: float

    @property
    def gap(self) -> float:
        assets = (
            self.cash
            + self.working_capital
            + self.fixed_assets
            + self.goodwill
            + self.intangibles
            + self.other
        )
        return assets - self.debt - self.deferred_tax - self.equity

    def require_balance(self) -> BalanceSheet:
        if abs(self.gap) > TOLERANCE * max(1.0, abs(self.equity)):
            raise InvalidInputError(f"balance sheet differs by {self.gap:.6f}")
        return self


@dataclass(frozen=True)
class OperatingLines:
    """Explicit-horizon operating results for one path, each of length five."""

    revenue: Floats
    ebitda: Floats
    depreciation: Floats
    amortization: Floats
    tax_amortization: Floats
    capex: Floats
    nwc_change: Floats
    other_cash: Floats
    operating_tax: Floats


@dataclass(frozen=True)
class Statements:
    revenue: Floats
    ebitda: Floats
    ebit: Floats
    interest: Floats
    tax: Floats
    net_income: Floats
    operating_cash: Floats
    investing_cash: Floats
    financing_cash: Floats
    sheets: tuple[BalanceSheet, ...]


def integrate(
    opening: BalanceSheet,
    lines: OperatingLines,
    schedule: Schedule,
    tax_rate: float,
    dividends: float,
) -> Statements:
    """Roll the three statements forward and check that cash and balances reconcile.

    Book tax equals cash tax less the deferred tax released by amortization that is not
    deductible, so purchased intangibles lower earnings without lowering cash flow.
    """
    opening.require_balance()
    interest = schedule.interest[0]
    cash_tax = lines.operating_tax - schedule.tax_benefit[0]
    released = tax_rate * (lines.amortization - lines.tax_amortization)
    book_tax = cash_tax - released
    ebit = lines.ebitda - lines.depreciation - lines.amortization
    net_income = ebit - interest - book_tax
    noncash = lines.depreciation + lines.amortization - released
    operating = net_income + noncash - lines.nwc_change + lines.other_cash
    investing = -lines.capex
    debt = schedule.debt[0]
    financing = np.diff(np.concatenate([[opening.debt], debt])) - dividends

    sheets, last = [], opening
    for y in range(HORIZON):
        last = BalanceSheet(
            cash=last.cash + float(operating[y] + investing[y] + financing[y]),
            working_capital=last.working_capital + float(lines.nwc_change[y]),
            fixed_assets=last.fixed_assets + float(lines.capex[y] - lines.depreciation[y]),
            goodwill=last.goodwill,
            intangibles=last.intangibles - float(lines.amortization[y]),
            other=last.other - float(lines.other_cash[y]),
            debt=float(debt[y]),
            deferred_tax=last.deferred_tax - float(released[y]),
            equity=last.equity + float(net_income[y]) - dividends,
        ).require_balance()
        if abs(last.cash - float(schedule.cash[0, y])) > 1e-6 * max(1.0, abs(last.cash)):
            raise InvalidInputError("cash in the statements differs from the debt schedule")
        sheets.append(last)
    return Statements(
        lines.revenue,
        lines.ebitda,
        ebit,
        interest,
        book_tax,
        net_income,
        operating,
        investing,
        financing,
        tuple(sheets),
    )
