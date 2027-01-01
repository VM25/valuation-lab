"""Loss statistics on equally weighted paths. Positive numbers are losses."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

import numpy as np
from scipy.stats import norm

from valuedelta.types import Floats, InvalidInputError


@lru_cache
def _width(confidence: float) -> float:
    return float(norm.ppf(0.5 + confidence / 2))


def _threshold(ordered: Floats, level: float) -> float:
    index = int(np.ceil(round(level * ordered.size, 9))) - 1
    return float(ordered[max(index, 0)])


def _tail(ordered: Floats, level: float) -> float:
    worst = ordered[::-1]
    count = round((1 - level) * worst.size, 9)
    whole = int(count)
    total = float(worst[:whole].sum())
    if whole < worst.size:
        total += (count - whole) * float(worst[whole])
    return total / count


def value_at_risk(loss: Floats, level: float = 0.95) -> float:
    """Smallest loss whose cumulative share of paths reaches ``level``."""
    return _threshold(np.sort(loss), level)


def expected_shortfall(loss: Floats, level: float = 0.95) -> float:
    """Average of the worst ``1 - level`` of paths, splitting the boundary path if needed."""
    return tail(loss, level).shortfall


@dataclass(frozen=True)
class Tail:
    threshold: float
    shortfall: float
    low: float
    high: float


def tail(loss: Floats, level: float = 0.95, confidence: float = 0.95) -> Tail:
    """Tail average with a large-sample interval from its influence values."""
    if loss.size == 0 or not 0 < level < 1:
        raise InvalidInputError("tail average needs paths and a level between zero and one")
    ordered = np.sort(loss)
    threshold, center = _threshold(ordered, level), _tail(ordered, level)
    values = np.maximum(loss - threshold, 0.0) / (1 - level)
    spread = float(values.std(ddof=1)) if loss.size > 1 else 0.0
    half = _width(confidence) * spread / np.sqrt(loss.size)
    return Tail(threshold, center, float(center - half), float(center + half))


def mean_interval(values: Floats, confidence: float = 0.95) -> tuple[float, float]:
    half = _width(confidence) * float(values.std(ddof=1)) / np.sqrt(values.size)
    center = float(values.mean())
    return center - half, center + half


def shortfall_interval(
    loss: Floats, level: float = 0.95, confidence: float = 0.95
) -> tuple[float, float]:
    found = tail(loss, level, confidence)
    return found.low, found.high


def wilson(count: int, total: int, confidence: float = 0.95) -> tuple[float, float]:
    """Interval for a probability that stays valid when no events are observed."""
    z = _width(confidence)
    share = count / total
    center = (share + z**2 / (2 * total)) / (1 + z**2 / total)
    spread = share * (1 - share) / total + z**2 / (4 * total**2)
    half = z * float(np.sqrt(spread)) / (1 + z**2 / total)
    return max(center - half, 0.0), min(center + half, 1.0)
