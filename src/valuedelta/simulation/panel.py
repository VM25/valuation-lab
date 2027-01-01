"""Annual sector panel of operating ratios as reported before a cutoff."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from valuedelta.data.facts import CONCEPTS, FactStore, annual

INDUSTRIES = ((3510, 3569), (3580, 3599), (3612, 3629), (3690, 3699), (3812, 3829))
MEASURES = ("growth", "margin", "capex", "nwc")
MINIMUM_REVENUE = 50.0
FLOWS = (
    "revenue",
    "operating_income",
    "depreciation_amortization",
    "depreciation",
    "amortization",
    "impairment",
    "capex",
)
STOCKS = ("receivables", "inventory", "payables")


def extract(facts: Path, profiles: Path, target: Path) -> None:
    """Write the sector's facts once so later cutoffs read a small file."""
    span = " or ".join(f"sic between {a} and {b}" for a, b in INDUSTRIES)
    tags = ",".join(f"'{t}'" for c in (*FLOWS, *STOCKS) for t in CONCEPTS[c])
    duckdb.sql(
        f"""
        copy (
            select * from read_parquet('{facts}/facts_part_*.parquet')
            where tag in ({tags}) and form like '10-K%'
              and cik in (select cik from read_parquet('{profiles}') where {span})
        ) to '{target}' (format parquet)
        """
    )


def build(source: Path, as_of: date, exclude: tuple[int, ...] = ()) -> pd.DataFrame:
    """Operating ratios by company and fiscal year, using only filings public at the cutoff."""
    store = FactStore(source, as_of)
    keys = store.connection.execute(f"select distinct cik from read_parquet('{source}')").fetchall()
    ciks = [int(k[0]) for k in keys if int(k[0]) not in exclude]
    return ratios(annual(store.load(ciks, (*FLOWS, *STOCKS))))


def ratios(wide: pd.DataFrame) -> pd.DataFrame:
    """Growth, cash margin, reinvestment and working capital intensity."""
    d = wide.reindex(columns=[*FLOWS, *STOCKS]).copy() / 1e6
    parts = d["depreciation"].fillna(0) + d["amortization"].fillna(0)
    noncash = d["depreciation_amortization"].fillna(parts.where(parts > 0))
    d["ebitda"] = d["operating_income"] + noncash + d["impairment"].fillna(0)
    d["working_capital"] = d["receivables"] + d["inventory"].fillna(0) - d["payables"]
    d = d.reset_index()
    d["year"] = (d["end"] - pd.Timedelta(days=180)).dt.year
    d = d.sort_values(["cik", "end"]).drop_duplicates(["cik", "year"], keep="last")
    before = d.groupby("cik").shift(1)
    linked = (d["year"] - before["year"]) == 1
    d["growth"] = (d["revenue"] / before["revenue"] - 1).where(linked)
    d["margin"] = d["ebitda"] / d["revenue"]
    d["capex"] = d["capex"] / d["revenue"]
    d["intensity"] = d["working_capital"] / d["revenue"]
    change = (d["working_capital"] - before["working_capital"]).where(linked)
    planned = d.groupby("cik")["intensity"].shift(1)
    d["nwc"] = (change - planned * (d["revenue"] - before["revenue"])) / d["revenue"]
    usable = (
        (d["revenue"] >= MINIMUM_REVENUE)
        & (before["revenue"] >= MINIMUM_REVENUE)
        & d["growth"].between(-0.6, 0.6)
        & d["margin"].between(-0.5, 0.6)
    )
    kept = d.loc[usable, ["cik", "year", "revenue", *MEASURES, "intensity"]]
    return kept.replace([np.inf, -np.inf], np.nan).reset_index(drop=True)
