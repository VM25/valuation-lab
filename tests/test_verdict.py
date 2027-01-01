from __future__ import annotations

from typing import Any

import pytest

from valuedelta.research.verdict import (
    financing,
    price_gap,
    pricing_gap,
    reclassified,
    settled,
    stability,
    status_of,
)

NAMES = (
    "average value",
    "downside loss",
    "probability of loss",
    "liquidity",
    "leverage",
    "coverage",
)


def assessment(mean: float = 50.0, **states: str) -> dict[str, Any]:
    """Checks that pass unless named as failing or unclear."""
    ranges = {"pass": (0.01, 0.02), "fail": (0.2, 0.3), "unclear": (0.05, 0.15)}
    checks = []
    for name in NAMES:
        low, high = ranges[states.get(name.replace(" ", "_"), "pass")]
        middle = (low + high) / 2
        checks.append({"name": name, "value": middle, "low": low, "high": high, "limit": 0.1})
    return {"mean": mean, "checks": checks, "closing": {"cash": 1.0, "debt": 1.0, "issuance": 1.0}}


def moved(mean: float, tail: float, high: float) -> dict[str, float]:
    return {"mean": mean, "tail_loss": tail, "tail_low": 2 * tail - high, "tail_high": high}


def view(
    planned: float = 100.0,
    proposed: dict[str, Any] | None = None,
    mix: dict[str, Any] | None = None,
    change: dict[str, float] | None = None,
) -> dict[str, Any]:
    def held(x: dict[str, Any] | None) -> dict[str, Any]:
        return {"check": {"reference": x or assessment()}, "weights": [0.0, 0.5, 0.5]}

    limited = {
        "candidate": held(mix),
        "closest": None,
        "against_proposed": change or moved(0.0, 0.0, 0.0),
    }
    return {
        "price": 1000.0,
        "reference": 2000.0,
        "planned_change": planned,
        "break_even": 1500.0,
        "proposed": held(proposed),
        "best_value": None,
        "best_value_effect": None,
        "limited": {"reference": limited},
        "ceilings": {
            "reference": {
                "own": {"ceiling": {"price": 900.0, "status": "feasible"}},
                "joint": {"ceiling": {"price": 1100.0, "status": "feasible"}},
            }
        },
    }


def test_status_follows_the_worst_check_and_the_closing_conditions() -> None:
    assert status_of(assessment()) == "feasible"
    assert status_of(assessment(leverage="unclear")) == "indeterminate"
    assert status_of(assessment(leverage="unclear", coverage="fail")) == "infeasible"
    short = assessment()
    short["closing"]["cash"] = -0.1
    assert status_of(short) == "infeasible"


def test_reclassification_needs_a_favorable_plan_and_names_the_cause() -> None:
    found = reclassified(view(proposed=assessment(leverage="fail")))
    assert found == {"favorable": True, "reclassified": True, "value": [], "debt": ["leverage"]}
    assert not reclassified(view(-1.0, assessment(downside_loss="fail")))["reclassified"]
    assert not reclassified(view(proposed=assessment(leverage="unclear")))["reclassified"]


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        (moved(-10.0, -0.02, -0.015), True),
        (moved(-30.0, -0.02, -0.015), False),  # gives up more than one point of value
        (moved(-10.0, -0.005, -0.004), False),  # too small
        (moved(-10.0, -0.02, 0.001), False),  # interval reaches zero
    ],
)
def test_financing_improvement_needs_every_condition(
    change: dict[str, float], expected: bool
) -> None:
    runs = [view(change=change) for _ in range(3)]
    assert financing(runs)["improves"] is expected


def test_financing_improvement_must_hold_for_every_seed() -> None:
    good, bad = (view(change=moved(-10.0, t, h)) for t, h in ((-0.02, -0.015), (-0.002, 0.0)))
    assert not financing([good, good, bad])["improves"]


def test_improvement_cannot_trade_a_passing_status_for_a_failing_one() -> None:
    worse = view(mix=assessment(liquidity="fail"), change=moved(-10.0, -0.02, -0.015))
    assert not financing([worse])["improves"]


def test_repaired_debt_test_is_recorded_apart_from_an_improvement() -> None:
    found = financing([view(proposed=assessment(leverage="fail"), change=moved(-90.0, 0.0, 0.01))])
    assert found == {"improves": False, "repairs_debt": True}


def test_price_gap_splits_into_limits_and_financing() -> None:
    found = price_gap(view())
    assert found["total"] == pytest.approx(0.4)
    assert found["limits"] == pytest.approx(0.6)
    assert found["financing"] == pytest.approx(0.2)
    assert found["material"] is True


def test_price_gap_is_open_when_no_price_was_accepted() -> None:
    none = view()
    none["ceilings"]["reference"]["joint"]["ceiling"] = {"price": None, "status": "infeasible"}
    assert price_gap(none)["total"] is None


def test_pricing_gap_compares_value_per_share_with_the_quote() -> None:
    deal = {"acquirer": {"shares": 50.0}, "terms": {"reference_quote": 50.0}}
    assert pricing_gap(view(), deal) == pytest.approx(-0.2)


def test_stability_counts_unclear_and_failed_runs_as_different() -> None:
    same: dict[str, Any] = {"proposed": assessment()}
    variants: dict[str, dict[str, Any]] = {"base": same} | {f"v{i}": same for i in range(18)}
    assert stability(variants)["stable"] is True
    variants |= {"a": {"proposed": assessment(leverage="unclear")}, "b": {"status": "invalid"}}
    found = stability(variants)
    assert found["share"] == pytest.approx(18 / 20)
    assert found["stable"] is True
    variants["c"] = {"proposed": assessment(leverage="fail")}
    assert stability(variants)["stable"] is False


def test_numerical_standard_compares_ceilings_across_seeds() -> None:
    far = view()
    far["ceilings"]["reference"]["joint"]["ceiling"]["price"] = 1125.0
    assert settled([view(), view()])
    assert not settled([view(), far])
