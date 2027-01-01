"""One acquisition evaluated against the acquirer staying independent."""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from valuedelta.financials.operating import OperatingPaths, OperatingPlan, Shocks, project
from valuedelta.financing.schedule import (
    Claims,
    CreditPolicy,
    Schedule,
    closing_rate,
    horizon_benefit,
    long_run_benefit,
    run_schedule,
)
from valuedelta.transactions.bridge import Funding, combined_residual, legacy_change
from valuedelta.transactions.synergy import SynergyFlows, SynergyPaths, SynergyPlan, net_synergy
from valuedelta.types import HORIZON, Floats
from valuedelta.valuation.present_value import unlevered_value


class Company(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str
    plan: OperatingPlan
    required_return: float = Field(gt=0, lt=0.3)
    cash: float = Field(ge=0)
    debt: float = Field(ge=0)
    debt_rate: float = Field(ge=0, lt=0.3)
    maturities: tuple[float, ...] = (0.0,) * HORIZON
    revolver: float = 0.0
    other_claims: float = 0.0
    nonoperating: float = 0.0
    dividends: float = 0.0
    shares: float = Field(gt=0)

    def claims(self) -> Claims:
        return Claims(
            self.cash,
            self.debt,
            self.debt_rate,
            self.maturities,
            self.revolver,
            self.other_claims,
            self.nonoperating,
            self.dividends,
        )


class Terms(BaseModel):
    """Transaction terms at the information cutoff."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    price: float = Field(gt=0, description="reference-date total target equity consideration")
    weights: tuple[float, float, float] = Field(description="cash, debt, stock shares of price")
    reference_quote: float = Field(gt=0)
    fees: float = Field(ge=0)
    redemption: float = Field(ge=0, description="target debt redeemed at closing")
    retired_claim: float = Field(ge=0)
    closing_leverage_cap: float = 4.5
    issuance_cap: float = 0.5


class Deal(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    deal_id: str
    acquirer: Company
    target: Company
    synergy: SynergyPlan
    terms: Terms
    credit: CreditPolicy


@dataclass(frozen=True)
class Scenarios:
    acquirer: Shocks
    target: Shocks
    synergy: SynergyPaths
    credit: Floats

    @staticmethod
    def planned() -> Scenarios:
        return Scenarios(
            Shocks.none(), Shocks.none(), SynergyPaths.as_planned(), np.zeros((1, HORIZON))
        )


@dataclass(frozen=True)
class Standalone:
    paths: OperatingPaths
    schedule: Schedule
    operating_value: Floats
    horizon_benefit: Floats
    long_run_benefit: Floats
    residual: Floats


def standalone(company: Company, shocks: Shocks, credit: CreditPolicy, shock: Floats) -> Standalone:
    plan = company.plan
    paths = project(plan, shocks)
    rate = company.required_return
    operating = unlevered_value(paths.fcff, paths.terminal_fcff, rate, plan.terminal_growth)
    schedule = run_schedule(
        paths.fcff,
        paths.ebitda,
        paths.taxable,
        paths.revenue,
        plan.tax_rate,
        company.claims(),
        credit,
        shock,
    )
    near = horizon_benefit(
        schedule, paths.ebitda, rate, max(company.debt_rate, credit.base_rate), credit
    )
    far = long_run_benefit(paths.ebitda, plan.tax_rate, plan.terminal_growth, rate, credit)
    net = company.cash + company.nonoperating - company.debt - company.other_claims
    return Standalone(paths, schedule, operating, near, far, operating + near + far + net)


@dataclass(frozen=True)
class Outcome:
    """Candidate result on each path, before summary statistics."""

    funding: Funding
    change: Floats
    combined: Floats
    acquirer: Floats
    financing: Floats
    schedule: Schedule
    new_rate: float


class Evaluator:
    """Holds the scenario values that do not depend on price or funding."""

    def __init__(self, deal: Deal, scenarios: Scenarios) -> None:
        self.deal = deal
        self.scenarios = scenarios
        self.a = standalone(deal.acquirer, scenarios.acquirer, deal.credit, scenarios.credit)
        self.t = standalone(deal.target, scenarios.target, deal.credit, scenarios.credit)
        tax = deal.target.plan.tax_rate
        self.synergy: SynergyFlows = net_synergy(
            deal.synergy, scenarios.synergy, tax, deal.target.required_return
        )
        cut = slice(None), slice(0, HORIZON)
        flows = self.synergy
        self.fcff = self.a.paths.fcff[cut] + self.t.paths.fcff[cut] + flows.after_tax
        self.ebitda = self.a.paths.ebitda[cut] + self.t.paths.ebitda[cut] + flows.pretax
        self.taxable = self.a.paths.taxable[cut] + self.t.paths.taxable[cut] + flows.pretax
        self.revenue = self.a.paths.revenue[cut] + self.t.paths.revenue[cut]
        weight_a = float(np.mean(self.a.paths.taxable[:, 0]))
        weight_t = float(np.mean(self.t.paths.taxable[:, 0]))
        total = max(weight_a, 0.0) + max(weight_t, 0.0)
        share = max(weight_a, 0.0) / total if total > 0 else 0.5
        self.tax_rate = share * deal.acquirer.plan.tax_rate + (1 - share) * tax
        planned = Scenarios.planned()
        plan_a = project(deal.acquirer.plan, planned.acquirer)
        plan_t = project(deal.target.plan, planned.target)
        self.plan_ebit = float(plan_a.taxable[0, 0] + plan_t.taxable[0, 0])
        self.plan_ebitda = float(plan_a.ebitda[0, 0] + plan_t.ebitda[0, 0])

    @property
    def spare_cash(self) -> float:
        """Acquirer cash above its own operating minimum."""
        a = self.deal.acquirer
        return max(a.cash - self.deal.credit.minimum_cash_share * a.plan.revenue_base, 0.0)

    def funding(self, price: float, weights: tuple[float, float, float]) -> Funding:
        """Closing sources and uses. Fees and redemptions use spare cash, then borrowing."""
        t = self.deal.terms
        cash, debt, stock = (w * price for w in weights)
        extra = t.fees + t.redemption
        from_cash = min(extra, max(self.spare_cash - cash, 0.0))
        debt += extra - from_cash
        return Funding(
            price=price,
            fees=t.fees,
            redemption=t.redemption,
            cash=cash + from_cash,
            debt=debt,
            stock=stock,
            reference_quote=t.reference_quote,
            acquirer_shares=self.deal.acquirer.shares,
            debt_fair_value=debt,
            retired_claim=t.retired_claim,
        )

    def limits(self, f: Funding) -> dict[str, float]:
        """Slack in each closing condition; negative means the structure cannot be funded."""
        d = self.deal
        legacy = d.acquirer.debt + d.target.debt - f.retired_claim
        cash = d.acquirer.cash + d.target.cash - f.cash
        leverage = (legacy + f.debt - cash) / self.plan_ebitda
        return {
            "cash": self.spare_cash - f.cash,
            "debt": d.terms.closing_leverage_cap - leverage,
            "issuance": d.terms.issuance_cap - f.new_shares / f.acquirer_shares,
        }

    def evaluate(self, price: float, weights: tuple[float, float, float]) -> Outcome:
        d, f = self.deal, self.funding(price, weights)
        legacy_debt = d.acquirer.debt + d.target.debt - f.retired_claim
        interest = d.acquirer.debt * d.acquirer.debt_rate
        interest += (d.target.debt - f.retired_claim) * d.target.debt_rate
        rate = closing_rate(self.plan_ebit, interest, f.debt, d.credit)
        keep = 1.0 - (f.retired_claim / d.target.debt if d.target.debt > 0 else 0.0)
        maturities = tuple(
            a + keep * t for a, t in zip(d.acquirer.maturities, d.target.maturities, strict=True)
        )
        per_share = d.acquirer.dividends / d.acquirer.shares
        claims = Claims(
            cash=d.acquirer.cash + d.target.cash - f.cash,
            debt=legacy_debt,
            debt_rate=interest / legacy_debt if legacy_debt > 0 else 0.0,
            maturities=maturities,
            revolver=d.acquirer.revolver,
            dividends=per_share * (d.acquirer.shares + f.new_shares),
            new_debt=f.debt,
            new_rate=rate,
        )
        schedule = run_schedule(
            self.fcff,
            self.ebitda,
            self.taxable,
            self.revenue,
            self.tax_rate,
            claims,
            d.credit,
            self.scenarios.credit,
        )
        near = horizon_benefit(
            schedule,
            self.ebitda,
            d.acquirer.required_return,
            max(claims.debt_rate, rate if f.debt > 0 else 0.0, d.credit.base_rate),
            d.credit,
        )
        financing = near - self.a.horizon_benefit - self.t.horizon_benefit
        combined = combined_residual(
            self.a.residual, self.t.residual, self.synergy.value, financing, f
        )
        change = legacy_change(combined, self.a.residual, f.legacy_fraction)
        return Outcome(f, change, combined, self.a.residual, financing, schedule, rate)

    def direct_residual(self, outcome: Outcome) -> Floats:
        """Combined residual rebuilt from operating values and closing claims."""
        d, f = self.deal, outcome.funding
        operating = self.a.operating_value + self.t.operating_value + self.synergy.value
        near = outcome.financing + self.a.horizon_benefit + self.t.horizon_benefit
        benefit = near + self.a.long_run_benefit + self.t.long_run_benefit
        cash = d.acquirer.cash + d.target.cash - f.cash
        cash += d.acquirer.nonoperating + d.target.nonoperating
        debt = d.acquirer.debt + d.target.debt - f.retired_claim + f.debt_fair_value
        other = d.acquirer.other_claims + d.target.other_claims
        value: Floats = operating + benefit + cash - debt - other
        return value


def with_terms(deal: Deal, **changes: object) -> Deal:
    return deal.model_copy(update={"terms": deal.terms.model_copy(update=changes)})


def scaled(outcome: Outcome, reference: float) -> Outcome:
    return replace(outcome, change=outcome.change / reference)
