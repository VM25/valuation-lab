from __future__ import annotations

import numpy as np
import pytest

from tests.conftest import make_deal
from tests.test_draw import sample
from valuedelta.financials.operating import Shocks
from valuedelta.research.comparison import Comparison, compare, effect
from valuedelta.risk.measures import expected_shortfall
from valuedelta.risk.policy import POLICIES
from valuedelta.transactions.deal import Deal, Evaluator, Scenarios, with_terms
from valuedelta.transactions.synergy import SynergyPaths
from valuedelta.types import InvalidInputError, Status

TWO = {k: POLICIES[k] for k in ("reference", "permissive")}


def result(deal: Deal | None = None, **changes: object) -> Comparison:
    d = with_terms(deal or make_deal(), **({"price": 1500.0} | changes))
    return compare(d, sample(3000), sample(6000, seed=8), TWO, screening=800)


@pytest.fixture(scope="module")
def cheap() -> Comparison:
    return result()


def test_paired_effect_is_exact_for_a_constant_shift() -> None:
    old = np.random.default_rng(1).normal(10.0, 50.0, 2000)
    found = effect(old + 5.0, old, reference=100.0)
    assert found.mean == pytest.approx(5.0)
    assert found.mean_low == pytest.approx(5.0)
    assert found.mean_high == pytest.approx(5.0)
    assert found.tail_loss == pytest.approx(-0.05)
    assert found.tail_low == pytest.approx(-0.05)


def test_paired_tail_interval_agrees_with_resampling_pairs() -> None:
    rng = np.random.default_rng(2)
    old = rng.normal(0.0, 10.0, 4000)
    new = 0.8 * old + rng.normal(0.0, 2.0, 4000)
    found = effect(new, old, reference=100.0)
    draws = []
    for _ in range(600):
        pick = rng.integers(0, old.size, old.size)
        draws.append((expected_shortfall(-new[pick]) - expected_shortfall(-old[pick])) / 100.0)
    assert (found.tail_high - found.tail_low) / (2 * 1.96) == pytest.approx(np.std(draws), rel=0.15)


def test_unpaired_paths_are_rejected() -> None:
    with pytest.raises(InvalidInputError):
        effect(np.zeros(10), np.zeros(11), reference=1.0)


def test_planned_result_matches_the_model_without_uncertainty(cheap: Comparison) -> None:
    d = with_terms(make_deal(), price=1500.0)
    planned = Evaluator(d, Scenarios.planned())
    assert cheap.reference == pytest.approx(float(planned.a.residual[0]))
    assert cheap.planned_change == pytest.approx(
        float(planned.evaluate(1500.0, d.terms.weights).change[0])
    )


def test_no_uncertainty_makes_the_average_equal_the_planned_result() -> None:
    d = with_terms(make_deal(), price=1500.0)
    none = Shocks.none(50)
    still = Scenarios(none, none, SynergyPaths.as_planned(50), np.zeros((50, 5)))
    found = compare(d, still, still, TWO, screening=50)
    assert found.proposed.check["reference"].mean == pytest.approx(found.planned_change)


def test_best_value_mix_is_not_below_the_proposed_mix_on_search_paths(cheap: Comparison) -> None:
    assert cheap.best_value is not None
    assert cheap.best_value.search["reference"].mean >= cheap.proposed.search["reference"].mean


def test_limits_do_not_raise_value_on_search_paths(cheap: Comparison) -> None:
    assert cheap.best_value is not None
    for name in TWO:
        found = cheap.limited[name]
        assert found.candidate is not None
        assert found.candidate.search[name].mean <= cheap.best_value.search[name].mean + 1e-9


def test_selected_mix_is_checked_on_other_paths_without_being_changed(cheap: Comparison) -> None:
    found = cheap.limited["permissive"]
    assert found.candidate is not None
    d = with_terms(make_deal(), price=1500.0)
    other = Evaluator(d, sample(6000, seed=8)).evaluate(1500.0, found.candidate.weights)
    assert found.candidate.check["permissive"].mean == pytest.approx(float(other.change.mean()))
    assert found.candidate.check["permissive"].paths == 6000


def test_price_gap_is_a_share_of_the_actual_price(cheap: Comparison) -> None:
    found = cheap.ceilings["permissive"].joint
    assert found.ceiling.price is not None
    assert found.gap == pytest.approx((1500.0 - found.ceiling.price) / 1500.0)
    assert cheap.break_even_gap == pytest.approx((1500.0 - (cheap.break_even or 0)) / 1500.0)


def test_failed_search_reports_the_closest_mix_and_no_allocation() -> None:
    found = result(price=6000.0)
    limited = found.limited["reference"]
    assert limited.status is Status.INFEASIBLE
    assert limited.candidate is None
    assert limited.closest is not None


def test_same_paths_cannot_serve_for_search_and_check() -> None:
    same = sample(500)
    with pytest.raises(InvalidInputError):
        compare(make_deal(), same, sample(500), TWO, screening=100)
