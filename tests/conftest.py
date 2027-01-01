from __future__ import annotations

import pytest

from valuedelta.financials.operating import OperatingPlan
from valuedelta.financials.statements import BalanceSheet
from valuedelta.financing.schedule import CreditPolicy, SpreadTable
from valuedelta.transactions.deal import Company, Deal, Terms
from valuedelta.transactions.synergy import SynergyPlan

TABLE = SpreadTable(coverage_floor=(-1e9, 1.5, 3.0, 6.0), spread=(0.08, 0.04, 0.02, 0.01))


def plan(revenue: float, **changes: object) -> OperatingPlan:
    values: dict[str, object] = {
        "revenue_base": revenue,
        "growth": (0.05, 0.05, 0.04, 0.04, 0.03),
        "margin": (0.18, 0.185, 0.19, 0.19, 0.19),
        "depreciation": (0.03,) * 5,
        "capex": (0.035,) * 5,
        "nwc_intensity": 0.15,
        "tax_rate": 0.24,
        "terminal_growth": 0.025,
    }
    return OperatingPlan.model_validate(values | changes)


def company(name: str, revenue: float, shares: float, **changes: object) -> Company:
    values: dict[str, object] = {
        "name": name,
        "plan": plan(revenue),
        "required_return": 0.085,
        "cash": 0.08 * revenue,
        "debt": 0.3 * revenue,
        "debt_rate": 0.045,
        "maturities": (0.0, 0.1 * revenue, 0.0, 0.1 * revenue, 0.0),
        "revolver": 0.1 * revenue,
        "dividends": 0.01 * revenue,
        "shares": shares,
    }
    return Company.model_validate(values | changes)


def make_deal(**changes: object) -> Deal:
    values: dict[str, object] = {
        "deal_id": "fixture",
        "acquirer": company("A", 5000, 180),
        "target": company("T", 1800, 120),
        "synergy": SynergyPlan(savings=(40, 90, 140, 140, 140), costs=(50, 30, 10, 0, 0)),
        "terms": Terms(
            price=3500,
            weights=(0.05, 0.35, 0.60),
            reference_quote=45.0,
            fees=60,
            redemption=300,
            retired_claim=295,
        ),
        "credit": CreditPolicy(base_rate=0.035, table=TABLE),
    }
    return Deal.model_validate(values | changes)


@pytest.fixture
def deal() -> Deal:
    return make_deal()


def sheet(c: Company) -> BalanceSheet:
    r = c.plan.revenue_base
    parts = {
        "cash": c.cash,
        "working_capital": 0.15 * r,
        "fixed_assets": 0.2 * r,
        "goodwill": 0.3 * r,
        "intangibles": 0.1 * r,
        "other": -0.05 * r,
        "debt": c.debt,
        "deferred_tax": 0.02 * r,
    }
    assets = sum(v for k, v in parts.items() if k not in ("debt", "deferred_tax"))
    return BalanceSheet(**parts, equity=assets - parts["debt"] - parts["deferred_tax"])
