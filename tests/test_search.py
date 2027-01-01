from __future__ import annotations

import numpy as np
import pytest

from tests.conftest import make_deal
from tests.test_draw import sample
from tests.test_transaction import fair_cash_deal
from valuedelta.optimization.search import Search, allocations, break_even
from valuedelta.risk.policy import POLICIES
from valuedelta.transactions.deal import Deal, Evaluator, Scenarios, with_terms
from valuedelta.types import Status

REFERENCE = 6000.0


def search(deal: Deal | None = None, n: int = 4000) -> Search:
    return Search(deal or make_deal(), sample(n), REFERENCE, screening=1000)


def test_allocations_cover_the_corners_and_always_fund_the_price() -> None:
    grid = allocations(0.1, cash_limit=0.07)
    assert np.allclose(grid.sum(axis=1), 1.0)
    assert (grid >= 0).all()
    assert grid[:, 0].max() == pytest.approx(0.07)
    for corner in ([0, 1, 0], [0, 0, 1], [0.07, 0.93, 0]):
        assert np.isclose(grid, corner).all(axis=1).any()


def test_best_value_mix_beats_every_mix_on_an_independent_fine_grid() -> None:
    s = search()
    best = s.allocate(2500.0, None)
    assert best.status is Status.FEASIBLE
    evaluator = Evaluator(make_deal(), sample(4000))
    values = []
    for w in allocations(0.04, evaluator.spare_cash / 2500.0):
        mix = (float(w[0]), float(w[1]), float(w[2]))
        out = evaluator.evaluate(2500.0, mix)
        if min(evaluator.limits(out.funding).values()) >= 0:
            values.append(float(out.change.mean()))
    assert best.assessment is not None
    assert best.assessment.mean >= max(values) - 0.001 * REFERENCE


def test_downside_limits_cannot_raise_average_value() -> None:
    s = search()
    free, limited = s.allocate(1500.0, None), s.allocate(1500.0, POLICIES["permissive"])
    assert free.assessment is not None
    assert limited.assessment is not None
    assert limited.status is Status.FEASIBLE
    assert limited.assessment.mean <= free.assessment.mean + 1e-9


def test_no_acceptable_mix_is_reported_rather_than_forced() -> None:
    result = search().allocate(9000.0, POLICIES["reference"])
    assert result.status is Status.INFEASIBLE
    assert result.weights is None


def test_looser_policies_support_prices_at_least_as_high() -> None:
    s = search()
    found = [s.ceiling(POLICIES[p], 2000.0) for p in ("restrictive", "reference", "permissive")]
    prices = [c.price or 0.0 for c in found]
    assert prices == sorted(prices)
    assert prices[-1] > 0


def test_ceiling_separates_accepted_from_rejected_prices() -> None:
    s = search()
    found = s.ceiling(POLICIES["permissive"], 2000.0)
    assert found.price is not None
    assert found.next_rejected is not None
    assert s.allocate(found.price, POLICIES["permissive"]).status is Status.FEASIBLE
    assert found.next_rejected - found.price <= 0.005 * 2000.0 + 1e-6


def test_feasible_upper_edge_is_not_called_a_ceiling() -> None:
    found = search().ceiling(POLICIES["permissive"], 300.0, domain=(0.5, 1.2))
    assert found.status is Status.DOMAIN_BOUND
    assert found.price == pytest.approx(360.0)


def test_unaffordable_at_every_price_has_no_ceiling() -> None:
    found = search().ceiling(POLICIES["restrictive"], 3000.0, domain=(2.0, 3.0))
    assert found.status is Status.INFEASIBLE
    assert found.price is None


def test_limit_too_fine_for_the_paths_is_not_claimed_either_way() -> None:
    strict = POLICIES["permissive"].model_copy(update={"loss_probability": 0.0001})
    found = search(n=1000).ceiling(strict, 800.0, domain=(0.9, 1.1))
    assert found.status is Status.INDETERMINATE
    assert found.price is None
    assert found.uncertain_to is not None


def test_fixed_mix_ceiling_never_exceeds_the_joint_one() -> None:
    s = search()
    joint = s.ceiling(POLICIES["permissive"], 2000.0)
    fixed = s.ceiling(POLICIES["permissive"], 2000.0, weights=(0.0, 0.5, 0.5))
    assert (fixed.price or 0.0) <= (joint.price or 0.0) + 1e-6


def test_planned_break_even_for_cash_equals_target_value_less_fees() -> None:
    d = fair_cash_deal(fees=40.0)
    target = float(Evaluator(d, Scenarios.planned()).t.residual[0])
    assert break_even(d, (1, 0, 0)) == pytest.approx(target - 40.0, abs=1e-3)


def test_planned_break_even_leaves_holders_unchanged_for_a_mixed_purchase() -> None:
    d = with_terms(make_deal(), fees=25.0)
    price = break_even(d, (0.05, 0.35, 0.60))
    assert price is not None
    out = Evaluator(d, Scenarios.planned()).evaluate(price, (0.05, 0.35, 0.60))
    assert out.change[0] == pytest.approx(0.0, abs=0.5)


def test_break_even_beyond_the_searched_prices_is_unbounded() -> None:
    assert break_even(make_deal(), (0.05, 0.35, 0.60), domain=(0.05, 0.10)) == np.inf


def test_remembered_candidates_still_answer_to_their_own_policy() -> None:
    s, mix = search(), (0.0, 0.5, 0.5)
    first = {k: s.assess(1500.0, mix, p) for k, p in POLICIES.items()}
    fresh = {k: search().assess(1500.0, mix, p) for k, p in POLICIES.items()}
    assert first == fresh
    other = POLICIES["reference"].model_copy(update={"coverage_limit": 30.0})
    assert s.assess(1500.0, mix, other) == search().assess(1500.0, mix, other)
    assert s.assess(1500.0, mix, other) != first["reference"]
