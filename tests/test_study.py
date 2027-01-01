from __future__ import annotations

import json

import numpy as np
import pytest

from tests.conftest import make_deal
from tests.test_draw import CREDIT, model
from valuedelta.research.study import Paths, plain, run_view
from valuedelta.types import Status


def test_results_become_plain_json() -> None:
    made = plain(
        {"a": np.float64(1.5), "b": (1, None), "c": Status.FEASIBLE, "d": np.array([1.0, 2.0])}
    )
    assert json.loads(json.dumps(made)) == {"a": 1.5, "b": [1, None], "c": "feasible", "d": [1, 2]}


def test_unbounded_numbers_are_named_and_missing_numbers_are_refused() -> None:
    assert plain(float("inf")) == "unbounded"
    with pytest.raises(ValueError, match="not a number"):
        plain({"x": float("nan")})


def test_a_view_is_reproducible_and_its_seed_matters() -> None:
    paths = Paths(search=1500, check=2500, screening=500)
    first, again = (run_view(make_deal(), model(), CREDIT, paths, seed=5) for _ in range(2))
    moved = run_view(make_deal(), model(), CREDIT, paths, seed=6)
    assert plain(first) == plain(again)
    assert plain(first) != plain(moved)
    assert first.planned_change == moved.planned_change
