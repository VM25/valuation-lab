"""Incremental operating cash flow from combining the two businesses."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator

from valuedelta.types import HORIZON, Floats, InvalidInputError
from valuedelta.valuation.present_value import annual_value, perpetuity


class SynergyPlan(BaseModel):
    """Disclosed annual pre-tax savings and the cost of achieving them.

    ``savings`` are recognized amounts by year, not the run-rate. Revenue opportunities enter
    only as contribution profit in ``revenue_profit``.
    """

    model_config = ConfigDict(frozen=True, extra="forbid")

    savings: tuple[float, ...]
    costs: tuple[float, ...]
    revenue_profit: tuple[float, ...] = (0.0,) * HORIZON
    reinvestment_share: float = Field(default=0.0, ge=0, le=1)
    later_growth: float = Field(default=0.0, ge=0, le=0.03)

    @model_validator(mode="after")
    def _shape(self) -> SynergyPlan:
        if any(len(x) != HORIZON for x in (self.savings, self.costs, self.revenue_profit)):
            raise InvalidInputError(f"synergy schedules need {HORIZON} values")
        if min(self.costs) < 0:
            raise InvalidInputError("integration costs are entered as positive amounts")
        return self


@dataclass(frozen=True)
class SynergyPaths:
    realization: Floats
    delay: Floats
    cost_multiple: Floats

    @staticmethod
    def as_planned(paths: int = 1) -> SynergyPaths:
        return SynergyPaths(np.ones(paths), np.zeros(paths), np.ones(paths))


@dataclass(frozen=True)
class SynergyFlows:
    pretax: Floats
    """Savings and added profit less integration cost, by path and year."""
    after_tax: Floats
    value: Floats


def delayed(schedule: Floats, delay: Floats) -> Floats:
    """Shift a ramp later by a fractional number of years; nothing arrives before the start."""
    years = np.arange(1, HORIZON + 1, dtype=float)
    grid = np.concatenate([[0.0], years])
    points = np.concatenate([[0.0], schedule])
    source = years[None, :] - delay[:, None]
    value: Floats = np.interp(np.maximum(source, 0.0), grid, points)
    return value


def net_synergy(
    plan: SynergyPlan, paths: SynergyPaths, tax_rate: float, required_return: float
) -> SynergyFlows:
    gross = np.asarray(plan.savings) + np.asarray(plan.revenue_profit)
    gains = delayed(gross, paths.delay) * paths.realization[:, None]
    costs = np.asarray(plan.costs) * paths.cost_multiple[:, None]
    pretax = gains - costs
    after_tax = (pretax * (1 - tax_rate)) - plan.reinvestment_share * gains * (1 - tax_rate)
    run_rate = gross[-1] * paths.realization
    later = run_rate * (1 - tax_rate) * (1 - plan.reinvestment_share) * (1 + plan.later_growth)
    value = annual_value(after_tax, required_return) + perpetuity(
        later, required_return, plan.later_growth, HORIZON
    )
    return SynergyFlows(pretax, after_tax, value)
