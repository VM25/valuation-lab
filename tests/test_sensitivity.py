from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest

from tests.conftest import make_deal
from tests.test_draw import BELIEF, CREDIT, model
from valuedelta.optimization.search import break_even
from valuedelta.research.sensitivity import (
    STRESSES,
    VARIANTS,
    Setting,
    Stress,
    examine,
    required_synergy,
    stressed,
    tolerable_margin_loss,
)
from valuedelta.research.study import Paths
from valuedelta.transactions.deal import Evaluator, Scenarios, with_terms
from valuedelta.types import Status

SMALL = Paths(search=1000, check=1000, screening=400)


def setting(price: float = 1500.0) -> Setting:
    return Setting(with_terms(make_deal(), price=price), model(), CREDIT, BELIEF)


def test_each_variant_changes_something_and_leaves_the_terms_alone() -> None:
    base = setting()
    for name, vary in VARIANTS.items():
        changed = vary(base)
        assert changed.deal.terms == base.deal.terms, name
        same = (
            changed.deal == base.deal
            and changed.model is base.model
            and changed.credit == base.credit
            and changed.belief == base.belief
            and changed.mechanisms == base.mechanisms
        )
        assert not same, name


def test_higher_required_return_lowers_both_companies_value() -> None:
    base = setting()
    planned = Scenarios.planned()
    low = Evaluator(VARIANTS["required return -1 point"](base).deal, planned)
    high = Evaluator(VARIANTS["required return +1 point"](base).deal, planned)
    assert low.a.residual[0] > high.a.residual[0]
    assert low.t.residual[0] > high.t.residual[0]


def test_no_synergy_lowers_the_break_even_price() -> None:
    base = setting()
    none = examine(VARIANTS["no synergy"](base), SMALL, seed=3)
    usual = examine(base, SMALL, seed=3)
    assert none.break_even is not None
    assert usual.break_even is not None
    assert none.break_even < usual.break_even
    assert none.proposed.mean < usual.proposed.mean


def test_removed_uncertainty_leaves_only_the_remaining_spread() -> None:
    base = setting()
    fixed = examine(VARIANTS["certain operations"](base), SMALL, seed=3)
    usual = examine(base, SMALL, seed=3)
    assert fixed.spread < usual.spread


def test_calm_case_has_no_stress() -> None:
    d = setting().deal
    found = stressed(d, STRESSES["none"])
    direct = Evaluator(d, Scenarios.planned()).evaluate(d.terms.price, d.terms.weights)
    assert found.change == pytest.approx(float(direct.change[0]))
    assert found.peak_leverage == pytest.approx(float(direct.schedule.leverage.max()))


def test_combined_stress_is_worse_than_each_part() -> None:
    d = setting(2500.0).deal
    found = {k: stressed(d, s) for k, s in STRESSES.items()}
    joint = found["all together"]
    for name in ("operating downturn", "late and costly synergy"):
        assert joint.change <= found[name].change
        assert joint.lowest_coverage <= found[name].lowest_coverage + 1e-9


def test_required_synergy_leaves_holders_unchanged() -> None:
    # Just under the planned break-even, so the purchase needs most of its benefits.
    even = break_even(make_deal(), make_deal().terms.weights)
    assert even is not None
    d = setting(0.95 * even).deal
    found = required_synergy(d)
    assert found.status is Status.FEASIBLE
    assert found.value is not None
    calm = Scenarios.planned()
    scaled = replace(calm, synergy=replace(calm.synergy, realization=np.array([found.value])))
    out = Evaluator(d, scaled).evaluate(d.terms.price, d.terms.weights)
    assert out.change[0] == pytest.approx(0.0, abs=0.01)


def test_reverse_stress_reports_when_no_level_in_range_is_enough() -> None:
    assert required_synergy(setting(20000.0).deal).status is Status.INFEASIBLE
    assert required_synergy(setting(300.0).deal).status is Status.DOMAIN_BOUND


def test_tolerable_margin_loss_applies_to_the_target_only() -> None:
    d = setting(1500.0).deal
    found = tolerable_margin_loss(d)
    assert found.status is Status.FEASIBLE
    assert found.value is not None
    assert 0 < found.value < max(d.target.plan.margin)


def test_floating_debt_passes_credit_moves_into_interest() -> None:
    d = setting(2500.0).deal
    wide = Stress(spread=(0.02,) * 5)
    fixed = stressed(d, wide)
    floating = d.model_copy(
        update={"credit": d.credit.model_copy(update={"floating_new_debt": True})}
    )
    assert stressed(floating, wide).lowest_coverage < fixed.lowest_coverage
    assert stressed(floating, STRESSES["none"]) == stressed(d, STRESSES["none"])


def test_year_three_leverage_shows_slower_repayment() -> None:
    d = with_terms(setting(2500.0).deal, weights=(0.0, 1.0, 0.0))
    slow, usual = (stressed(d, STRESSES[k]) for k in ("slow debt reduction", "none"))
    assert slow.later_leverage > usual.later_leverage
