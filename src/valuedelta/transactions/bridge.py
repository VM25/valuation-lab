"""Economic equity bridge for the combined company and for original acquirer holders."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from valuedelta.types import Floats, InvalidInputError


@dataclass(frozen=True)
class Funding:
    """Closing sources and uses. Stock is valued at the frozen reference quote."""

    price: float
    fees: float
    redemption: float
    cash: float
    debt: float
    stock: float
    reference_quote: float
    acquirer_shares: float
    debt_fair_value: float
    retired_claim: float
    other_uses: float = 0.0

    def __post_init__(self) -> None:
        if min(self.price, self.cash, self.debt, self.stock, self.fees, self.redemption) < -1e-9:
            raise InvalidInputError("sources and uses must be nonnegative")
        if abs(self.gap) > 1e-6 * max(1.0, self.price):
            raise InvalidInputError(f"sources and uses differ by {self.gap:.6f}")

    @property
    def gap(self) -> float:
        uses = self.price + self.fees + self.redemption + self.other_uses
        return self.cash + self.debt + self.stock - uses

    @property
    def new_shares(self) -> float:
        return self.stock / self.reference_quote

    @property
    def legacy_fraction(self) -> float:
        return self.acquirer_shares / (self.acquirer_shares + self.new_shares)


def combined_residual(
    acquirer: Floats,
    target: Floats,
    synergy: Floats,
    financing: Floats,
    funding: Funding,
    adjustment: float = 0.0,
) -> Floats:
    """Raw combined common residual built up from the two standalone residuals."""
    total: Floats = (
        acquirer
        + target
        + synergy
        + financing
        - funding.cash
        - funding.debt_fair_value
        + funding.retired_claim
        + adjustment
    )
    return total


def legacy_change(combined: Floats, acquirer: Floats, fraction: float) -> Floats:
    """Change in value for original holders, with equity floored at zero on both sides."""
    value: Floats = fraction * np.maximum(combined, 0.0) - np.maximum(acquirer, 0.0)
    return value
