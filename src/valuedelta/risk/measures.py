"""Loss statistics on equally weighted paths. Positive numbers are losses."""

from __future__ import annotations

import numpy as np
from scipy.stats import norm

from valuedelta.types import Floats, InvalidInputError


def value_at_risk(loss: Floats, level: float = 0.95) -> float:
    """Smallest loss whose cumulative share of paths reaches ``level``."""
    ordered = np.sort(loss)
    index = int(np.ceil(round(level * ordered.size, 9))) - 1
    return float(ordered[max(index, 0)])


def expected_shortfall(loss: Floats, level: float = 0.95) -> float:
    """Average of the worst ``1 - level`` of paths, splitting the boundary path if needed."""
    if loss.size == 0 or not 0 < level < 1:
        raise InvalidInputError("tail average needs paths and a level between zero and one")
    ordered = np.sort(loss)[::-1]
    count = round((1 - level) * ordered.size, 9)
    whole = int(count)
    total = float(ordered[:whole].sum())
    if whole < ordered.size:
        total += (count - whole) * float(ordered[whole])
    return total / count


def mean_interval(values: Floats, confidence: float = 0.95) -> tuple[float, float]:
    z = float(norm.ppf(0.5 + confidence / 2))
    half = z * float(values.std(ddof=1)) / np.sqrt(values.size)
    return float(values.mean()) - half, float(values.mean()) + half


def shortfall_interval(
    loss: Floats, level: float = 0.95, confidence: float = 0.95
) -> tuple[float, float]:
    """Large-sample interval for the tail average from its influence values."""
    threshold = value_at_risk(loss, level)
    values = np.maximum(loss - threshold, 0.0) / (1 - level)
    z = float(norm.ppf(0.5 + confidence / 2))
    half = z * float(values.std(ddof=1)) / np.sqrt(loss.size)
    center = expected_shortfall(loss, level)
    return center - half, center + half


def wilson(count: int, total: int, confidence: float = 0.95) -> tuple[float, float]:
    """Interval for a probability that stays valid when no events are observed."""
    z = float(norm.ppf(0.5 + confidence / 2))
    share = count / total
    center = (share + z**2 / (2 * total)) / (1 + z**2 / total)
    spread = share * (1 - share) / total + z**2 / (4 * total**2)
    half = z * float(np.sqrt(spread)) / (1 + z**2 / total)
    return max(center - half, 0.0), min(center + half, 1.0)
