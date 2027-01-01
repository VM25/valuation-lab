"""Apply the acceptance rules written before evaluation to stored results."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

Stored = Mapping[str, Any]

POLICY = "reference"
VALUE_TESTS = ("average value", "probability of loss", "downside loss")
DEBT_TESTS = ("liquidity", "leverage", "coverage")
POINT = 0.01
MATERIAL_PRICE = 0.10
STABLE_SHARE = 0.90
SEED_TOLERANCE = 0.02


def failed(assessment: Stored, names: Sequence[str]) -> list[str]:
    return [c["name"] for c in assessment["checks"] if c["name"] in names and c["low"] > c["limit"]]


def status_of(assessment: Stored) -> str:
    if min(assessment["closing"].values()) < -1e-9:
        return "infeasible"
    if failed(assessment, (*VALUE_TESTS, *DEBT_TESTS)):
        return "infeasible"
    unclear = any(c["high"] > c["limit"] for c in assessment["checks"])
    return "indeterminate" if unclear else "feasible"


def _judged(candidate: Stored) -> Stored:
    found: Stored = candidate["check"][POLICY]
    return found


def reclassified(view: Stored) -> dict[str, Any]:
    """Whether a plan that looks favorable fails once uncertainty is included, and why."""
    proposed = _judged(view["proposed"])
    favorable = view["planned_change"] >= 0
    return {
        "favorable": favorable,
        "reclassified": favorable and status_of(proposed) == "infeasible",
        "value": failed(proposed, VALUE_TESTS),
        "debt": failed(proposed, DEBT_TESTS),
    }


def _options(view: Stored) -> list[tuple[Stored, Stored]]:
    limited = view["limited"][POLICY]
    pairs = [
        (limited["candidate"] or limited["closest"], limited["against_proposed"]),
        (view["best_value"], view["best_value_effect"]),
    ]
    return [(mix, change) for mix, change in pairs if mix and change]


def _improves(view: Stored) -> bool:
    before = status_of(_judged(view["proposed"]))
    return any(
        change["tail_loss"] <= -POINT
        and change["tail_high"] < 0
        and change["mean"] >= -POINT * view["reference"]
        and not (before == "feasible" and status_of(_judged(mix)) == "infeasible")
        for mix, change in _options(view)
    )


def _repairs(view: Stored) -> bool:
    if not failed(_judged(view["proposed"]), DEBT_TESTS):
        return False
    return any(not failed(_judged(mix), DEBT_TESTS) for mix, _ in _options(view))


def financing(runs: Sequence[Stored]) -> dict[str, bool]:
    """Runs differ only by seed, and a result must hold in every one of them."""
    return {
        "improves": all(_improves(r) for r in runs),
        "repairs_debt": all(_repairs(r) for r in runs),
    }


def pricing_gap(view: Stored, deal: Stored) -> float:
    """Modeled acquirer value per share against its quote."""
    value = view["reference"] / deal["acquirer"]["shares"]
    return float(value / deal["terms"]["reference_quote"] - 1)


def price_gap(view: Stored) -> dict[str, Any]:
    """Planned break-even less the joint ceiling: effect of limits less gain from financing."""
    pair = view["ceilings"][POLICY]
    own, joint = pair["own"]["ceiling"]["price"], pair["joint"]["ceiling"]["price"]
    even, price = view["break_even"], view["price"]

    def share(a: Any, b: Any) -> float | None:
        known = isinstance(a, int | float) and isinstance(b, int | float)
        return (a - b) / price if known else None

    total = share(even, joint)
    return {
        "total": total,
        "limits": share(even, own),
        "financing": share(joint, own),
        "material": None if total is None else abs(total) >= MATERIAL_PRICE,
    }


def stability(variants: Mapping[str, Stored]) -> dict[str, Any]:
    """Share of single changes that leave the status of the proposed terms as it was."""
    base = status_of(variants["base"]["proposed"])
    others = {k: v for k, v in variants.items() if k != "base"}
    changed = [
        k for k, v in others.items() if "proposed" not in v or status_of(v["proposed"]) != base
    ]
    share = 1 - len(changed) / len(others)
    return {
        "status": base,
        "share": share,
        "changed": changed,
        "stable": share >= STABLE_SHARE - 1e-9,
    }


def settled(runs: Sequence[Stored]) -> bool:
    """Ceilings agree across seeds, including whether one was found at all."""
    for kind in ("own", "joint"):
        prices = [r["ceilings"][POLICY][kind]["ceiling"]["price"] for r in runs]
        if all(p is None for p in prices):
            continue
        if any(p is None for p in prices):
            return False
        if (max(prices) - min(prices)) / runs[0]["price"] > SEED_TOLERANCE:
            return False
    return True
