"""One case under four views: as planned, with uncertainty, best value, and risk limited.

Mixes and prices are chosen on one set of paths and then judged, unchanged, on another.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

import numpy as np

from valuedelta.optimization.search import Ceiling, Choice, Mix, Search, break_even
from valuedelta.risk.measures import expected_shortfall, mean_interval, value_at_risk
from valuedelta.risk.policy import Assessment, RiskPolicy, assess
from valuedelta.transactions.deal import Deal, Evaluator, Scenarios
from valuedelta.types import Floats, InvalidInputError, Status

QUANTILES = (0.05, 0.25, 0.5, 0.75, 0.95)


@dataclass(frozen=True)
class Effect:
    """Difference between two candidates on the same paths, with 95% sampling intervals.

    Values are USD millions. Tail loss is a share of reference equity.
    """

    mean: float
    mean_low: float
    mean_high: float
    loss_probability: float
    loss_probability_low: float
    loss_probability_high: float
    tail_loss: float
    tail_low: float
    tail_high: float


@dataclass(frozen=True)
class Candidate:
    price: float
    weights: Mix
    search: dict[str, Assessment]
    check: dict[str, Assessment]
    quantiles: tuple[float, ...]


@dataclass(frozen=True)
class Limited:
    """Best mix under one policy. Without an accepted mix, only the closest one is reported."""

    status: Status
    candidate: Candidate | None
    closest: Candidate | None
    binding: str | None
    against_best_value: Effect | None
    against_proposed: Effect | None


@dataclass(frozen=True)
class PriceLimit:
    ceiling: Ceiling
    gap: float | None
    """Actual price less the ceiling, as a share of the actual price."""
    check: Assessment | None


@dataclass(frozen=True)
class PricePair:
    own: PriceLimit
    joint: PriceLimit


@dataclass(frozen=True)
class Comparison:
    price: float
    reference: float
    planned_change: float
    break_even: float | None
    break_even_gap: float | None
    proposed: Candidate
    best_value: Candidate | None
    best_value_effect: Effect | None
    limited: dict[str, Limited]
    ceilings: dict[str, PricePair]


def effect(new: Floats, old: Floats, reference: float) -> Effect:
    if new.shape != old.shape:
        raise InvalidInputError("a paired difference needs the same paths for both candidates")
    low, high = mean_interval(new - old)
    event = (new < 0).astype(float) - (old < 0).astype(float)
    event_low, event_high = mean_interval(event)

    def excess(change: Floats) -> Floats:
        loss = -change / reference
        value: Floats = np.maximum(loss - value_at_risk(loss), 0.0) / 0.05
        return value

    tail = expected_shortfall(-new / reference) - expected_shortfall(-old / reference)
    influence = excess(new) - excess(old)
    tail_low, tail_high = mean_interval(influence)
    half = (tail_high - tail_low) / 2
    return Effect(
        float((new - old).mean()),
        low,
        high,
        float(event.mean()),
        event_low,
        event_high,
        tail,
        tail - half,
        tail + half,
    )


def _same_paths(a: Scenarios, b: Scenarios) -> bool:
    x, y = a.acquirer.growth, b.acquirer.growth
    return bool(np.ptp(x) > 0) and np.array_equal(x, y)


def compare(
    deal: Deal,
    search_paths: Scenarios,
    check_paths: Scenarios,
    policies: Mapping[str, RiskPolicy],
    screening: int = 5000,
) -> Comparison:
    if _same_paths(search_paths, check_paths):
        raise InvalidInputError("the check needs paths that were not used in the search")
    planned = Evaluator(deal, Scenarios.planned())
    reference = float(planned.a.residual[0])
    price, own = deal.terms.price, deal.terms.weights
    search = Search(deal, search_paths, reference, screening)
    other = Evaluator(deal, check_paths)

    def change(mix: Mix) -> Floats:
        return other.evaluate(price, mix).change

    def judge(at: float, mix: Mix, policy: RiskPolicy) -> Assessment:
        out = other.evaluate(at, mix)
        return assess(out, other.limits(out.funding), reference, policy)

    def candidate(mix: Mix) -> Candidate:
        spread = np.quantile(change(mix), QUANTILES)
        return Candidate(
            price,
            mix,
            {k: search.assess(price, mix, p) for k, p in policies.items()},
            {k: judge(price, mix, p) for k, p in policies.items()},
            tuple(float(q) for q in spread),
        )

    def versus(mix: Mix, base: Mix | None) -> Effect | None:
        return None if base is None else effect(change(mix), change(base), reference)

    free = search.allocate(price, None).weights

    def limited(policy: RiskPolicy) -> Limited:
        found: Choice = search.allocate(price, policy)
        mix = found.weights or found.nearest
        return Limited(
            found.status,
            candidate(found.weights) if found.weights else None,
            candidate(found.nearest) if found.nearest else None,
            found.binding,
            versus(mix, free) if mix else None,
            versus(mix, own) if mix else None,
        )

    def limit(policy: RiskPolicy, mix: Mix | None) -> PriceLimit:
        found = search.ceiling(policy, price, mix)
        if found.price is None or found.weights is None:
            return PriceLimit(found, None, None)
        return PriceLimit(
            found, (price - found.price) / price, judge(found.price, found.weights, policy)
        )

    even = break_even(deal, own)
    return Comparison(
        price=price,
        reference=reference,
        planned_change=float(planned.evaluate(price, own).change[0]),
        break_even=even,
        break_even_gap=None if even is None or np.isinf(even) else (price - even) / price,
        proposed=candidate(own),
        best_value=candidate(free) if free else None,
        best_value_effect=versus(free, own) if free else None,
        limited={k: limited(p) for k, p in policies.items()},
        ceilings={k: PricePair(limit(p, own), limit(p, None)) for k, p in policies.items()},
    )
