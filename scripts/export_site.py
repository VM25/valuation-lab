"""Write the public data bundle of the site from stored results and verified inputs."""

from __future__ import annotations

import json
import os
import time
from collections.abc import Sequence
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import Annotated, Any

import numpy as np
import typer
from run_case import load

from valuedelta.data.case import Case
from valuedelta.research.earnings import case_earnings
from valuedelta.research.publish import (
    CONDITIONS,
    PRICES,
    TOLERANCES,
    against_price,
    figures,
    mixes,
    point,
)
from valuedelta.research.sensitivity import VARIANTS, Setting
from valuedelta.research.study import SEED, scenarios, seeds, views
from valuedelta.research.verdict import status_of
from valuedelta.risk.policy import POLICIES
from valuedelta.transactions.deal import Evaluator, Scenarios

COUNTED = (
    "ceco-mpr",
    "cohr-rsti",
    "cohu-xcra",
    "form-cscd",
    "keys-xxia",
    "mksi-newp",
    "nano-rtec",
    "tmo-feic",
    "veco-utek",
)
SETUP = ("xyl-aqua", "rrx-aimc", "tdy-flir")
NAMES = {
    "ceco-mpr": ("CECO Environmental", "Met-Pro", "pollution control and pumps"),
    "cohr-rsti": ("Coherent", "Rofin-Sinar", "industrial lasers"),
    "cohu-xcra": ("Cohu", "Xcerra", "chip test equipment"),
    "form-cscd": ("FormFactor", "Cascade Microtech", "wafer probe stations"),
    "keys-xxia": ("Keysight", "Ixia", "network test equipment"),
    "mksi-newp": ("MKS Instruments", "Newport", "lasers and optics"),
    "nano-rtec": ("Nanometrics", "Rudolph Technologies", "chip inspection equipment"),
    "tmo-feic": ("Thermo Fisher", "FEI", "electron microscopes"),
    "veco-utek": ("Veeco", "Ultratech", "chip lithography equipment"),
    "xyl-aqua": ("Xylem", "Evoqua", "water treatment"),
    "rrx-aimc": ("Regal Rexnord", "Altra", "motion control"),
    "tdy-flir": ("Teledyne", "FLIR", "thermal imaging"),
}
# Main merger document of each deal: filer, accession, file name, form, and filing date.
ARCHIVE = "https://www.sec.gov/Archives/edgar/data"
FILINGS = {
    "ceco-mpr": (65201, "000119312513302684", "d538368ddefm14a.htm", "2013-07-25"),
    "cohr-rsti": (1019361, "000157104916015521", "t1601356-defm14a.htm", "2016-05-25"),
    "cohu-xcra": (21535, "000119312518231626", "d605944d424b3.htm", "2018-07-30"),
    "form-cscd": (864559, "000119312516596915", "d172527ddefm14a.htm", "2016-05-20"),
    "keys-xxia": (1120295, "000156761917000443", "s001542x2_defm14a.htm", "2017-03-14"),
    "mksi-newp": (225263, "000104746916011706", "a2227995zdefm14a.htm", "2016-03-29"),
    "nano-rtec": (1094392, "000119312519242079", "d802818ddefm14a.htm", "2019-09-10"),
    "tmo-feic": (914329, "000119312516660103", "d199341ddefm14a.htm", "2016-07-27"),
    "veco-utek": (909791, "000104746917002861", "a2231953zdefm14a.htm", "2017-04-24"),
    "xyl-aqua": (1524472, "000114036123017684", "ny20008089x4_424b3.htm", "2023-04-11"),
    "rrx-aimc": (1374535, "000119312522304423", "d419705ddefm14a.htm", "2022-12-14"),
    "tdy-flir": (1094285, "000119312521113222", "d110344d424b3.htm", "2021-04-12"),
}
# No filing held gives the acquirer's last close before these announcements.
STAND_IN = {"cohr-rsti", "keys-xxia", "tmo-feic", "rrx-aimc"}
CONDITIONS_OF_LAB = {
    "expected": "base",
    "half-synergy": "half the synergy",
    "double-cost": "integration cost doubled",
    "wider-swings": "volatility +25%",
    "wider-spreads": "credit spreads +1 point",
    "higher-return": "required return +1 point",
}
STRESSES = {
    "none": "plan",
    "operating downturn": "downturn",
    "closed credit market": "credit",
    "late and costly synergy": "synergy",
    "all together": "together",
}
RUNS = (SEED, 11, 12)
PATHS = 100_000


def read(path: Path) -> dict[str, Any]:
    found: dict[str, Any] = json.loads(path.read_text())
    return found


def write(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(value, separators=(",", ":"), allow_nan=False, ensure_ascii=False)
    path.write_text(text + "\n")


def percent(value: float | None, digits: int = 2) -> float | None:
    return None if value is None else round(100 * value, digits)


def usd(values: Sequence[float] | np.ndarray[Any, Any]) -> list[float]:
    return [round(float(x), 1) for x in values]


def stored(key: str, root: Path, seed: int = SEED) -> dict[str, Any]:
    return read(root / f"runs/{key}-50000-100000-{seed}.json")


def surface(key: str, name: str) -> dict[str, object]:
    """Every price and funding mix of one deal under one set of conditions."""
    case, model, market = load(key)
    deals = views(case)
    base = Setting(
        deals["market" if name == "share-price" else "base"],
        model,
        market.credit(case.record.cutoff),
    )
    variant = CONDITIONS_OF_LAB.get(name, "base")
    setting = base if variant == "base" else VARIANTS[variant](base)
    deal = setting.deal
    reference = float(Evaluator(deal, Scenarios.planned()).a.residual[0])
    drawn = scenarios(
        deal,
        setting.model,
        setting.credit,
        PATHS,
        seeds(SEED)[1],
        setting.belief,
        setting.mechanisms,
    )
    evaluator = Evaluator(deal, drawn)
    own, paid = deal.terms.weights, deal.terms.price
    return {
        "reference": round(reference, 1),
        "prices": list(PRICES),
        "actual": {
            "mix": [round(100 * w, 1) for w in own],
            **figures(evaluator, reference, paid, own),
        },
        "points": [[point(evaluator, reference, p * paid, m) for m in mixes()] for p in PRICES],
    }


def limits_of(view: dict[str, Any], policy: str) -> dict[str, Any]:
    found = view["ceilings"][policy]["joint"]["ceiling"]
    own = view["ceilings"][policy]["own"]["ceiling"]
    price = view["price"]
    return {
        "multiple": None if found["price"] is None else round(found["price"] / price, 3),
        "mix": None if found["weights"] is None else [percent(w, 1) for w in found["weights"]],
        "ownMultiple": None if own["price"] is None else round(own["price"] / price, 3),
        "binding": CONDITIONS.get(found["binding"], found["binding"]),
    }


def outlook(view: dict[str, Any]) -> dict[str, Any]:
    """Proposed terms under one view of value."""
    r = view["reference"]
    found = view["proposed"]["check"]["reference"]
    checks = {c["name"]: c for c in found["checks"]}
    states = {
        k: {"feasible": "within", "infeasible": "outside", "indeterminate": "unclear"}[
            status_of(view["proposed"]["check"][p])
        ]
        for k, p in TOLERANCES.items()
    }
    broken = {
        k: [
            CONDITIONS[c["name"]]
            for c in view["proposed"]["check"][p]["checks"]
            if c["low"] > c["limit"]
        ]
        for k, p in TOLERANCES.items()
    }
    even = view["break_even"]
    return {
        "planned": percent(view["planned_change"] / r),
        "average": percent(found["mean"] / r),
        "worst": percent(-found["tail_loss"]),
        "loss": percent(found["probability_of_loss"]),
        "cash": percent(checks["liquidity"]["value"]),
        "debt": percent(checks["leverage"]["value"]),
        "interest": percent(checks["coverage"]["value"]),
        "range": [percent(q / r) for q in view["proposed"]["quantiles"]],
        "state": states,
        "broken": broken,
        "breakEven": round(even / view["price"], 3) if isinstance(even, float) else None,
        "limit": {k: limits_of(view, p) for k, p in TOLERANCES.items()},
    }


def comparison(key: str, root: Path) -> dict[str, str]:
    found = {}
    for name, policy in TOLERANCES.items():
        ceilings = [
            stored(key, root, s)["views"]["base"]["ceilings"][policy]["joint"]["ceiling"]
            for s in RUNS
        ]
        price = stored(key, root)["views"]["base"]["price"]
        found[name] = against_price(
            [None if c["price"] is None else c["price"] / price for c in ceilings],
            [None if c["weights"] is None else tuple(c["weights"]) for c in ceilings],
            key in STAND_IN,
        )
    return found


def funding_choice(key: str, root: Path, verdict: dict[str, Any]) -> dict[str, Any]:
    """Funding mix with the highest average value at the price paid, against the actual mix."""
    view = stored(key, root)["views"]["base"]
    best, effect = view["best_value"], view["best_value_effect"]
    checks = best["check"]["reference"]["checks"]
    return {
        "mix": [percent(w, 1) for w in best["weights"]],
        "average": percent(effect["mean"] / view["reference"]),
        "worst": percent(-effect["tail_loss"]),
        "broken": [CONDITIONS[c["name"]] for c in checks if c["low"] > c["limit"]],
        "valueAgainstQuote": percent(verdict["pricing gap"], 1),
    }


def outcomes(key: str, out: Path) -> dict[str, Any]:
    """Twenty equal groups of outcomes at the proposed terms, and closing conditions missed."""
    actual = read(out / f"lab/{key}/expected.json")["actual"]
    return {"groups": actual["groups"], "closing": actual["closing"]}


def clears(key: str, root: Path) -> list[str]:
    """Single changes of assumption that leave no loss limit clearly crossed."""
    varied = read(root / f"sensitivity/{key}-10000-{SEED}.json")["variants"]["base"]
    return [
        name
        for name, v in varied.items()
        if name != "base"
        and "proposed" in v
        and not any(c["low"] > c["limit"] for c in v["proposed"]["checks"])
    ]


def summary(
    key: str,
    case: Case,
    root: Path,
    out: Path,
    verdict: dict[str, Any],
) -> dict[str, Any]:
    run = stored(key, root)
    record, deal = case.record, case.deal
    acquirer, target, makes = NAMES[key]
    price, reference = deal.terms.price, run["views"]["base"]["reference"]
    return {
        "id": key,
        "acquirer": acquirer,
        "target": target,
        "makes": makes,
        "counted": key in COUNTED,
        "announced": record.announced.isoformat(),
        "information": max(record.cutoff.isoformat(), FILINGS[key][3]),
        "price": round(price, 1),
        "acquirerValue": round(reference, 1),
        "priceShare": percent(price / reference, 1),
        "mix": [percent(w, 1) for w in deal.terms.weights],
        "standInQuote": key in STAND_IN,
        **outcomes(key, out),
        "base": outlook(run["views"]["base"]),
        "market": outlook(run["views"]["market"]) if "market" in run["views"] else None,
        "paid": comparison(key, root),
        "funding": funding_choice(key, root, verdict),
        "steady": {
            "share": percent(verdict["stability"]["share"], 0),
            "clearOnPlannedResults": "certain operations" in clears(key, root),
        },
        "filing": {
            "url": "/".join([ARCHIVE, *(str(x) for x in FILINGS[key][:3])]),
            "date": FILINGS[key][3],
        },
    }


def profile(key: str, case: Case, root: Path, rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Financial detail of one deal: plan, funding, earnings, stresses, and later results."""
    deal, record = case.deal, case.record
    planned = Evaluator(deal, Scenarios.planned())
    funding = planned.funding(deal.terms.price, deal.terms.weights)
    earned = case_earnings(case)
    reference = float(planned.a.residual[0])
    varied = read(root / f"sensitivity/{key}-10000-{SEED}.json")
    reverse = varied["reverse"]["base"]

    def company(c: Any, record_: Any, paths: Any) -> dict[str, Any]:
        return {
            "revenue": usd([c.plan.revenue_base, *paths.revenue[0, :5]]),
            "ebitda": usd(paths.ebitda[0, :5]),
            "requiredReturn": percent(c.required_return),
            "cash": round(c.cash, 1),
            "debt": round(c.debt, 1),
            "forecast": record_.forecast is not None,
        }

    def lines(s: Any) -> dict[str, list[float]]:
        return {
            "revenue": usd(s.revenue),
            "ebitda": usd(s.ebitda),
            "netIncome": usd(s.net_income),
            "netDebt": usd([b.debt - b.cash for b in s.sheets][-5:]),
        }

    later = [
        {
            "measure": r["measure"],
            "year": r["year"],
            "end": r["fiscal_year_end"],
            "wholeYear": r["whole_year"],
            "reported": r["actual"],
            "expected": r["expected"],
            "inside": r["inside 90%"],
        }
        for r in rows
        if r["case"] == key
    ]
    return {
        "id": key,
        "reference": record.reference_date.isoformat(),
        "acquirer": company(deal.acquirer, record.acquirer, planned.a.paths),
        "target": company(deal.target, record.target, planned.t.paths),
        "growth": percent(deal.acquirer.plan.terminal_growth),
        "uses": {
            "price": round(funding.price, 1),
            "redemption": round(funding.redemption, 1),
            "fees": round(funding.fees, 1),
        },
        "sources": {
            "cash": round(funding.cash, 1),
            "debt": round(funding.debt, 1),
            "stock": round(funding.stock, 1),
        },
        "ownership": percent(funding.legacy_fraction, 1),
        "synergy": {
            "savings": usd(np.add(deal.synergy.savings, deal.synergy.revenue_profit)),
            "costs": usd(deal.synergy.costs),
        },
        "alone": lines(earned.acquirer_statements),
        "combined": lines(earned.combined_statements),
        "eps": {
            "alone": [round(float(x), 2) for x in earned.standalone],
            "combined": [round(float(x), 2) for x in earned.combined],
            "change": [percent(x, 1) for x in earned.accretion],
        },
        "stress": {
            name: {
                "change": percent(varied["stresses"]["base"][k]["change"] / reference),
                "peakDebt": round(varied["stresses"]["base"][k]["peak_leverage"], 2)
                if isinstance(varied["stresses"]["base"][k]["peak_leverage"], float | int)
                else None,
            }
            for k, name in STRESSES.items()
        },
        "synergyNeeded": {
            "state": reverse["required synergy"]["status"],
            "share": percent(reverse["required synergy"]["value"], 1),
        },
        "marginRoom": percent(reverse["tolerable target margin loss"]["value"], 1),
        "later": later,
    }


app = typer.Typer(add_completion=False)
Root = Annotated[Path, typer.Option()]


@app.command()
def deals(root: Root = Path("results/fix"), out: Root = Path("web/public/data")) -> None:
    """Deal list and the detail of each deal. The price and funding grids come first."""
    later = read(root / "outcomes.json")
    verdicts = {
        v["case"]: v["views"]["base"] for v in json.loads((root / "verdicts.json").read_text())
    }
    found = []
    for key in (*COUNTED, *SETUP):
        case = load(key)[0]
        found.append(summary(key, case, root, out, verdicts[key]))
        write(out / f"deals/{key}.json", profile(key, case, root, later["rows"]))
    policies = {
        k: {
            "loss": percent(POLICIES[p].loss_probability, 0),
            "worst": percent(-POLICIES[p].tail_loss, 0),
            "cash": percent(POLICIES[p].shortfall_probability, 0),
            "debt": percent(POLICIES[p].leverage_probability, 0),
            "interest": percent(POLICIES[p].coverage_probability, 0),
        }
        for k, p in TOLERANCES.items()
    }
    write(out / "deals.json", {"limits": policies, "deals": found})


@app.command()
def lab(
    keys: list[str] | None = None,
    jobs: int = max((os.cpu_count() or 4) - 2, 1),
    out: Root = Path("web/public/data"),
) -> None:
    """Price and funding grid of each deal under each set of conditions."""
    started = time.monotonic()
    chosen = keys or [*COUNTED, *SETUP]
    work = [
        (key, name)
        for key in chosen
        for name in (
            *CONDITIONS_OF_LAB,
            *(["share-price"] if "market" in views(load(key)[0]) else []),
        )
    ]
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        waiting = {w: pool.submit(surface, *w) for w in work}
        for (key, name), found in waiting.items():
            write(out / f"lab/{key}/{name}.json", found.result())
    print(f"{len(work)} grids in {time.monotonic() - started:.0f}s")


if __name__ == "__main__":
    app()
