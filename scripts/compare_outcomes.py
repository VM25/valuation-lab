"""Compare stored pre-closing expectations with what the acquirers later reported."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import duckdb
import pandas as pd
import typer
from run_case import FACTS, load

from valuedelta.data.facts import FactStore, annual
from valuedelta.research.outcomes import FILED, against, expected, reported
from valuedelta.research.study import SEED, scenarios, seeds
from valuedelta.transactions.deal import Evaluator

CATALOG = "data/raw/catalog/parts/*.parquet"
CONCEPTS = ("revenue", *FILED)


def closing(target: int, announced: date) -> date:
    """Target's last current report, filed within days of its change of control."""
    found = duckdb.sql(
        f"""
        select max(cast(filing_date as date)) from read_parquet('{CATALOG}', union_by_name=true)
        where try_cast(cik as bigint) = {target} and form = '8-K'
          and cast(filing_date as date) > date '{announced}'
          and cast(filing_date as date) < date '{announced}' + interval 2 year
        """
    )
    row = None if found is None else found.fetchall()[0][0]
    if not isinstance(row, date):
        raise ValueError("no closing report found")
    return row


def main(keys: list[str], out: Path = Path("results/outcomes.json")) -> None:
    store = FactStore(FACTS, date(2026, 12, 26))
    tables, closings = [], {}
    for key in keys:
        case, model, market = load(key)
        record, deal = case.record, case.deal
        paths = scenarios(deal, model, market.credit(record.cutoff), 100_000, seeds(SEED)[1])
        made = expected(Evaluator(deal, paths), deal.terms.price, deal.terms.weights)
        cik = record.acquirer.cik
        history = pd.DataFrame(annual(store.load([cik], CONCEPTS)).xs(f"{cik:010d}", level=0))
        closed = closing(record.target.cik, record.announced)
        closings[key] = closed.isoformat()
        seen = reported(history, record.reference_date, closed)
        table = against(made, seen).assign(case=key)
        table["fiscal_year_end"] = table["year"].map(seen["end"]).astype(str)
        tables.append(table)
    every = pd.concat(tables, ignore_index=True)
    pd.set_option("display.width", 200)
    print(every.round(3).to_string())
    out.write_text(
        json.dumps({"closings": closings, "rows": json.loads(every.to_json(orient="records"))})
    )


if __name__ == "__main__":
    typer.run(main)
