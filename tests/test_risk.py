from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from scipy.stats import norm

from tests.conftest import make_deal
from tests.test_draw import sample
from valuedelta.risk.measures import (
    expected_shortfall,
    shortfall_interval,
    value_at_risk,
    wilson,
)
from valuedelta.risk.policy import POLICIES, assess
from valuedelta.transactions.deal import Evaluator
from valuedelta.types import Status

losses = st.lists(st.floats(-50, 50, allow_nan=False), min_size=5, max_size=80)


def test_tail_average_uses_a_fractional_count() -> None:
    loss = np.arange(1.0, 31.0)
    assert expected_shortfall(loss, 0.95) == pytest.approx((30 + 0.5 * 29) / 1.5)


def test_tail_average_with_ties_matches_the_threshold_formula() -> None:
    loss = np.array([0.0] * 90 + [10.0] * 10)
    assert expected_shortfall(loss, 0.95) == pytest.approx(10.0)
    assert expected_shortfall(loss, 0.80) == pytest.approx(5.0)


def test_signed_gains_give_a_negative_tail() -> None:
    assert expected_shortfall(np.full(50, -3.0), 0.95) == pytest.approx(-3.0)


@settings(max_examples=60, deadline=None)
@given(losses)
def test_tail_average_equals_the_minimized_form(values: list[float]) -> None:
    loss = np.asarray(values)
    direct = min(e + np.maximum(loss - e, 0).mean() / 0.05 for e in loss)
    assert expected_shortfall(loss, 0.95) == pytest.approx(direct, abs=1e-8)
    assert expected_shortfall(loss, 0.95) >= value_at_risk(loss, 0.95) - 1e-9


def test_normal_tail_is_recovered_inside_its_interval() -> None:
    loss = np.random.default_rng(3).standard_normal(200_000)
    exact = float(norm.pdf(norm.ppf(0.95)) / 0.05)
    low, high = shortfall_interval(loss, 0.95)
    assert low < exact < high
    assert high - low < 0.03


def test_tail_interval_agrees_with_resampling() -> None:
    rng = np.random.default_rng(4)
    loss = rng.standard_t(5, 4000)
    draws = [expected_shortfall(rng.choice(loss, loss.size), 0.95) for _ in range(600)]
    low, high = shortfall_interval(loss, 0.95)
    assert (high - low) / (2 * 1.96) == pytest.approx(np.std(draws), rel=0.15)


def test_probability_interval_matches_published_values() -> None:
    assert wilson(0, 10) == pytest.approx((0.0, 0.2775), abs=1e-3)
    assert wilson(50, 100) == pytest.approx((0.4038, 0.5962), abs=1e-3)


def evaluated(price: float):  # type: ignore[no-untyped-def]
    d = make_deal()
    e = Evaluator(d, sample(8000))
    return e, e.evaluate(price, d.terms.weights)


def test_cheap_purchase_passes_and_expensive_purchase_fails() -> None:
    for price, expected in ((800.0, Status.FEASIBLE), (9000.0, Status.INFEASIBLE)):
        e, out = evaluated(price)
        result = assess(out, e.limits(out.funding), 6000.0, POLICIES["permissive"])
        assert result.status is expected


def test_limit_inside_the_sampling_interval_is_indeterminate() -> None:
    e, out = evaluated(800.0)
    change = np.where(np.arange(8000) % 5 == 0, -1.0, 50.0)
    result = assess(
        replace(out, change=change), e.limits(out.funding), 6000.0, POLICIES["reference"]
    )
    assert result.probability_of_loss == pytest.approx(0.20)
    assert result.status is Status.INDETERMINATE
    assert result.binding == "probability of loss"


def test_looser_policy_never_rejects_what_a_tighter_one_accepts() -> None:
    order = [Status.INFEASIBLE, Status.INDETERMINATE, Status.FEASIBLE]
    for price in np.linspace(500, 6000, 12):
        e, out = evaluated(float(price))
        limits = e.limits(out.funding)
        ranks = [
            order.index(assess(out, limits, 6000.0, POLICIES[p]).status)
            for p in ("restrictive", "reference", "permissive")
        ]
        assert ranks == sorted(ranks)


def test_structure_that_cannot_be_funded_is_infeasible_despite_gains() -> None:
    e, out = evaluated(800.0)
    limits = e.limits(out.funding) | {"cash": -1.0}
    result = assess(out, limits, 6000.0, POLICIES["permissive"])
    assert result.status is Status.INFEASIBLE
    assert result.binding == "cash"
