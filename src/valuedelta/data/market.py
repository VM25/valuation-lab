"""Market inputs as published on or before a cutoff."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np
from pydantic import BaseModel, ConfigDict

from valuedelta.financing.schedule import SpreadTable
from valuedelta.simulation.draw import CreditModel
from valuedelta.types import InvalidInputError
from valuedelta.valuation.cost_of_capital import unlevered_return

BETA_YEARS = 5
CREDIT_LINK = -0.5
CREDIT_START = 1960


class Shape(BaseModel):
    """Spread at each coverage level as a multiple of the spread on Baa bonds."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    floor: tuple[float, ...]
    multiple: tuple[float, ...]


@dataclass(frozen=True)
class MarketInputs:
    risk_free: float
    equity_premium: float
    asset_beta: float
    baa_spread: float
    table: SpreadTable

    @property
    def required_return(self) -> float:
        return unlevered_return(self.risk_free, self.equity_premium, self.asset_beta)


class Market(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    treasury: dict[date, float]
    baa_spread: dict[date, float]
    """Monthly averages keyed by the first day of the month they cover."""
    equity_premium: dict[date, float]
    """Start-of-month values."""
    asset_beta: dict[int, dict[str, float]]
    """Keyed by the year whose January the table was published in."""
    spread_shape: dict[str, Shape]

    def published_spreads(self, cutoff: date) -> dict[date, float]:
        first = cutoff.replace(day=1)
        return {d: v for d, v in self.baa_spread.items() if d < first}

    def as_of(self, cutoff: date, industry: str, large: bool) -> MarketInputs:
        def last(series: dict[date, float], allowance: int) -> float:
            usable = [d for d in series if d <= cutoff]
            if not usable or cutoff - max(usable) > timedelta(days=allowance):
                raise InvalidInputError(f"no market value published near {cutoff}")
            return series[max(usable)]

        rate = last(self.treasury, 7)
        premium = last(self.equity_premium, 31)
        spread = last(self.published_spreads(cutoff), 62)
        shape = self.spread_shape["large" if large else "small"]
        table = SpreadTable(
            coverage_floor=shape.floor, spread=tuple(m * spread for m in shape.multiple)
        )
        recent = [
            published[industry]
            for year, published in self.asset_beta.items()
            if cutoff.year - BETA_YEARS < year <= cutoff.year and industry in published
        ]
        if not recent:
            raise InvalidInputError(f"no published beta for {industry} by {cutoff}")
        return MarketInputs(rate, premium, float(np.mean(recent)), spread, table)

    def credit(self, cutoff: date) -> CreditModel:
        """Yearly persistence and shock size of the Baa spread up to the cutoff."""
        known = self.published_spreads(cutoff)
        month = max(known).month
        yearly = np.array(
            [v for d, v in sorted(known.items()) if d.month == month and d.year >= CREDIT_START]
        )
        before, after = yearly[:-1], yearly[1:]
        slope = float(np.cov(before, after)[0, 1] / np.var(before, ddof=1))
        slope = float(np.clip(slope, 0.0, 0.9))
        shock = after - after.mean() - slope * (before - before.mean())
        return CreditModel(volatility=float(shock.std(ddof=2)), persistence=slope, link=CREDIT_LINK)
