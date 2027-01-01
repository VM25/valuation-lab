"""Funding mix and price search on common scenario paths.

Conditions on probabilities are neither smooth nor convex, so the search enumerates mixes,
refines around the best ones, and reports its resolution instead of claiming an optimum.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.optimize import brentq

from valuedelta.financials.operating import Shocks
from valuedelta.risk.policy import Assessment, Measures, RiskPolicy, judge, measure
from valuedelta.transactions.deal import Deal, Evaluator, Scenarios
from valuedelta.transactions.synergy import SynergyPaths
from valuedelta.types import Floats, Status

Mix = tuple[float, float, float]
COARSE = 0.05
FINE = 0.01
RESOLUTION = 0.005
DOMAIN = (0.3, 2.5)


def allocations(step: float, cash_limit: float = 1.0) -> Floats:
    """Cash, debt and stock shares of the price, always including the cash limit itself."""
    top = float(np.clip(cash_limit, 0.0, 1.0))
    cash = np.append(np.arange(0.0, top, step), top)
    rows = []
    for c in np.unique(np.round(cash, 9)):
        split = np.append(np.arange(0.0, 1.0 - c, step), 1.0 - c)
        for debt in np.unique(np.round(split, 9)):
            rows.append((c, debt, max(1.0 - c - debt, 0.0)))
    return np.asarray(rows)


def around(center: Mix, width: float, step: float, cash_limit: float) -> list[Mix]:
    """Finer mixes near one candidate."""
    offsets = np.arange(-width, width + step / 2, step)
    found: list[Mix] = []
    for dc in offsets:
        cash = float(np.clip(center[0] + dc, 0.0, min(cash_limit, 1.0)))
        for dd in offsets:
            debt = float(np.clip(center[1] + dd, 0.0, 1.0 - cash))
            found.append((cash, debt, max(1.0 - cash - debt, 0.0)))
    return list(dict.fromkeys((round(a, 9), round(b, 9), round(c, 9)) for a, b, c in found))


def head(s: Scenarios, n: int) -> Scenarios:
    def cut(x: Shocks) -> Shocks:
        return Shocks(x.growth[:n], x.margin[:n], x.capex[:n], x.nwc[:n], x.margin_persistence)

    y = s.synergy
    synergy = SynergyPaths(y.realization[:n], y.delay[:n], y.cost_multiple[:n])
    return Scenarios(cut(s.acquirer), cut(s.target), synergy, s.credit[:n])


@dataclass(frozen=True)
class Choice:
    price: float
    status: Status
    weights: Mix | None
    assessment: Assessment | None
    tested: int
    accepted: int
    nearest: Mix | None = None
    """Mix that came closest when none was accepted."""
    binding: str | None = None


@dataclass(frozen=True)
class Ceiling:
    status: Status
    price: float | None
    weights: Mix | None
    assessment: Assessment | None
    next_rejected: float | None
    uncertain_to: float | None
    """Highest price that could not be clearly rejected at this number of paths."""
    resolution: float
    domain: tuple[float, float]
    disconnected: bool
    binding: str | None


class Search:
    def __init__(
        self, deal: Deal, scenarios: Scenarios, reference: float, screening: int = 5000
    ) -> None:
        self.reference = reference
        self.full = Evaluator(deal, scenarios)
        self.quick = Evaluator(deal, head(scenarios, screening))
        self._known: dict[tuple[object, ...], tuple[Measures, dict[str, float]]] = {}

    def assess(self, price: float, mix: Mix, policy: RiskPolicy, quick: bool = False) -> Assessment:
        """Each candidate is simulated once and then held against any number of policies."""
        tests = (policy.leverage_limit, policy.leverage_from, policy.coverage_limit)
        key = (price, mix, quick, tests)
        if key not in self._known:
            evaluator = self.quick if quick else self.full
            out = evaluator.evaluate(price, mix)
            self._known[key] = (
                measure(out, self.reference, policy),
                evaluator.limits(out.funding),
            )
        measures, closing = self._known[key]
        return judge(measures, closing, policy)

    def fundable(self, price: float, mixes: list[Mix]) -> list[Mix]:
        e = self.full
        return [m for m in mixes if min(e.limits(e.funding(price, m)).values()) >= -1e-9]

    def _score(self, a: Assessment, limited: bool) -> tuple[int, float]:
        """Order by acceptance, then average value, or by room when not accepted."""
        if not limited:
            return (2, a.mean)
        rank = {Status.FEASIBLE: 2, Status.INDETERMINATE: 1}.get(a.status, 0)
        room = min(c.slack for c in a.checks)
        return (rank, a.mean if rank == 2 else room)

    def _mixes(self, price: float) -> list[Mix]:
        limit = self.full.spare_cash / price
        return [(float(a), float(b), float(c)) for a, b, c in allocations(COARSE, limit)]

    def allocate(
        self, price: float, policy: RiskPolicy | None, mixes: list[Mix] | None = None
    ) -> Choice:
        """Highest average value among mixes that can be funded and meet the policy."""
        limited = policy is not None
        rule = policy or NO_POLICY
        fixed = mixes is not None
        start = self.fundable(price, mixes if mixes is not None else self._mixes(price))
        if not start:
            return Choice(price, Status.INFEASIBLE, None, None, 0, 0, binding="funding")
        seen: dict[Mix, Assessment] = {}

        def run(batch: list[Mix]) -> None:
            new = [m for m in batch if m not in seen]
            if limited and len(new) > 12:
                first = {m: self.assess(price, m, rule, quick=True) for m in new}
                order = sorted(new, key=lambda m: self._score(first[m], True), reverse=True)
                new = order[:12] + [
                    m for m in order[12:] if first[m].status is not Status.INFEASIBLE
                ]
            seen.update({m: self.assess(price, m, rule) for m in new})

        def best() -> Mix:
            return max(seen, key=lambda m: self._score(seen[m], limited))

        run(start)
        if not fixed:
            limit = self.full.spare_cash / price
            run(self.fundable(price, around(best(), COARSE, FINE, limit)))
        top = best()
        a = seen[top]
        status = a.status if limited else Status.FEASIBLE
        good = sum(1 for x in seen.values() if not limited or x.status is Status.FEASIBLE)
        binding = a.binding if limited else None
        if status is Status.FEASIBLE:
            return Choice(price, status, top, a, len(seen), good, None, binding)
        return Choice(price, status, None, a, len(seen), 0, top, binding)

    def _quick_status(self, price: float, policy: RiskPolicy, mixes: list[Mix] | None) -> Status:
        options = self.fundable(price, mixes if mixes is not None else self._mixes(price))
        unclear = False
        for mix in options:
            status = self.assess(price, mix, policy, quick=True).status
            if status is Status.FEASIBLE:
                return status
            unclear = unclear or status is Status.INDETERMINATE
        return Status.INDETERMINATE if unclear else Status.INFEASIBLE

    def ceiling(
        self,
        policy: RiskPolicy,
        anchor: float,
        weights: Mix | None = None,
        domain: tuple[float, float] = DOMAIN,
    ) -> Ceiling:
        """Highest tested price with an accepted mix, as a multiple range of ``anchor``."""
        mixes = None if weights is None else [weights]
        count = round((domain[1] - domain[0]) / COARSE) + 1
        prices = np.linspace(domain[0], domain[1], count) * anchor
        quick = [self._quick_status(float(p), policy, mixes) for p in prices]
        possible = [s is not Status.INFEASIBLE for s in quick]
        runs = sum(1 for i, p in enumerate(possible) if p and (i == 0 or not possible[i - 1]))

        def solve(price: float) -> Choice:
            return self.allocate(price, policy, mixes)

        last = max((i for i, p in enumerate(possible) if p), default=-1)
        uncertain: float | None = None
        rejected: Choice | None = None
        accepted: Choice | None = None
        for i in range(min(last + 1, count - 1), -1, -1):
            found = solve(float(prices[i]))
            if found.status is Status.FEASIBLE:
                accepted = found
                break
            if found.status is Status.INDETERMINATE and uncertain is None:
                uncertain = found.price
            rejected = found
        resolution = RESOLUTION * anchor
        if accepted is None:
            status = Status.INFEASIBLE if uncertain is None else Status.INDETERMINATE
            binding = rejected.binding if rejected else None
            return Ceiling(
                status, None, None, None, None, uncertain, resolution, domain, runs > 1, binding
            )
        if rejected is None:
            return self._found(
                accepted, None, None, Status.DOMAIN_BOUND, resolution, domain, runs > 1
            )
        while rejected.price - accepted.price > resolution:
            middle = solve((rejected.price + accepted.price) / 2)
            if middle.status is Status.FEASIBLE:
                accepted = middle
            else:
                if middle.status is Status.INDETERMINATE and uncertain is None:
                    uncertain = middle.price
                rejected = middle
        return self._found(
            accepted, rejected, uncertain, Status.FEASIBLE, resolution, domain, runs > 1
        )

    @staticmethod
    def _found(
        accepted: Choice,
        rejected: Choice | None,
        uncertain: float | None,
        status: Status,
        resolution: float,
        domain: tuple[float, float],
        disconnected: bool,
    ) -> Ceiling:
        return Ceiling(
            status,
            accepted.price,
            accepted.weights,
            accepted.assessment,
            rejected.price if rejected else None,
            uncertain,
            resolution,
            domain,
            disconnected,
            (rejected or accepted).binding,
        )


NO_POLICY = RiskPolicy(
    name="closing conditions only",
    loss_probability=0.999,
    tail_loss=1e9,
    shortfall_probability=0.999,
    leverage_probability=0.999,
    coverage_probability=0.999,
)


def break_even(deal: Deal, weights: Mix, domain: tuple[float, float] = (0.05, 6.0)) -> float | None:
    """Highest price at which the planned case leaves original holders no worse off.

    Infinite means the searched prices ended before the break-even was reached.
    """
    planned = Evaluator(deal, Scenarios.planned())

    def change(price: float) -> float:
        return float(planned.evaluate(price, weights).change[0])

    prices = np.linspace(domain[0], domain[1], 240) * deal.terms.price
    values = np.array([change(float(p)) for p in prices])
    good = np.flatnonzero(values >= 0)
    if good.size == 0:
        return None
    last = int(good[-1])
    if last == prices.size - 1:
        return float("inf")
    if values[last] == 0:
        return float(prices[last])
    return float(brentq(change, prices[last], prices[last + 1], xtol=1e-6))
