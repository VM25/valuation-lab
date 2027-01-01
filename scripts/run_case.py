"""Run cases and store each result with the exact inputs that produced it."""

from __future__ import annotations

import hashlib
import json
import subprocess
import time
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path
from typing import Annotated

import typer

from valuedelta.data.case import Case, build, read_case
from valuedelta.data.market import Market
from valuedelta.research.sensitivity import (
    STRESSES,
    VARIANTS,
    Setting,
    examine,
    required_synergy,
    stressed,
    tolerable_margin_loss,
)
from valuedelta.research.study import SEED, Paths, plain, run_view, views
from valuedelta.simulation import panel
from valuedelta.simulation.calibrate import OperatingModel, estimate
from valuedelta.types import InvalidInputError

DATA = Path("data")
PANEL = DATA / "scratch/panel_facts.parquet"
FACTS = DATA / "scratch/cases_facts.parquet"
MARKET = DATA / "normalized/market.json"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def git(*args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout.strip()


def load(key: str) -> tuple[Case, OperatingModel, Market]:
    record = read_case(DATA / f"cases/{key}.toml")
    market = Market.model_validate_json(MARKET.read_text())
    ciks = (record.acquirer.cik, record.target.cik)
    model = estimate(panel.build(PANEL, record.cutoff, ciks))
    return build(record, FACTS, market, model.mean_growth), model, market


def solve(key: str, view: str, paths: Paths, seed: int) -> object:
    case, model, market = load(key)
    credit = market.credit(case.record.cutoff)
    return plain(run_view(views(case)[view], model, credit, paths, seed))


def vary(key: str, view: str, name: str, paths: Paths, seed: int) -> object:
    case, model, market = load(key)
    base = Setting(views(case)[view], model, market.credit(case.record.cutoff))
    try:
        setting = base if name == "base" else VARIANTS[name](base)
        return plain(examine(setting, paths, seed))
    except InvalidInputError as error:
        return {"status": "invalid", "reason": str(error)}


def origin(key: str) -> dict[str, object]:
    """What is needed to reproduce a stored result."""
    files = (PANEL, FACTS, MARKET, DATA / f"cases/{key}.toml")
    return {
        "case": key,
        "commit": git("rev-parse", "HEAD"),
        "modified": bool(git("status", "--porcelain")),
        "inputs": {p.name: digest(p) for p in files},
        "packages": {p: version(p) for p in ("numpy", "scipy", "pandas", "scikit-learn")},
    }


def store(target: Path, record: dict[str, object], started: float) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(plain(record), indent=1, sort_keys=True) + "\n")
    print(f"{target} {time.monotonic() - started:.0f}s", flush=True)


app = typer.Typer(add_completion=False)
Out = Annotated[Path, typer.Option()]


@app.command()
def compare(
    keys: list[str],
    search: int = 50_000,
    check: int = 100_000,
    seed: Annotated[list[int] | None, typer.Option()] = None,
    jobs: int = 4,
    out: Out = Path("results/runs"),
) -> None:
    """The proposed terms, the best mixes, and the price limits of each case."""
    started = time.monotonic()
    paths = Paths(search, check)
    cases = {key: load(key)[0] for key in keys}
    origins = {key: origin(key) for key in keys}
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        waiting = {
            (key, s): {v: pool.submit(solve, key, v, paths, s) for v in views(case)}
            for key, case in cases.items()
            for s in seed or [SEED]
        }
        for (key, s), found in waiting.items():
            record = origins[key] | {
                "cutoff": cases[key].record.cutoff.isoformat(),
                "seed": s,
                "paths": paths,
                "deals": views(cases[key]),
                "views": {v: f.result() for v, f in found.items()},
            }
            store(out / f"{key}-{search}-{check}-{s}.json", record, started)


@app.command()
def sensitivity(
    keys: list[str],
    search: int = 10_000,
    seed: int = SEED,
    jobs: int = 4,
    out: Out = Path("results/sensitivity"),
) -> None:
    """One change at a time, joint stresses, and the levels that remove the gain."""
    started = time.monotonic()
    paths = Paths(search=search)
    cases = {key: load(key)[0] for key in keys}
    origins = {key: origin(key) for key in keys}
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        waiting = {
            key: {
                v: {n: pool.submit(vary, key, v, n, paths, seed) for n in ("base", *VARIANTS)}
                for v in views(case)
            }
            for key, case in cases.items()
        }
        for key, by_view in waiting.items():
            deals = views(cases[key])
            record = origins[key] | {
                "seed": seed,
                "paths": paths,
                "variants": {
                    v: {n: f.result() for n, f in found.items()} for v, found in by_view.items()
                },
                "stresses": {
                    v: {n: stressed(d, s) for n, s in STRESSES.items()} for v, d in deals.items()
                },
                "reverse": {
                    v: {
                        "required synergy": required_synergy(d),
                        "tolerable target margin loss": tolerable_margin_loss(d),
                    }
                    for v, d in deals.items()
                },
            }
            store(out / f"{key}-{search}-{seed}.json", record, started)


if __name__ == "__main__":
    app()
