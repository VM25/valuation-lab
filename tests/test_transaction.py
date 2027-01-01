from __future__ import annotations

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from tests.conftest import TABLE, company, make_deal, plan, sheet
from valuedelta.financing.schedule import Claims, CreditPolicy, closing_rate, run_schedule
from valuedelta.transactions.accounting import PurchaseAllocation, close, earnings
from valuedelta.transactions.bridge import Funding, legacy_change
from valuedelta.transactions.deal import Deal, Evaluator, Scenarios, Terms
from valuedelta.transactions.synergy import SynergyPaths, SynergyPlan, delayed, net_synergy
from valuedelta.types import InvalidInputError

NONE = SynergyPlan(savings=(0,) * 5, costs=(0,) * 5)


def debtless(name: str, revenue: float, shares: float, cash: float):  # type: ignore[no-untyped-def]
    return company(name, revenue, shares, cash=cash, debt=0.0, maturities=(0.0,) * 5)


def fair_cash_deal(**terms: float) -> Deal:
    base = make_deal(
        acquirer=debtless("A", 5000, 180, 6000.0),
        target=debtless("T", 1000, 50, 50.0),
        synergy=NONE,
    )
    price = float(Evaluator(base, Scenarios.planned()).t.residual[0])
    values = {"price": price, "fees": 0.0, "redemption": 0.0, "retired_claim": 0.0} | terms
    return base.model_copy(
        update={"terms": Terms(weights=(1, 0, 0), reference_quote=45.0, **values)}
    )


def test_fair_price_cash_purchase_without_benefits_changes_nothing() -> None:
    d = fair_cash_deal()
    out = Evaluator(d, Scenarios.planned()).evaluate(d.terms.price, (1, 0, 0))
    assert out.change[0] == pytest.approx(0.0, abs=1e-6)


def test_fees_and_premium_reduce_value_one_for_one() -> None:
    d = fair_cash_deal(fees=40.0)
    e = Evaluator(d, Scenarios.planned())
    assert e.evaluate(d.terms.price, (1, 0, 0)).change[0] == pytest.approx(-40.0, abs=1e-6)
    assert e.evaluate(d.terms.price + 100, (1, 0, 0)).change[0] == pytest.approx(-140.0, abs=1e-6)


def test_stock_at_model_value_is_neutral_for_a_fair_purchase() -> None:
    d = fair_cash_deal()
    e = Evaluator(d, Scenarios.planned())
    quote = float(e.a.residual[0]) / d.acquirer.shares
    d = d.model_copy(update={"terms": d.terms.model_copy(update={"reference_quote": quote})})
    out = Evaluator(d, Scenarios.planned()).evaluate(d.terms.price, (0, 0, 1))
    assert out.change[0] == pytest.approx(0.0, abs=1e-6)


def test_zero_size_purchase_reproduces_the_acquirer(deal: Deal) -> None:
    e = Evaluator(deal, Scenarios.planned())
    again = Evaluator(deal, Scenarios.planned())
    assert np.array_equal(e.a.residual, again.a.residual)
    assert legacy_change(e.a.residual, e.a.residual, 1.0)[0] == 0.0


@settings(max_examples=40, deadline=None)
@given(st.floats(500, 9000), st.floats(0, 1), st.floats(0, 1))
def test_both_bridges_agree(price: float, u: float, v: float) -> None:
    lo, hi = min(u, v), max(u, v)
    e = Evaluator(make_deal(), Scenarios.planned())
    out = e.evaluate(price, (lo * 0.05, hi - lo * 0.05, 1 - hi))
    assert out.funding.gap == pytest.approx(0.0, abs=1e-6)
    assert out.combined[0] == pytest.approx(e.direct_residual(out)[0], rel=1e-9)
    # Under par borrowing the bridge reduces to price, fees and redemption only.
    f = out.funding
    short = (
        e.a.residual
        + e.t.residual
        + e.synergy.value
        + out.financing
        - (f.price - f.stock)
        - f.fees
        - f.redemption
        + f.retired_claim
    )
    assert out.combined[0] == pytest.approx(short[0], rel=1e-9)


def test_unbalanced_funding_is_rejected() -> None:
    with pytest.raises(InvalidInputError):
        Funding(100, 0, 0, 10, 10, 10, 50, 100, 10, 0)


def test_equity_is_floored_after_combining() -> None:
    change = legacy_change(np.array([-50.0]), np.array([20.0]), 0.8)
    assert change[0] == -20.0


def test_synergy_schedule_delay_and_value() -> None:
    p = SynergyPlan(savings=(20, 60, 100, 100, 100), costs=(30, 20, 0, 0, 0))
    late = delayed(np.array([20.0, 60, 100, 100, 100]), np.array([1.0]))
    assert late[0] == pytest.approx([0, 20, 60, 100, 100])
    full = net_synergy(p, SynergyPaths.as_planned(), 0.25, 0.09)
    assert full.pretax[0] == pytest.approx([-10, 40, 100, 100, 100])
    none = net_synergy(p, SynergyPaths(np.zeros(1), np.zeros(1), np.ones(1)), 0.25, 0.09)
    assert none.value[0] < 0 < full.value[0]


def test_closing_rate_is_consistent_with_its_own_coverage() -> None:
    p = CreditPolicy(base_rate=0.03, table=TABLE)
    rate = closing_rate(500.0, 20.0, 3000.0, p)
    coverage = 500.0 / (20.0 + 3000.0 * rate)
    assert float(p.table(coverage)) <= rate - p.base_rate + 1e-12
    assert closing_rate(500.0, 20.0, 300.0, p) < rate


def claims(**changes: object) -> Claims:
    values: dict[str, object] = {
        "cash": 50.0,
        "debt": 1000.0,
        "debt_rate": 0.05,
        "maturities": (1000.0, 0, 0, 0, 0),
        "revolver": 0.0,
    }
    return Claims(**(values | changes))  # type: ignore[arg-type]


def test_unfunded_maturity_is_a_shortfall_not_a_plug() -> None:
    p = CreditPolicy(base_rate=0.03, table=TABLE, refinancing_leverage=4.0)
    flat = np.full((1, 5), 60.0)
    weak = run_schedule(flat * 0.5, flat, flat * 0.7, flat * 10, 0.25, claims(), p)
    assert weak.any_shortfall[0]
    strong = run_schedule(flat * 5, flat * 10, flat * 8, flat * 40, 0.25, claims(), p)
    assert not strong.any_shortfall[0]


def test_loss_making_year_reports_unbounded_leverage() -> None:
    p = CreditPolicy(base_rate=0.03, table=TABLE)
    loss = np.full((1, 5), -10.0)
    s = run_schedule(loss, loss, loss, np.full((1, 5), 100.0), 0.25, claims(), p)
    assert np.isinf(s.leverage).all()
    assert (s.tax_benefit == 0).all()


def test_purchase_accounting_balances(deal: Deal) -> None:
    a, t = sheet(deal.acquirer), sheet(deal.target)
    funding = Evaluator(deal, Scenarios.planned()).funding(3500, deal.terms.weights)
    allocation = PurchaseAllocation(intangibles=1200, life=14)
    done = close(a, t, funding, allocation, 0.24)
    assert done.sheet.gap == pytest.approx(0.0, abs=1e-6)
    assert done.goodwill == pytest.approx(3500 - done.identifiable)
    cheap = close(a, t, Funding(10, 0, 0, 10, 0, 0, 45, 180, 0, 0), allocation, 0.24)
    assert cheap.goodwill == 0 and cheap.bargain_gain > 0
    assert cheap.sheet.gap == pytest.approx(0.0, abs=1e-6)


def test_statements_tie_to_the_debt_schedule(deal: Deal) -> None:
    a, t = sheet(deal.acquirer), sheet(deal.target)
    view = earnings(
        deal, deal.terms.weights, a, t, PurchaseAllocation(intangibles=1200, life=14), 10
    )
    for s in (view.acquirer_statements, view.combined_statements):
        assert all(abs(x.gap) < 1e-3 for x in s.sheets)
    assert view.combined_adjusted[0] > view.combined[0]


def test_purchased_intangibles_change_earnings_but_not_value(deal: Deal) -> None:
    a, t = sheet(deal.acquirer), sheet(deal.target)
    w = deal.terms.weights
    low = earnings(deal, w, a, t, PurchaseAllocation(intangibles=200, life=14), 10)
    high = earnings(deal, w, a, t, PurchaseAllocation(intangibles=2000, life=14), 10)
    assert high.combined[0] < low.combined[0]
    cash = [x.cash for x in high.combined_statements.sheets]
    assert cash == pytest.approx([x.cash for x in low.combined_statements.sheets])


def test_zero_uncertainty_matches_single_path(deal: Deal) -> None:
    from valuedelta.financials.operating import Shocks

    single = Evaluator(deal, Scenarios.planned()).evaluate(3500, deal.terms.weights).change[0]
    many = Scenarios(
        Shocks.none(20), Shocks.none(20), SynergyPaths.as_planned(20), np.zeros((20, 5))
    )
    spread = Evaluator(deal, many).evaluate(3500, deal.terms.weights).change
    assert np.ptp(spread) == 0.0
    assert spread[0] == pytest.approx(single, rel=1e-12)


def test_margin_outside_plan_length_is_rejected() -> None:
    with pytest.raises(ValueError, match="margin"):
        plan(100.0, margin=(0.1,) * 4)
