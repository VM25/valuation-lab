"""Parsimonious estimates of volatility, persistence and shared shocks from the sector panel."""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
import pandas as pd
from sklearn.covariance import LedoitWolf

from valuedelta.simulation.panel import MEASURES
from valuedelta.types import Floats, InvalidInputError

PRIOR_SHARE = 0.15
PRIOR_YEARS = 5.0
TRIM = 0.025


@dataclass(frozen=True)
class OperatingModel:
    """Annual deviations from plan: persistent shocks with a common sector component.

    Order of measures: growth, margin, capex, working capital.
    """

    level: Floats
    size_slope: Floats
    size_center: float
    persistence: Floats
    correlation: Floats
    shared: Floats
    size_range: tuple[float, float]
    mean_growth: float
    years: int
    companies: int
    observations: int

    def volatility(self, revenue: float) -> Floats:
        """One-year shock size for a company of this revenue, within the observed size range."""
        size = np.clip(np.log(revenue), *np.log(self.size_range)) - self.size_center
        value: Floats = self.level * np.exp(self.size_slope * size)
        return value

    def common(self) -> Floats:
        root = np.sqrt(self.shared)
        value: Floats = self.correlation * np.outer(root, root)
        return value

    def own(self) -> Floats:
        return nearest_psd(self.correlation - self.common())

    def scaled(self, factor: float) -> OperatingModel:
        return replace(self, level=self.level * factor)


def nearest_psd(matrix: Floats, floor: float = 1e-8) -> Floats:
    """Clip negative eigenvalues while keeping the diagonal."""
    values, vectors = np.linalg.eigh((matrix + matrix.T) / 2)
    fixed = (vectors * np.maximum(values, floor)) @ vectors.T
    scale = np.sqrt(np.diag(matrix) / np.diag(fixed))
    result: Floats = fixed * np.outer(scale, scale)
    return result


def winsorized(values: Floats) -> Floats:
    low, high = np.quantile(values, [TRIM, 1 - TRIM])
    return np.clip(values, low, high)


def _differences(panel: pd.DataFrame, measure: str, gap: int) -> Floats:
    """Changes in a ratio over ``gap`` years for each company."""
    left = panel[["cik", "year", measure]]
    right = left.assign(year=left["year"] + gap)
    both = left.merge(right, on=["cik", "year"], suffixes=("", "_before")).dropna()
    change: Floats = (both[measure] - both[f"{measure}_before"]).to_numpy(float)
    return change


def persistence(panel: pd.DataFrame, measure: str) -> float:
    """Persistence implied by how the spread of changes widens with the horizon.

    For a stationary deviation around a company mean, the variance of a two-year change is
    ``1 + phi`` times that of a one-year change, which avoids the short-panel bias of a
    regression with company effects.
    """
    one = float(np.var(winsorized(_differences(panel, measure, 1))))
    two = float(np.var(winsorized(_differences(panel, measure, 2))))
    three = float(np.var(winsorized(_differences(panel, measure, 3))))
    first = two / one - 1
    grid = np.linspace(0.0, 0.95, 191)
    second = float(grid[np.argmin(np.abs(1 + grid + grid**2 - three / one))])
    return float(np.clip((first + second) / 2, 0.0, 0.9))


def shocks(panel: pd.DataFrame, phi: dict[str, float]) -> pd.DataFrame:
    """One-year deviations from each company's persistent path."""
    d = panel.sort_values(["cik", "year"]).copy()
    for m in MEASURES:
        mean = d.groupby("cik")[m].transform("mean")
        count = d.groupby("cik")[m].transform("count")
        gap = d[m] - mean
        before = gap.groupby(d["cik"]).shift(1)
        linked = d["year"] - d.groupby("cik")["year"].shift(1) == 1
        # Company means use the same few observations, so residuals are scaled back up.
        inflate = np.sqrt(count / (count - 1).where(count > 2))
        d[f"{m}_shock"] = ((gap - phi[m] * before) * inflate).where(linked)
    return d.dropna(subset=[f"{m}_shock" for m in MEASURES])


def estimate(panel: pd.DataFrame) -> OperatingModel:
    if panel["year"].nunique() < 4:
        raise InvalidInputError("at least four fiscal years are needed before the cutoff")
    phi = {m: persistence(panel, m) for m in MEASURES}
    d = shocks(panel, phi)
    size = np.log(d["revenue"].to_numpy(float))
    center = float(np.median(size))
    level, slope = np.empty(len(MEASURES)), np.empty(len(MEASURES))
    standard = np.empty((len(d), len(MEASURES)))
    for k, m in enumerate(MEASURES):
        e = winsorized(d[f"{m}_shock"].to_numpy(float))
        design = np.column_stack([np.ones(len(e)), size - center])
        coefficient = np.linalg.lstsq(design, np.log(np.abs(e) + 1e-4), rcond=None)[0]
        slope[k] = float(np.clip(coefficient[1], -0.3, 0.0))
        scaled = e / np.exp(slope[k] * (size - center))
        level[k] = float(np.std(scaled))
        standard[:, k] = scaled / level[k]
    fit = LedoitWolf().fit(standard).covariance_
    deviation = np.sqrt(np.diag(fit))
    correlation = nearest_psd(fit / np.outer(deviation, deviation))
    shared = shared_variance(standard, d["year"].to_numpy(int))
    low, high = np.quantile(d["revenue"], [0.02, 0.98])
    return OperatingModel(
        level,
        slope,
        center,
        np.array([phi[m] for m in MEASURES]),
        correlation,
        shared,
        (float(low), float(high)),
        float(panel["growth"].median()),
        int(d["year"].nunique()),
        int(d["cik"].nunique()),
        len(d),
    )


def shared_variance(standard: Floats, years: np.ndarray) -> Floats:
    """Share of variance common to the sector in a year, pulled toward a prior.

    Few years are observed, so the prior carries the weight of five of them.
    """
    labels = np.unique(years)
    means = np.array([standard[years == y].mean(axis=0) for y in labels])
    counts = np.array([(years == y).sum() for y in labels])
    keep = counts >= 10
    raw = (means[keep] ** 2 - 1 / counts[keep, None]).mean(axis=0)
    n = keep.sum()
    value: Floats = np.clip(
        (n * np.clip(raw, 0, 0.8) + PRIOR_YEARS * PRIOR_SHARE) / (n + PRIOR_YEARS), 0.0, 0.8
    )
    return value
