"""Required returns from dated market inputs."""

from __future__ import annotations

from valuedelta.types import InvalidInputError


def unlevered_return(risk_free: float, premium: float, asset_beta: float) -> float:
    return risk_free + asset_beta * premium


def relevered_beta(asset_beta: float, debt: float, equity: float, tax: float) -> float:
    """Hamada relation with a fixed debt amount and riskless debt."""
    if equity <= 0:
        raise InvalidInputError("equity must be positive")
    return asset_beta * (1 + (1 - tax) * debt / equity)


def weighted_cost(
    risk_free: float,
    premium: float,
    asset_beta: float,
    debt_rate: float,
    debt: float,
    equity: float,
    tax: float,
) -> float:
    """Weighted average cost of capital at the stated capital structure."""
    share = debt / (debt + equity)
    cost = risk_free + relevered_beta(asset_beta, debt, equity, tax) * premium
    return (1 - share) * cost + share * debt_rate * (1 - tax)
