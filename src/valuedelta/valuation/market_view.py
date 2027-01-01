"""Required returns or margins that reproduce quoted share prices."""

from __future__ import annotations

import numpy as np
from scipy.optimize import brentq

from valuedelta.financials.operating import Shocks
from valuedelta.financing.schedule import CreditPolicy
from valuedelta.transactions.deal import Company, Deal, standalone
from valuedelta.types import HORIZON, InvalidInputError
from valuedelta.valuation.present_value import MIN_SPREAD

HIGHEST_RETURN = 0.29
HIGHEST_MARGIN = 0.6


def _planned(company: Company, credit: CreditPolicy) -> float:
    """Planned standalone equity value per share."""
    calm = np.zeros((1, HORIZON))
    value = standalone(company, Shocks.none(), credit, calm).residual[0]
    return float(value) / company.shares


def at_market_margin(company: Company, credit: CreditPolicy, quote: float) -> Company:
    """The company on the constant margin at which its planned value equals the quote.

    For companies whose own recent losses say nothing about the earnings in their price.
    """

    def at(margin: float) -> Company:
        plan = company.plan.model_copy(update={"margin": (margin,) * HORIZON})
        return company.model_copy(update={"plan": plan})

    def gap(margin: float) -> float:
        return _planned(at(margin), credit) - quote

    if gap(0.0) > 0 or gap(HIGHEST_MARGIN) < 0:
        raise InvalidInputError(f"{company.name}: no margin reproduces a quote of {quote}")
    return at(float(brentq(gap, 0.0, HIGHEST_MARGIN, xtol=1e-12)))


def implied_return(company: Company, credit: CreditPolicy, quote: float) -> float | None:
    """Return at which the planned value per share equals the quote, if one exists."""

    def gap(rate: float) -> float:
        return _planned(company.model_copy(update={"required_return": rate}), credit) - quote

    low = company.plan.terminal_growth + MIN_SPREAD + 1e-6
    if gap(low) < 0 or gap(HIGHEST_RETURN) > 0:
        return None
    return float(brentq(gap, low, HIGHEST_RETURN, xtol=1e-10))


def market_consistent(deal: Deal, acquirer_quote: float, target_quote: float) -> Deal | None:
    """The same deal with each company valued at its own last unaffected quote."""
    a = implied_return(deal.acquirer, deal.credit, acquirer_quote)
    t = implied_return(deal.target, deal.credit, target_quote)
    if a is None or t is None:
        return None
    return deal.model_copy(
        update={
            "acquirer": deal.acquirer.model_copy(update={"required_return": a}),
            "target": deal.target.model_copy(update={"required_return": t}),
        }
    )
