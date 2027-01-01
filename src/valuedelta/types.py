"""Shared array types and states. Money in USD millions, shares in millions, rates as decimals."""

from __future__ import annotations

from enum import StrEnum

import numpy as np
from numpy.typing import NDArray

Floats = NDArray[np.float64]
Bools = NDArray[np.bool_]

HORIZON = 5
FADE = 5


class Status(StrEnum):
    FEASIBLE = "feasible"
    INFEASIBLE = "infeasible"
    INDETERMINATE = "indeterminate"
    INVALID = "invalid"
    NOT_EVALUATED = "not evaluated"
    DOMAIN_BOUND = "upper search bound reached"


class InvalidInputError(ValueError):
    """An input is outside its economically valid range."""
