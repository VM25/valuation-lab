from __future__ import annotations

import numpy as np
import pytest

from tests.conftest import make_deal
from valuedelta.simulation.calibrate import OperatingModel
from valuedelta.simulation.draw import CreditModel, Mechanisms, Range, SynergyBelief, draw
from valuedelta.transactions.deal import Evaluator, Scenarios

CREDIT = CreditModel(volatility=0.006, persistence=0.6, link=-0.5)
BELIEF = SynergyBelief(
    realization=Range(low=0.4, mode=0.95, high=1.2),
    delay=Range(low=0.0, mode=0.25, high=1.5),
    cost=Range(low=0.8, mode=1.0, high=2.0),
    link=0.3,
)
CERTAIN = SynergyBelief(
    realization=Range(low=1, mode=1, high=1),
    delay=Range(low=0, mode=0, high=0),
    cost=Range(low=1, mode=1, high=1),
    link=0.0,
)


def model(level: float = 1.0) -> OperatingModel:
    correlation = np.eye(4)
    correlation[0, 1] = correlation[1, 0] = 0.4
    return OperatingModel(
        level=level * np.array([0.08, 0.02, 0.008, 0.02]),
        size_slope=np.array([-0.1, -0.1, 0.0, 0.0]),
        size_center=7.0,
        persistence=np.array([0.2, 0.6, 0.3, 0.0]),
        correlation=correlation,
        shared=np.full(4, 0.25),
        size_range=(100.0, 10000.0),
        mean_growth=0.04,
        years=8,
        companies=100,
        observations=700,
    )


def sample(n: int = 40_000, seed: int = 7, **mechanisms: object) -> Scenarios:
    return draw(
        model(), 5000.0, 1800.0, CREDIT, BELIEF, n, seed, Mechanisms.model_validate(mechanisms)
    )


def test_same_seed_gives_identical_paths_and_another_seed_does_not() -> None:
    a, b, c = sample(500), sample(500), sample(500, seed=8)
    assert np.array_equal(a.target.margin, b.target.margin)
    assert np.array_equal(a.synergy.delay, b.synergy.delay)
    assert not np.array_equal(a.target.margin, c.target.margin)


def test_shocks_center_on_plan_with_calibrated_first_year_size() -> None:
    s = sample()
    assert s.acquirer.margin.mean() == pytest.approx(0.0, abs=5e-4)
    assert s.acquirer.growth[:, 0].std() == pytest.approx(model().volatility(5000.0)[0], rel=0.02)
    assert s.target.growth[:, 0].std() == pytest.approx(model().volatility(1800.0)[0], rel=0.02)


def test_persistent_shocks_accumulate_to_the_stationary_path() -> None:
    m = sample().acquirer.margin
    size = model().volatility(5000.0)[1]
    assert m[:, 4].std() == pytest.approx(size * np.sqrt(sum(0.36**k for k in range(5))), rel=0.02)


def test_companies_share_only_the_common_part() -> None:
    s = sample()
    assert np.corrcoef(s.acquirer.margin[:, 0], s.target.margin[:, 0])[0, 1] == pytest.approx(
        0.25, abs=0.02
    )
    apart = sample(shared=False)
    assert abs(np.corrcoef(apart.acquirer.margin[:, 0], apart.target.margin[:, 0])[0, 1]) < 0.02
    assert apart.acquirer.margin[:, 0].std() == pytest.approx(
        s.acquirer.margin[:, 0].std(), rel=0.02
    )


def test_heavy_tails_keep_the_variance_and_add_extremes() -> None:
    normal, heavy = sample().acquirer.margin[:, 0], sample(tail_degrees=5.0).acquirer.margin[:, 0]
    assert heavy.std() == pytest.approx(normal.std(), rel=0.04)
    assert np.quantile(heavy, 0.0005) < 1.1 * np.quantile(normal, 0.0005)


def test_credit_spreads_widen_when_the_sector_weakens() -> None:
    s = sample()
    sector = s.acquirer.margin[:, 0] + s.target.margin[:, 0]
    assert np.corrcoef(sector, s.credit[:, 0])[0, 1] < -0.15


def test_synergy_draws_respect_their_bounds_and_link_to_the_sector() -> None:
    s = sample()
    for values, r in (
        (s.synergy.realization, BELIEF.realization),
        (s.synergy.delay, BELIEF.delay),
        (s.synergy.cost_multiple, BELIEF.cost),
    ):
        assert values.min() >= r.low
        assert values.max() <= r.high
    assert s.synergy.realization.mean() == pytest.approx((0.4 + 4 * 0.95 + 1.2) / 6, abs=0.01)
    growth = s.acquirer.growth.mean(axis=1)
    assert np.corrcoef(growth, s.synergy.realization)[0, 1] > 0.05


def test_zero_uncertainty_reproduces_the_planned_case() -> None:
    d = make_deal()
    flat = CreditModel(volatility=0.0, persistence=0.0, link=0.0)
    s = draw(model(0.0), 5000.0, 1800.0, flat, CERTAIN, 3, 1)
    plan = Evaluator(d, Scenarios.planned()).evaluate(d.terms.price, d.terms.weights)
    out = Evaluator(d, s).evaluate(d.terms.price, d.terms.weights)
    assert out.change == pytest.approx(np.repeat(plan.change, 3))
