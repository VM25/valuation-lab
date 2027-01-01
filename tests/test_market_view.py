from __future__ import annotations

import pytest

from tests.conftest import make_deal
from valuedelta.transactions.deal import Evaluator, Scenarios
from valuedelta.types import InvalidInputError
from valuedelta.valuation.market_view import at_market_margin, implied_return, market_consistent


def planned_per_share(side: str) -> float:
    d = make_deal()
    e = Evaluator(d, Scenarios.planned())
    found, c = (e.a, d.acquirer) if side == "a" else (e.t, d.target)
    return float(found.residual[0]) / c.shares


def test_implied_return_recovers_the_rate_behind_a_price() -> None:
    d = make_deal()
    found = implied_return(d.acquirer, d.credit, planned_per_share("a"))
    assert found == pytest.approx(d.acquirer.required_return, abs=1e-6)


def test_higher_price_implies_a_lower_return() -> None:
    d = make_deal()
    base = planned_per_share("t")
    low = implied_return(d.target, d.credit, 1.3 * base)
    high = implied_return(d.target, d.credit, 0.7 * base)
    assert low is not None and high is not None and low < high


def test_price_out_of_reach_gives_no_return() -> None:
    d = make_deal()
    assert implied_return(d.target, d.credit, 1e6) is None


def test_market_consistent_deal_starts_from_both_quotes() -> None:
    d = make_deal()
    a, t = 1.1 * planned_per_share("a"), 0.9 * planned_per_share("t")
    view = market_consistent(d, a, t)
    assert view is not None
    e = Evaluator(view, Scenarios.planned())
    assert float(e.a.residual[0]) == pytest.approx(a * d.acquirer.shares, rel=1e-6)
    assert float(e.t.residual[0]) == pytest.approx(t * d.target.shares, rel=1e-6)
    assert view.terms == d.terms


def test_margin_is_solved_from_the_quote() -> None:
    d = make_deal()
    level = d.acquirer.plan.margin[0]
    flat = d.acquirer.plan.model_copy(update={"margin": (level,) * len(d.acquirer.plan.margin)})
    known = d.acquirer.model_copy(update={"plan": flat})
    value = float(
        Evaluator(d.model_copy(update={"acquirer": known}), Scenarios.planned()).a.residual[0]
    )
    lost = known.model_copy(
        update={"plan": flat.model_copy(update={"margin": (0.01,) * len(flat.margin)})}
    )
    found = at_market_margin(lost, d.credit, value / known.shares)
    assert found.plan.margin == pytest.approx(flat.margin, abs=1e-8)


def test_margin_out_of_reach_is_rejected() -> None:
    d = make_deal()
    with pytest.raises(InvalidInputError, match="margin"):
        at_market_margin(d.acquirer, d.credit, 1e6)
