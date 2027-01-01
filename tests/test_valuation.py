from __future__ import annotations

import numpy as np
import pytest
from hypothesis import given
from hypothesis import strategies as st

from tests.conftest import plan
from valuedelta.financials.operating import Shocks, operating_tax, project
from valuedelta.types import HORIZON, InvalidInputError
from valuedelta.valuation.cost_of_capital import relevered_beta, unlevered_return, weighted_cost
from valuedelta.valuation.present_value import annual_value, perpetuity, unlevered_value


def test_annual_value_matches_hand_discounting() -> None:
    value = annual_value(np.array([100.0, 110.0]), 0.10)
    assert value == pytest.approx(100 / 1.1**0.5 + 110 / 1.1**1.5)


def test_perpetuity_matches_long_sum() -> None:
    flows = 10.0 * 1.02 ** np.arange(4000)
    summed = float(flows @ (1.08 ** -(np.arange(4000) + 5.5)))
    assert perpetuity(np.array(10.0), 0.08, 0.02, 5) == pytest.approx(summed, rel=1e-9)


def test_growth_near_required_return_is_rejected() -> None:
    with pytest.raises(InvalidInputError):
        perpetuity(np.array(1.0), 0.05, 0.04, 5)


def test_free_cash_flow_by_hand() -> None:
    p = project(plan(1000.0))
    revenue = 1050.0
    ebitda, dep = 0.18 * revenue, 0.03 * revenue
    expected = ebitda - 0.24 * (ebitda - dep) - 0.035 * revenue - 0.15 * 50
    assert p.fcff[0, 0] == pytest.approx(expected)


def test_losses_give_no_refund_and_carry_forward() -> None:
    tax = operating_tax(np.array([[-100.0, 60.0, 60.0]]), 0.25, 0.0)
    assert tax[0] == pytest.approx([0.0, 0.0, 5.0])


def test_zero_shocks_reproduce_the_plan_on_every_path() -> None:
    base, many = project(plan(1000.0)), project(plan(1000.0), Shocks.none(50))
    assert np.array_equal(np.repeat(base.fcff, 50, axis=0), many.fcff)


def test_steady_company_equals_simple_growing_perpetuity() -> None:
    g, r = 0.02, 0.09
    steady = plan(
        1000.0,
        growth=(g,) * 5,
        margin=(0.2,) * 5,
        capex=(0.033,) * 5,
        terminal_growth=g,
        terminal_capex_to_depreciation=1.1,
    )
    paths = project(steady)
    value = unlevered_value(paths.fcff, paths.terminal_fcff, r, g)
    assert value[0] == pytest.approx(paths.fcff[0, 0] / (r - g) * (1 + r) ** 0.5)


def test_capital_cost_limits() -> None:
    asset = unlevered_return(0.03, 0.05, 1.0)
    assert weighted_cost(0.03, 0.05, 1.0, 0.03, 0.0, 100.0, 0.25) == pytest.approx(asset)
    # With riskless fixed debt the weighted cost falls by the tax rate times the debt share.
    wacc = weighted_cost(0.03, 0.05, 1.0, 0.03, 40.0, 60.0, 0.25)
    assert wacc == pytest.approx(asset * (1 - 0.25 * 0.4))
    assert relevered_beta(1.0, 0.0, 10.0, 0.2) == 1.0


def test_weighted_cost_and_separate_tax_value_agree_for_fixed_permanent_debt() -> None:
    flow, tax, debt, asset = 100.0, 0.25, 400.0, 0.08
    separate = flow / asset + tax * debt
    wacc = weighted_cost(0.03, 0.05, 1.0, 0.03, debt, separate - debt, tax)
    assert flow / wacc == pytest.approx(separate)


@given(st.floats(-0.3, 0.3), st.floats(-0.3, 0.3))
def test_tax_never_negative_and_revenue_positive(growth: float, margin: float) -> None:
    block = np.ones((1, HORIZON))
    paths = project(plan(500.0), Shocks(growth * block, margin * block, 0 * block, 0 * block, 0.5))
    assert (paths.tax >= 0).all()
    assert (paths.revenue > 0).all()
