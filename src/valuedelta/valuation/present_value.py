"""Discounting conventions: cash flows arrive mid-year, values are at the reference date."""

from __future__ import annotations

import numpy as np

from valuedelta.types import Floats, InvalidInputError

MIN_SPREAD = 0.02


def annual_value(flows: Floats, rate: float, offset: float = 0.5) -> Floats:
    """Present value along the last axis of flows arriving ``offset`` into each year."""
    times = np.arange(flows.shape[-1]) + offset
    value: Floats = flows @ ((1 + rate) ** -times)
    return value


def perpetuity(next_flow: Floats, rate: float, growth: float, years: int) -> Floats:
    """Value today of a growing perpetuity whose first flow is in year ``years + 1``."""
    if rate - growth < MIN_SPREAD:
        raise InvalidInputError(f"required return {rate:.4f} too close to growth {growth:.4f}")
    value: Floats = next_flow / (rate - growth) * (1 + rate) ** (0.5 - years)
    return value


def unlevered_value(fcff: Floats, terminal: Floats, rate: float, growth: float) -> Floats:
    """Operating value before any financing effect."""
    value: Floats = annual_value(fcff, rate) + perpetuity(terminal, rate, growth, fcff.shape[1])
    return value
