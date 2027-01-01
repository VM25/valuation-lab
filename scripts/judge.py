"""Summarize stored results under the rules fixed before evaluation."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated, Any

import typer

from valuedelta.research.study import SEED
from valuedelta.research.verdict import (
    financing,
    price_gap,
    pricing_gap,
    reclassified,
    settled,
    stability,
    status_of,
)


def read(path: Path) -> dict[str, Any]:
    found: dict[str, Any] = json.loads(path.read_text())
    return found


def judge(key: str, root: Path) -> dict[str, Any]:
    runs = [read(root / f"runs/{key}-50000-100000-{s}.json") for s in (SEED, 11, 12)]
    varied = read(root / f"sensitivity/{key}-10000-{SEED}.json")
    first = runs[0]
    views = {}
    for name, main in first["views"].items():
        same = [r["views"][name] for r in runs]
        views[name] = {
            "status": status_of(main["proposed"]["check"]["reference"]),
            "planned": main["planned_change"] / main["reference"],
            "pricing gap": pricing_gap(main, first["deals"][name]),
            "reclassification": reclassified(main),
            "financing": financing(same),
            "price": price_gap(main),
            "stability": stability(varied["variants"][name]),
            "settled": settled(same),
        }
    agree = len({v["status"] for v in views.values()}) == 1
    return {
        "case": key,
        "commits": sorted({r["commit"][:7] for r in [*runs, varied]}),
        "modified": any(r["modified"] for r in [*runs, varied]),
        "views": views,
        "stable": agree and all(v["stability"]["stable"] for v in views.values()),
    }


def main(keys: list[str], root: Annotated[Path, typer.Option()] = Path("results")) -> None:
    found = [judge(key, root) for key in keys]
    (root / "verdicts.json").write_text(json.dumps(found, indent=1) + "\n")
    for case in found:
        mark = "modified" if case["modified"] else "clean"
        print(f"\n{case['case']} {case['commits']} {mark} stable={case['stable']}")
        for name, v in case["views"].items():
            print(f"  {name}:")
            for label, value in v.items():
                print(f"    {label}: {round(value, 3) if isinstance(value, float) else value}")


if __name__ == "__main__":
    typer.run(main)
