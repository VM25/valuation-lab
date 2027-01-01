"""One change at a time to the model or its assumptions, joint stresses, and reverse stress.

Every stress is hypothetical. Sizes were set before any result was seen and are the same for
every case.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field, replace

import numpy as np
from scipy.optimize import brentq

from valuedelta.financials.operating import Shocks
from valuedelta.optimization.search import Mix, Search, break_even
from valuedelta.research.study import BELIEF, Paths, scenarios, seeds
from valuedelta.risk.policy import POLICIES, Assessment
from valuedelta.simulation.calibrate import OperatingModel
from valuedelta.simulation.draw import CreditModel, Mechanisms, SynergyBelief
from valuedelta.transactions.deal import Company, Deal, Evaluator, Scenarios
from valuedelta.transactions.synergy import SynergyPaths
from valuedelta.types import HORIZON, Floats, Status


@dataclass(frozen=True)
class Setting:
    deal: Deal
    model: OperatingModel
    credit: CreditModel
    belief: SynergyBelief = BELIEF
    mechanisms: Mechanisms = field(default_factory=Mechanisms)


Variant = Callable[[Setting], Setting]


def _without(**switches: object) -> Variant:
    def vary(s: Setting) -> Setting:
        return replace(s, mechanisms=s.mechanisms.model_copy(update=switches))

    return vary


def _companies(s: Setting, change: Callable[[Company], Company]) -> Setting:
    update = {"acquirer": change(s.deal.acquirer), "target": change(s.deal.target)}
    return replace(s, deal=s.deal.model_copy(update=update))


def _required_return(points: float) -> Variant:
    def change(c: Company) -> Company:
        return c.model_copy(update={"required_return": c.required_return + points})

    return lambda s: _companies(s, change)


def _long_run_growth(points: float) -> Variant:
    def change(c: Company) -> Company:
        growth = c.plan.terminal_growth + points
        return c.model_copy(update={"plan": c.plan.model_copy(update={"terminal_growth": growth})})

    return lambda s: _companies(s, change)


def _synergy(savings: float = 1.0, costs: float = 1.0) -> Variant:
    def vary(s: Setting) -> Setting:
        plan = s.deal.synergy
        update = {
            "savings": tuple(savings * x for x in plan.savings),
            "revenue_profit": tuple(savings * x for x in plan.revenue_profit),
            "costs": tuple(costs * x for x in plan.costs),
        }
        return replace(
            s, deal=s.deal.model_copy(update={"synergy": plan.model_copy(update=update)})
        )

    return vary


def _credit(**changes: object) -> Variant:
    def vary(s: Setting) -> Setting:
        policy = s.deal.credit.model_copy(update=changes)
        return replace(s, deal=s.deal.model_copy(update={"credit": policy}))

    return vary


def _wider_spreads(points: float) -> Variant:
    def vary(s: Setting) -> Setting:
        policy = s.deal.credit
        table = policy.table.model_copy(
            update={"spread": tuple(x + points for x in policy.table.spread)}
        )
        return _credit(table=table, flat_spread=policy.flat_spread + points)(s)

    return vary


def _volatility(factor: float) -> Variant:
    return lambda s: replace(s, model=s.model.scaled(factor))


def _persistence(points: float) -> Variant:
    def vary(s: Setting) -> Setting:
        moved = np.clip(s.model.persistence + points, 0.0, 0.95)
        return replace(s, model=replace(s.model, persistence=moved))

    return vary


VARIANTS: dict[str, Variant] = {
    # One mechanism removed or added.
    "independent companies": _without(shared=False),
    "independent measures": _without(correlated=False),
    "no persistence": _without(persistent=False),
    "certain operations": _without(uncertain_operations=False),
    "certain synergy": _without(uncertain_synergy=False),
    "certain credit": _without(uncertain_credit=False),
    "fat tails": _without(tail_degrees=5.0),
    "one borrowing rate": _credit(endogenous_spread=False),
    "floating rate on new debt": _credit(floating_new_debt=True),
    "distress cost": _credit(distress_cost=0.05),
    "no interest tax savings": _credit(interest_cap=0.0, long_run_leverage=0.0),
    # Uncertain assumptions.
    "required return -1 point": _required_return(-0.01),
    "required return +1 point": _required_return(0.01),
    "long-run growth -0.5 point": _long_run_growth(-0.005),
    "long-run growth +0.5 point": _long_run_growth(0.005),
    "no synergy": _synergy(0.0, 0.0),
    "half the synergy": _synergy(0.5),
    "synergy +50%": _synergy(1.5),
    "integration cost doubled": _synergy(costs=2.0),
    "volatility -25%": _volatility(0.75),
    "volatility +25%": _volatility(1.25),
    "persistence -0.2": _persistence(-0.2),
    "persistence +0.2": _persistence(0.2),
    "credit spreads +1 point": _wider_spreads(0.01),
    "refinancing only below 4x": _credit(refinancing_leverage=4.0),
}


@dataclass(frozen=True)
class Limit:
    status: Status
    price: float | None
    weights: Mix | None
    binding: str | None


@dataclass(frozen=True)
class Finding:
    """Decision quantities under one setting and the reference policy."""

    reference: float
    planned_change: float
    break_even: float | None
    proposed: Assessment
    spread: float
    """Width of the middle 90% of outcomes as a share of reference equity."""
    own: Limit
    joint: Limit


def examine(setting: Setting, paths: Paths, seed: int, policy: str = "reference") -> Finding:
    d, rule = setting.deal, POLICIES[policy]
    price, own = d.terms.price, d.terms.weights
    planned = Evaluator(d, Scenarios.planned())
    reference = float(planned.a.residual[0])
    drawn = scenarios(
        d,
        setting.model,
        setting.credit,
        paths.search,
        seeds(seed)[0],
        setting.belief,
        setting.mechanisms,
    )
    search = Search(d, drawn, reference, paths.screening)
    low, high = np.quantile(search.full.evaluate(price, own).change, (0.05, 0.95))

    def limit(mix: Mix | None) -> Limit:
        found = search.ceiling(rule, price, mix)
        return Limit(found.status, found.price, found.weights, found.binding)

    return Finding(
        reference=reference,
        planned_change=float(planned.evaluate(price, own).change[0]),
        break_even=break_even(d, own),
        proposed=search.assess(price, own, rule),
        spread=float(high - low) / reference,
        own=limit(own),
        joint=limit(None),
    )


@dataclass(frozen=True)
class Stress:
    growth: tuple[float, ...] = (0.0,) * HORIZON
    margin: tuple[float, ...] = (0.0,) * HORIZON
    realization: float = 1.0
    delay: float = 0.0
    cost: float = 1.0
    spread: tuple[float, ...] = (0.0,) * HORIZON
    refinancing_leverage: float | None = None
    revolver_share: float = 1.0
    sweep: float | None = None


_DOWNTURN: dict[str, tuple[float, ...]] = {
    "growth": (-0.15, -0.05, 0.0, 0.0, 0.0),
    "margin": (-0.03, -0.04, -0.02, -0.01, 0.0),
}
STRESSES = {
    "none": Stress(),
    "operating downturn": Stress(**_DOWNTURN),  # type: ignore[arg-type]
    "closed credit market": Stress(
        spread=(0.03, 0.03, 0.02, 0.0, 0.0), refinancing_leverage=3.0, revolver_share=0.5
    ),
    "late and costly synergy": Stress(realization=0.5, delay=1.5, cost=2.0),
    "slow debt reduction": Stress(sweep=0.25),
    "all together": Stress(
        growth=_DOWNTURN["growth"],
        margin=_DOWNTURN["margin"],
        realization=0.5,
        delay=1.5,
        cost=2.0,
        spread=(0.03, 0.03, 0.02, 0.0, 0.0),
        refinancing_leverage=3.0,
        revolver_share=0.5,
        sweep=0.25,
    ),
}


@dataclass(frozen=True)
class Stressed:
    """Planned case under one stress. ``alone`` figures are the acquirer without the deal."""

    change: float
    alone_value: float
    shortfall: float
    alone_shortfall: float
    peak_leverage: float
    alone_peak_leverage: float
    later_leverage: float
    """Highest year-end leverage from year three, when the policies start to test it."""
    lowest_coverage: float
    alone_lowest_coverage: float


def stressed(deal: Deal, stress: Stress) -> Stressed:
    update: dict[str, object] = {}
    if stress.refinancing_leverage is not None:
        update["refinancing_leverage"] = stress.refinancing_leverage
    if stress.sweep is not None:
        update["sweep"] = stress.sweep

    def lines(c: Company) -> Company:
        return c.model_copy(update={"revolver": stress.revolver_share * c.revolver})

    d = deal.model_copy(
        update={
            "acquirer": lines(deal.acquirer),
            "target": lines(deal.target),
            "credit": deal.credit.model_copy(update=update),
        }
    )
    zero = np.zeros((1, HORIZON))
    shocks = Shocks(np.array([stress.growth]), np.array([stress.margin]), zero, zero)
    synergy = SynergyPaths(
        np.array([stress.realization]), np.array([stress.delay]), np.array([stress.cost])
    )
    e = Evaluator(d, Scenarios(shocks, shocks, synergy, np.array([stress.spread])))
    out = e.evaluate(d.terms.price, d.terms.weights)
    with_deal, alone = out.schedule, e.a.schedule
    return Stressed(
        change=float(out.change[0]),
        alone_value=float(out.acquirer[0]),
        shortfall=float(with_deal.shortfall.max()),
        alone_shortfall=float(alone.shortfall.max()),
        peak_leverage=float(with_deal.leverage.max()),
        alone_peak_leverage=float(alone.leverage.max()),
        later_leverage=float(with_deal.leverage[:, 2:].max()),
        lowest_coverage=float(with_deal.coverage.min()),
        alone_lowest_coverage=float(alone.coverage.min()),
    )


@dataclass(frozen=True)
class Root:
    """Level of one input at which original holders are left unchanged on the planned case.

    At the domain bound the whole searched range is enough; infeasible means none of it is.
    """

    status: Status
    value: float | None
    domain: tuple[float, float]


def _root(change: Callable[[float], float], safe: float, harsh: float) -> Root:
    """Crossing between the end that favors holders and the end that does not."""
    domain = (min(safe, harsh), max(safe, harsh))
    if change(safe) < 0:
        return Root(Status.INFEASIBLE, None, domain)
    if change(harsh) >= 0:
        return Root(Status.DOMAIN_BOUND, None, domain)
    return Root(Status.FEASIBLE, float(brentq(change, safe, harsh, xtol=1e-9)), domain)


def _planned_change(deal: Deal, realization: float = 1.0) -> float:
    calm = Scenarios.planned()
    level: Floats = np.array([realization])
    paths = replace(calm, synergy=replace(calm.synergy, realization=level))
    out = Evaluator(deal, paths).evaluate(deal.terms.price, deal.terms.weights)
    return float(out.change[0])


def required_synergy(deal: Deal) -> Root:
    """Share of the disclosed benefits needed, with the full integration cost still spent."""
    return _root(lambda share: _planned_change(deal, share), safe=3.0, harsh=0.0)


def tolerable_margin_loss(deal: Deal) -> Root:
    """Permanent fall in the target's margin, in points of revenue, that removes the gain."""

    def change(loss: float) -> float:
        plan = deal.target.plan
        margin = tuple(m - loss for m in plan.margin)
        target = deal.target.model_copy(update={"plan": plan.model_copy(update={"margin": margin})})
        return _planned_change(deal.model_copy(update={"target": target}))

    return _root(change, safe=0.0, harsh=max(deal.target.plan.margin))
