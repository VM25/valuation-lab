"""Illustrative acceptance policies. They are assumptions, not any company's own limits."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from valuedelta.risk.measures import (
    expected_shortfall,
    mean_interval,
    shortfall_interval,
    value_at_risk,
    wilson,
)
from valuedelta.transactions.deal import Outcome
from valuedelta.types import Status


class RiskPolicy(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str
    loss_probability: float = Field(gt=0, lt=1)
    tail_loss: float = Field(gt=0, description="share of acquirer reference equity")
    shortfall_probability: float = Field(gt=0, lt=1)
    leverage_probability: float = Field(gt=0, lt=1)
    coverage_probability: float = Field(gt=0, lt=1)
    leverage_limit: float = 4.5
    leverage_from: int = Field(default=3, description="first year-end tested")
    coverage_limit: float = 3.0


def _policy(name: str, loss: float, tail: float, liquidity: float, credit: float) -> RiskPolicy:
    return RiskPolicy(
        name=name,
        loss_probability=loss,
        tail_loss=tail,
        shortfall_probability=liquidity,
        leverage_probability=credit,
        coverage_probability=credit,
    )


POLICIES = {
    "restrictive": _policy("restrictive", 0.10, 0.05, 0.01, 0.05),
    "reference": _policy("reference", 0.20, 0.10, 0.05, 0.10),
    "permissive": _policy("permissive", 0.30, 0.15, 0.10, 0.15),
}


@dataclass(frozen=True)
class Check:
    """One condition with its estimate, sampling interval and limit in the same unit."""

    name: str
    value: float
    low: float
    high: float
    limit: float

    @property
    def slack(self) -> float:
        """Distance to the limit as a share of the limit; negative means it is exceeded."""
        return (self.limit - self.value) / self.limit if self.limit else -self.value

    @property
    def status(self) -> Status:
        if self.high <= self.limit:
            return Status.FEASIBLE
        return Status.INFEASIBLE if self.low > self.limit else Status.INDETERMINATE


@dataclass(frozen=True)
class Assessment:
    mean: float
    """Average change in original holders' value, USD millions."""
    mean_low: float
    mean_high: float
    probability_of_loss: float
    tail_loss: float
    """Average loss in the worst 5% of paths as a share of reference equity."""
    loss_threshold: float
    checks: tuple[Check, ...]
    closing: dict[str, float]
    paths: int

    @property
    def status(self) -> Status:
        if min(self.closing.values()) < -1e-9:
            return Status.INFEASIBLE
        found = {c.status for c in self.checks}
        for status in (Status.INFEASIBLE, Status.INDETERMINATE):
            if status in found:
                return status
        return Status.FEASIBLE

    @property
    def binding(self) -> str:
        """Condition with the least room."""
        broken = [k for k, v in self.closing.items() if v < -1e-9]
        if broken:
            return broken[0]
        return min(self.checks, key=lambda c: c.slack).name


@dataclass(frozen=True)
class Measures:
    """Estimates that do not depend on how much risk a policy accepts."""

    mean: float
    interval: tuple[float, float]
    loss_count: int
    shortfall_count: int
    leverage_count: int
    coverage_count: int
    tail_loss: float
    tail_interval: tuple[float, float]
    loss_threshold: float
    reference: float
    paths: int


def measure(outcome: Outcome, reference: float, policy: RiskPolicy) -> Measures:
    """Only the debt tests of the policy are used: their limits and first year."""
    change = outcome.change
    loss = -change / reference
    s = outcome.schedule
    late = s.leverage[:, policy.leverage_from - 1 :]
    return Measures(
        mean=float(change.mean()),
        interval=mean_interval(change),
        loss_count=int(np.count_nonzero(change < 0)),
        shortfall_count=int(np.count_nonzero(s.any_shortfall)),
        leverage_count=int(np.count_nonzero((late > policy.leverage_limit).any(axis=1))),
        coverage_count=int(np.count_nonzero((s.coverage < policy.coverage_limit).any(axis=1))),
        tail_loss=expected_shortfall(loss),
        tail_interval=shortfall_interval(loss),
        loss_threshold=value_at_risk(loss),
        reference=reference,
        paths=change.size,
    )


def judge(m: Measures, closing: dict[str, float], policy: RiskPolicy) -> Assessment:
    low, high = m.interval
    events = {
        "probability of loss": (m.loss_count, policy.loss_probability),
        "liquidity": (m.shortfall_count, policy.shortfall_probability),
        "leverage": (m.leverage_count, policy.leverage_probability),
        "coverage": (m.coverage_count, policy.coverage_probability),
    }
    checks = [
        # Expressed as an average loss so that every check shares one direction.
        Check("average value", -low / m.reference, -high / m.reference, -low / m.reference, 0.0),
        Check("downside loss", m.tail_loss, *m.tail_interval, policy.tail_loss),
    ]
    for name, (count, limit) in events.items():
        checks.append(Check(name, count / m.paths, *wilson(count, m.paths), limit))
    return Assessment(
        mean=m.mean,
        mean_low=low,
        mean_high=high,
        probability_of_loss=m.loss_count / m.paths,
        tail_loss=m.tail_loss,
        loss_threshold=m.loss_threshold,
        checks=tuple(checks),
        closing=closing,
        paths=m.paths,
    )


def assess(
    outcome: Outcome, closing: dict[str, float], reference: float, policy: RiskPolicy
) -> Assessment:
    return judge(measure(outcome, reference, policy), closing, policy)
