"""Compact figures for the public site, taken from verified results without new formulas."""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np

from valuedelta.optimization.search import Mix, allocations
from valuedelta.risk.policy import POLICIES, Assessment, judge, measure
from valuedelta.transactions.deal import Evaluator, Outcome
from valuedelta.types import HORIZON, Floats, Status

TOLERANCES = {"strict": "restrictive", "reference": "reference", "lenient": "permissive"}
CONDITIONS = {
    "average value": "average",
    "downside loss": "downside",
    "probability of loss": "loss",
    "liquidity": "cash",
    "leverage": "debt",
    "coverage": "interest",
}
STATES = {
    Status.FEASIBLE: "within",
    Status.INFEASIBLE: "outside",
    Status.INDETERMINATE: "unclear",
}
PRICES = tuple(round(0.5 + 0.1 * i, 1) for i in range(11))
"""Price multiples of the price paid."""
GROUPS = 20
CASH_LIMIT = 50.0
"""Debt multiples above this carry no information and are published as missing."""


def mixes(step: float = 0.1) -> list[Mix]:
    return [(round(a, 9), round(b, 9), round(c, 9)) for a, b, c in allocations(step).tolist()]


def verdict(a: Assessment) -> dict[str, object]:
    """State under one tolerance and the conditions clearly outside their limits."""
    broken = [CONDITIONS[c.name] for c in a.checks if c.status is Status.INFEASIBLE]
    open_ = [CONDITIONS[c.name] for c in a.checks if c.status is Status.INDETERMINATE]
    return {"state": STATES[a.status], "broken": broken, "open": open_}


def groups(change: Floats, reference: float) -> list[float]:
    """Average result of each twentieth of outcomes, worst first, in % of acquirer value."""
    if change.size % GROUPS:
        raise ValueError("outcomes do not divide into equal groups")
    ordered = np.sort(change).reshape(GROUPS, -1)
    return [round(float(x), 2) for x in 100 * ordered.mean(axis=1) / reference]


def multiples(values: Floats) -> list[float | None]:
    return [round(float(x), 2) if x <= CASH_LIMIT else None for x in values]


def debt_path(outcome: Outcome) -> dict[str, list[float | None]]:
    """Net debt to EBITDA by year: the middle outcome and the level one in twenty exceeds."""
    held = np.sort(outcome.schedule.leverage, axis=0)
    n = held.shape[0]
    at = {"middle": n // 2, "high": int(np.ceil(0.95 * n)) - 1}
    return {name: multiples(held[i, :HORIZON]) for name, i in at.items()}


def point(evaluator: Evaluator, reference: float, price: float, mix: Mix) -> dict[str, object]:
    """One price and funding mix. Terms that cannot be funded at closing carry only the reason."""
    share = [round(100 * x, 1) for x in mix]
    funding = evaluator.funding(price, mix)
    closing = evaluator.limits(funding)
    short = [k for k, v in closing.items() if v < -1e-9]
    if short:
        return {"mix": share, "unfunded": short}
    return {"mix": share, **figures(evaluator, reference, price, mix)}


def figures(evaluator: Evaluator, reference: float, price: float, mix: Mix) -> dict[str, object]:
    out = evaluator.evaluate(price, mix)
    closing = evaluator.limits(out.funding)
    found = measure(out, reference, POLICIES["reference"])
    judged = {k: judge(found, closing, POLICIES[p]) for k, p in TOLERANCES.items()}
    n = found.paths
    return {
        "average": round(100 * found.mean / reference, 2),
        "averageUsd": round(found.mean, 1),
        "worst": round(-100 * found.tail_loss, 2),
        "loss": round(100 * found.loss_count / n, 2),
        "cash": round(100 * found.shortfall_count / n, 2),
        "debt": round(100 * found.leverage_count / n, 2),
        "interest": round(100 * found.coverage_count / n, 2),
        "newShares": round(100 * (1 - out.funding.legacy_fraction), 1),
        "newDebt": round(out.funding.debt, 1),
        "rate": round(100 * out.new_rate, 2) if out.funding.debt > 0 else None,
        "groups": groups(out.change, reference),
        "debtPath": debt_path(out),
        "tolerance": {k: verdict(a) for k, a in judged.items()},
        "closing": [k for k, v in closing.items() if v < -1e-9],
    }


def against_price(
    multiples: Sequence[float | None], weights: Sequence[Mix | None], stand_in: bool
) -> str:
    """Price paid beside the loss-limited prices of repeated runs, which must agree.

    Where new shares are priced from a stand-in quote, the comparison stays open.
    """
    found = [m for m in multiples if m is not None]
    if len(found) < len(multiples):
        return "undetermined"
    if stand_in and any(w is not None and w[2] > 0 for w in weights):
        return "undetermined"
    if max(found) < 1:
        return "above"
    return "within" if min(found) >= 1 else "undetermined"
