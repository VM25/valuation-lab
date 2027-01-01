from __future__ import annotations

import pytest

from tests.conftest import make_deal
from valuedelta.transactions.deal import Evaluator, Scenarios
from valuedelta.valuation.market_view import implied_return, market_consistent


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
