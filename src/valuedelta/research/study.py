"""Settings and runner shared by every case."""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass, fields, is_dataclass
from enum import Enum

import numpy as np
from pydantic import BaseModel

from valuedelta.data.case import Case
from valuedelta.research.comparison import Comparison, compare
from valuedelta.risk.policy import POLICIES
from valuedelta.simulation.calibrate import OperatingModel
from valuedelta.simulation.draw import (
    CreditModel,
    Mechanisms,
    Range,
    SynergyBelief,
    draw,
)
from valuedelta.transactions.deal import Deal, Scenarios
from valuedelta.valuation.market_view import market_consistent

SEED = 20261231

# Judged ranges around the disclosed synergy plan, not observed frequencies.
BELIEF = SynergyBelief(
    realization=Range(low=0.4, mode=0.95, high=1.2),
    delay=Range(low=0.0, mode=0.25, high=1.5),
    cost=Range(low=0.8, mode=1.0, high=2.0),
    link=0.3,
)


@dataclass(frozen=True)
class Paths:
    search: int = 50_000
    check: int = 100_000
    screening: int = 5_000


def scenarios(
    deal: Deal,
    model: OperatingModel,
    credit: CreditModel,
    paths: int,
    seed: int,
    belief: SynergyBelief = BELIEF,
    mechanisms: Mechanisms | None = None,
) -> Scenarios:
    a, t = deal.acquirer.plan.revenue_base, deal.target.plan.revenue_base
    return draw(model, a, t, credit, belief, paths, seed, mechanisms)


def seeds(seed: int) -> tuple[int, int]:
    """Separate streams for choosing a candidate and for checking it."""
    first, second = np.random.SeedSequence(seed).generate_state(2, np.uint64)
    return int(first), int(second)


def views(case: Case) -> dict[str, Deal]:
    """The base view, and the market-consistent one where both unaffected quotes are filed."""
    record = case.record
    found = {"base": case.deal}
    if record.target_quote is not None:
        market = market_consistent(case.deal, record.consideration.quote, record.target_quote)
        if market is not None:
            found["market"] = market
    return found


def run_view(
    deal: Deal,
    model: OperatingModel,
    credit: CreditModel,
    paths: Paths,
    seed: int = SEED,
    belief: SynergyBelief = BELIEF,
    mechanisms: Mechanisms | None = None,
) -> Comparison:
    first, second = seeds(seed)
    return compare(
        deal,
        scenarios(deal, model, credit, paths.search, first, belief, mechanisms),
        scenarios(deal, model, credit, paths.check, second, belief, mechanisms),
        POLICIES,
        paths.screening,
    )


def plain(value: object) -> object:
    """Nested results as JSON types. A missing number is an error, not a blank."""
    if value is None or (isinstance(value, bool | str) and not isinstance(value, Enum)):
        return value
    if isinstance(value, Enum):
        return plain(value.value)
    if isinstance(value, np.ndarray | np.generic):
        return plain(value.tolist())
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if math.isnan(value):
            raise ValueError("result is not a number")
        return value if math.isfinite(value) else "unbounded" if value > 0 else "-unbounded"
    if isinstance(value, BaseModel):
        return plain(value.model_dump())
    if is_dataclass(value):
        return {f.name: plain(getattr(value, f.name)) for f in fields(value)}
    if isinstance(value, Mapping):
        return {str(k): plain(v) for k, v in value.items()}
    if isinstance(value, list | tuple):
        return [plain(v) for v in value]
    raise TypeError(f"cannot store {type(value).__name__}")
