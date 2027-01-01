"""Compare past forecast ranges with reported results, leaving out every studied company."""

from __future__ import annotations

import json
import tomllib
from datetime import date
from pathlib import Path

import pandas as pd
import typer

from valuedelta.simulation import panel
from valuedelta.simulation.calibrate import estimate
from valuedelta.validation.forecast import forecasts, score

SOURCE = Path("data/scratch/panel_facts.parquet")
ORIGINS = range(2013, 2023)


def studied() -> tuple[int, ...]:
    found = set()
    for path in Path("data/cases").glob("*.toml"):
        record = tomllib.loads(path.read_text())
        found |= {int(record[side]["cik"]) for side in ("acquirer", "target")}
    return tuple(sorted(found))


def main(out: Path = Path("results/forecasts.json")) -> None:
    hidden = studied()
    realized = panel.build(SOURCE, date(2026, 12, 26), hidden)
    made = []
    for origin in ORIGINS:
        # Annual reports for the origin year are public by the middle of the next one.
        known = panel.build(SOURCE, date(origin + 1, 7, 1), hidden)
        made.append(forecasts(known, estimate(known), realized, origin))
    every = pd.concat(made, ignore_index=True)
    table = score(every)
    pd.set_option("display.width", 200)
    print(f"{len(hidden)} studied companies left out, {every['cik'].nunique()} tested")
    print(table.round(4).to_string())
    by_year = {o: score(every[every["origin"] == o]) for o in ORIGINS}
    spread = pd.DataFrame(
        {o: t.xs("model", level="method")["inside 80%"].rename(o) for o, t in by_year.items()}
    )
    print("\nshare inside the 80% range by origin year")
    print(spread.round(2).to_string())
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(json.loads(table.reset_index().to_json(orient="records")), indent=1))


if __name__ == "__main__":
    typer.run(main)
