"""Required returns that reproduce quoted share prices on the same operating plans."""

from __future__ import annotations

import numpy as np
from scipy.optimize import brentq

from valuedelta.financials.operating import Shocks
from valuedelta.financing.schedule import CreditPolicy
from valuedelta.transactions.deal import Company, Deal, standalone
from valuedelta.types import HORIZON
from valuedelta.valuation.present_value import MIN_SPREAD

HIGHEST_RETURN = 0.29


def implied_return(company: Company, credit: CreditPolicy, quote: float) -> float | None:
    """Return at which the planned value per share equals the quote, if one exists."""
    calm = np.zeros((1, HORIZON))

    def gap(rate: float) -> float:
        priced = company.model_copy(update={"required_return": rate})
        value = standalone(priced, Shocks.none(), credit, calm).residual[0]
        return float(value) / company.shares - quote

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
