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
from valuedelta.research.study import SEED, Paths, plain, run_view, views
from valuedelta.simulation import panel
from valuedelta.simulation.calibrate import OperatingModel, estimate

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


def main(
    keys: list[str],
    search: int = 50_000,
    check: int = 100_000,
    seed: Annotated[list[int] | None, typer.Option()] = None,
    jobs: int = 4,
    out: Annotated[Path, typer.Option()] = Path("results/runs"),
) -> None:
    started = time.monotonic()
    chosen = seed or [SEED]
    paths = Paths(search, check)
    inputs = {p.name: digest(p) for p in (PANEL, FACTS, MARKET)}
    commit, modified = git("rev-parse", "HEAD"), bool(git("status", "--porcelain"))
    cases = {key: load(key)[0] for key in keys}
    out.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        waiting = {
            (key, s): {v: pool.submit(solve, key, v, paths, s) for v in views(case)}
            for key, case in cases.items()
            for s in chosen
        }
        for (key, s), found in waiting.items():
            case = cases[key]
            record = {
                "case": key,
                "cutoff": case.record.cutoff.isoformat(),
                "commit": commit,
                "modified": modified,
                "inputs": inputs | {f"{key}.toml": digest(DATA / f"cases/{key}.toml")},
                "packages": {p: version(p) for p in ("numpy", "scipy", "pandas", "scikit-learn")},
                "seed": s,
                "paths": paths,
                "deals": views(case),
                "views": {v: f.result() for v, f in found.items()},
            }
            target = out / f"{key}-{search}-{check}-{s}.json"
            target.write_text(json.dumps(plain(record), indent=1, sort_keys=True) + "\n")
            print(f"{target} {time.monotonic() - started:.0f}s", flush=True)


if __name__ == "__main__":
    typer.run(main)
