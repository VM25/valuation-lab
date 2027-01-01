"""Scenario draws shared by the no-deal case and every price and funding candidate."""

from __future__ import annotations

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator
from scipy.special import ndtr
from scipy.stats import beta

from valuedelta.financials.operating import Shocks
from valuedelta.simulation.calibrate import OperatingModel, nearest_psd
from valuedelta.simulation.panel import MEASURES
from valuedelta.transactions.deal import Scenarios
from valuedelta.transactions.synergy import SynergyPaths
from valuedelta.types import HORIZON, Floats, InvalidInputError

SIZE = len(MEASURES)


class Range(BaseModel):
    """Judged low, most likely and high values, turned into a smooth bounded distribution."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    low: float
    mode: float
    high: float

    @model_validator(mode="after")
    def _ordered(self) -> Range:
        if not self.low <= self.mode <= self.high:
            raise InvalidInputError("range must be ordered low, mode, high")
        return self

    def quantile(self, probability: Floats) -> Floats:
        width = self.high - self.low
        if width <= 0:
            return np.full(probability.shape, self.mode)
        a = 1 + 4 * (self.mode - self.low) / width
        b = 1 + 4 * (self.high - self.mode) / width
        value: Floats = self.low + width * beta.ppf(probability, a, b)
        return value


class SynergyBelief(BaseModel):
    """Conditional ranges for benefits. They are assumptions, not observed frequencies."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    realization: Range
    delay: Range
    cost: Range
    link: float = Field(ge=0, lt=1, description="dependence of each item on sector conditions")


class CreditModel(BaseModel):
    """Yearly movement in market credit spreads around the level at the cutoff."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    volatility: float = Field(ge=0, lt=0.05)
    persistence: float = Field(ge=0, lt=1)
    link: float = Field(gt=-1, lt=1, description="correlation with sector conditions")


class Mechanisms(BaseModel):
    """Switches that remove one source of risk at a time."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    shared: bool = True
    correlated: bool = True
    persistent: bool = True
    uncertain_operations: bool = True
    uncertain_synergy: bool = True
    uncertain_credit: bool = True
    tail_degrees: float | None = Field(default=None, gt=2)


def _root(matrix: Floats) -> Floats:
    values, vectors = np.linalg.eigh(matrix)
    root: Floats = vectors * np.sqrt(np.maximum(values, 0.0))
    return root


def _accumulate(innovation: Floats, persistence: Floats) -> Floats:
    path = innovation.copy()
    for year in range(1, HORIZON):
        path[:, year] += persistence * path[:, year - 1]
    return path


def draw(
    model: OperatingModel,
    acquirer_revenue: float,
    target_revenue: float,
    credit: CreditModel,
    synergy: SynergyBelief,
    paths: int,
    seed: int,
    mechanisms: Mechanisms | None = None,
) -> Scenarios:
    """Each source has its own stream, so removing one leaves the others unchanged."""
    m = mechanisms or Mechanisms()
    streams = [np.random.default_rng(s) for s in np.random.SeedSequence(seed).spawn(7)]
    shape = (paths, HORIZON, SIZE)
    sector, own_a, own_t = (g.standard_normal(shape) for g in streams[:3])
    credit_noise = streams[3].standard_normal((paths, HORIZON))
    synergy_noise = streams[4].standard_normal((paths, 3))
    if m.tail_degrees is not None:
        chi = streams[5].chisquare(m.tail_degrees, (paths, HORIZON, 1))
        stretch = np.sqrt((m.tail_degrees - 2) / chi)
        sector, own_a, own_t = sector * stretch, own_a * stretch, own_t * stretch

    joint = model.correlation if m.correlated else np.eye(SIZE)
    weight = np.sqrt(model.shared)
    common = joint * np.outer(weight, weight)
    rest = nearest_psd(joint - common)
    sector_a = sector @ _root(common).T
    # Without a shared component the target receives an independent copy of equal size.
    other = sector if m.shared else streams[6].standard_normal(shape)
    sector_t = other @ _root(common).T
    root = _root(rest).T
    phi = model.persistence if m.persistent else np.zeros(SIZE)
    on = 1.0 if m.uncertain_operations else 0.0

    def company(shared: Floats, own: Floats, revenue: float) -> Shocks:
        z = _accumulate((shared + own @ root) * model.volatility(revenue) * on, phi)
        return Shocks(z[..., 0], z[..., 1], z[..., 2], z[..., 3], float(phi[1]))

    conditions = sector_a[:, :, :2] / weight[:2]
    index = conditions.sum(axis=2) / np.sqrt(2 * (1 + joint[0, 1]))
    move = credit.link * index + np.sqrt(1 - credit.link**2) * credit_noise
    size = credit.volatility if m.uncertain_credit else 0.0
    spread = _accumulate(size * move, np.asarray(credit.persistence))

    outlook = index.sum(axis=1) / np.sqrt(HORIZON)
    signs = np.array([1.0, -1.0, -1.0])
    score = synergy.link * outlook[:, None] * signs
    score = score + np.sqrt(1 - synergy.link**2) * synergy_noise
    level: Floats = ndtr(score)
    if m.uncertain_synergy:
        benefits = SynergyPaths(
            synergy.realization.quantile(level[:, 0]),
            synergy.delay.quantile(level[:, 1]),
            synergy.cost.quantile(level[:, 2]),
        )
    else:
        # Held at their average so that only the dispersion is removed.
        mean = [
            (r.low + 4 * r.mode + r.high) / 6
            for r in (synergy.realization, synergy.delay, synergy.cost)
        ]
        benefits = SynergyPaths(*(np.full(paths, x) for x in mean))
    return Scenarios(
        company(sector_a, own_a, acquirer_revenue),
        company(sector_t, own_t, target_revenue),
        benefits,
        spread,
    )
