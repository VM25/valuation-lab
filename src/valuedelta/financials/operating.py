"""Unlevered operating projections from a dated plan and optional scenario shocks."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator

from valuedelta.types import FADE, HORIZON, Floats, InvalidInputError


class OperatingPlan(BaseModel):
    """Five-year standalone plan for one company, calendarized, before financing.

    EBITDA is after stock compensation. Depreciation excludes amortization of acquired
    intangibles, whose tax deduction enters through ``tax_amortization``.
    """

    model_config = ConfigDict(frozen=True, extra="forbid")

    revenue_base: float = Field(gt=0)
    growth: tuple[float, ...]
    margin: tuple[float, ...]
    depreciation: tuple[float, ...]
    capex: tuple[float, ...]
    nwc_intensity: float = Field(ge=-0.5, le=1.0)
    other_cash: tuple[float, ...] = (0.0,) * HORIZON
    tax_amortization: tuple[float, ...] = (0.0,) * HORIZON
    tax_rate: float = Field(ge=0, lt=1)
    loss_carryforward: float = Field(default=0.0, ge=0)
    terminal_growth: float = Field(ge=-0.02, le=0.05)
    terminal_capex_to_depreciation: float = Field(default=1.1, ge=1.0, le=2.0)

    @model_validator(mode="after")
    def _shape(self) -> OperatingPlan:
        for name in ("growth", "margin", "depreciation", "capex", "other_cash", "tax_amortization"):
            values = getattr(self, name)
            if len(values) != HORIZON or not np.all(np.isfinite(values)):
                raise InvalidInputError(f"{name} needs {HORIZON} finite values")
        if min(self.growth) <= -1:
            raise InvalidInputError("revenue must stay positive")
        return self


@dataclass(frozen=True)
class Shocks:
    """Additive deviations from plan by path and year over the explicit horizon."""

    growth: Floats
    margin: Floats
    capex: Floats
    nwc: Floats
    margin_persistence: float = 0.0

    @staticmethod
    def none(paths: int = 1) -> Shocks:
        zero = np.zeros((paths, HORIZON))
        return Shocks(zero, zero, zero, zero)


@dataclass(frozen=True)
class OperatingPaths:
    """Arrays by path and year: five explicit years followed by the growth fade."""

    revenue: Floats
    ebitda: Floats
    depreciation: Floats
    capex: Floats
    nwc_change: Floats
    other_cash: Floats
    taxable: Floats
    tax: Floats
    fcff: Floats
    terminal_fcff: Floats
    """Normalized free cash flow in the first year after the fade."""


def operating_tax(taxable: Floats, rate: float, carryforward: float) -> Floats:
    """Cash tax with losses carried forward and no refunds."""
    balance = np.full(taxable.shape[0], carryforward)
    tax = np.empty_like(taxable)
    for year in range(taxable.shape[1]):
        income = taxable[:, year]
        used = np.minimum(balance, np.maximum(income, 0.0))
        tax[:, year] = rate * (np.maximum(income, 0.0) - used)
        balance = balance - used + np.maximum(-income, 0.0)
    return tax


def project(plan: OperatingPlan, shocks: Shocks | None = None) -> OperatingPaths:
    """Free cash flow to the firm for each path. Interest and principal never enter."""
    s = shocks or Shocks.none()
    n = s.growth.shape[0]
    years = HORIZON + FADE
    weight = np.arange(1, FADE + 1) / (FADE + 1)
    last = plan.growth[-1]
    fade_growth = last + (plan.terminal_growth - last) * weight
    growth = np.empty((n, years))
    growth[:, :HORIZON] = np.maximum(np.asarray(plan.growth) + s.growth, -0.9)
    growth[:, HORIZON:] = fade_growth
    revenue = plan.revenue_base * np.cumprod(1 + growth, axis=1)
    prior = np.column_stack([np.full(n, plan.revenue_base), revenue[:, :-1]])

    margin = np.empty((n, years))
    margin[:, :HORIZON] = np.asarray(plan.margin) + s.margin
    decay = s.margin_persistence ** np.arange(1, FADE + 1)
    margin[:, HORIZON:] = plan.margin[-1] + s.margin[:, -1:] * decay
    ebitda = margin * revenue

    dep_rate = np.concatenate([plan.depreciation, np.full(FADE, plan.depreciation[-1])])
    depreciation = dep_rate * revenue
    capex_last = plan.capex[-1]
    capex_end = plan.terminal_capex_to_depreciation * plan.depreciation[-1]
    capex_rate = np.empty((n, years))
    capex_rate[:, :HORIZON] = np.maximum(np.asarray(plan.capex) + s.capex, 0.0)
    capex_rate[:, HORIZON:] = capex_last + (capex_end - capex_last) * weight
    capex = capex_rate * revenue

    nwc_change = np.empty((n, years))
    nwc_change[:] = plan.nwc_intensity * (revenue - prior)
    nwc_change[:, :HORIZON] += s.nwc * revenue[:, :HORIZON]
    other = np.zeros((n, years))
    other[:, :HORIZON] = np.asarray(plan.other_cash)
    taxable = ebitda - depreciation
    taxable[:, :HORIZON] -= np.asarray(plan.tax_amortization)
    tax = operating_tax(taxable, plan.tax_rate, plan.loss_carryforward)
    fcff = ebitda - tax - capex - nwc_change + other

    g = plan.terminal_growth
    next_revenue = revenue[:, -1] * (1 + g)
    next_ebitda = plan.margin[-1] * next_revenue
    next_dep = plan.depreciation[-1] * next_revenue
    next_tax = plan.tax_rate * np.maximum(next_ebitda - next_dep, 0.0)
    terminal = (
        next_ebitda
        - next_tax
        - capex_end * next_revenue
        - plan.nwc_intensity * (next_revenue - revenue[:, -1])
    )
    return OperatingPaths(
        revenue, ebitda, depreciation, capex, nwc_change, other, taxable, tax, fcff, terminal
    )
