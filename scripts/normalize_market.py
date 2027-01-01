"""Collect dated rates, premiums, betas and spreads into one file."""

from __future__ import annotations

import json
import warnings
from pathlib import Path

import pandas as pd

from valuedelta.data.market import Market

RAW = Path("data/raw/market")
INDUSTRIES = {
    "Machinery": "Machinery",
    "Electrical Equipment": "Electrical Equipment",
    "Semiconductor Equip": "Semiconductor Equip",
    "Electronics": "Instruments",
    "Electronics (General)": "Instruments",
    "Precision Instrument": "Instruments",
}
WORST_MULTIPLE = 6.0


def rate(value: object) -> float:
    """A rate stored either as a number or as text with a percent sign."""
    text = str(value).strip()
    return float(text[:-1]) / 100 if text.endswith("%") else float(text)


def sheet(path: Path, name: str | int = 0) -> pd.DataFrame:
    return pd.read_excel(path, sheet_name=name, header=None)


def treasury() -> dict[str, float]:
    rates: dict[str, float] = {}
    for path in sorted(RAW.glob("tsy*.csv")):
        table = pd.read_csv(path)
        days = pd.to_datetime(table["Date"], format="%m/%d/%Y")
        for day, value in zip(days, table["10 Yr"], strict=True):
            if pd.notna(value):
                rates[day.date().isoformat()] = round(float(value) / 100, 6)
    return rates


def spreads() -> dict[str, float]:
    table = pd.read_csv(RAW / "BAA10YM.csv").dropna()
    return {str(d): round(float(v) / 100, 6) for d, v in table.itertuples(index=False)}


def monthly(name: str) -> dict[str, float]:
    """One start-of-month column of the equity premium workbook."""
    table = sheet(RAW / "ERPbymonth.xlsx")
    column = [str(x).strip() for x in table.iloc[0]].index(name)
    found: dict[str, float] = {}
    for row in table.iloc[1:].itertuples(index=False):
        day = pd.to_datetime(row[0], errors="coerce")
        if pd.notna(day) and pd.notna(row[column]):
            found[day.date().isoformat()] = round(rate(row[column]), 6)
    return found


def betas() -> dict[int, dict[str, float]]:
    """Each file name carries the year before the January in which it was published."""
    found: dict[int, dict[str, float]] = {}
    for path in sorted(RAW.glob("betas*.xls")):
        book = pd.ExcelFile(path)
        name = "Industry Averages" if "Industry Averages" in book.sheet_names else "Sheet1"
        table = sheet(path, name)
        start = next(i for i, x in enumerate(table[0]) if str(x).startswith("Industry"))
        heads = [str(x).lower() for x in table.iloc[start]]
        column = next(i for i, x in enumerate(heads) if "unlevered beta corrected" in x)
        year = 2000 + int(path.stem[-2:]) + 1
        rows = {
            str(r[0]).strip(): r[column] for r in table.iloc[start + 1 :].itertuples(index=False)
        }
        found[year] = {
            ours: round(float(rows[theirs]), 4)
            for theirs, ours in INDUSTRIES.items()
            if theirs in rows
        }
    return found


def shapes() -> dict[str, dict[str, list[float]]]:
    """Coverage bands for larger and smaller companies, relative to the Baa band."""
    table = sheet(RAW / "ratings21.xls", "Start here Ratings sheet")
    blocks: list[list[tuple[float, str, float]]] = []
    for row in table.itertuples(index=False):
        values = [x for x in row if pd.notna(x)]
        if len(values) >= 4 and "/" in str(values[2]) and isinstance(values[0], int | float):
            if values[0] <= -1e4:
                blocks.append([])
            blocks[-1].append((float(values[0]), str(values[2]), float(values[3])))
    result = {}
    for size, block in zip(("large", "small"), blocks, strict=False):
        base = next(s for _, rating, s in block if rating.startswith("Baa2"))
        result[size] = {
            "floor": [f for f, _, _ in block],
            "multiple": [round(min(s / base, WORST_MULTIPLE), 4) for _, _, s in block],
        }
    return result


if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    rates = treasury()
    content = {
        "treasury": rates,
        "baa_spread": spreads(),
        "equity_premium": monthly("ERP (T12m)"),
        "long_rate": monthly("T.Bond Rate"),
        "asset_beta": betas(),
        "spread_shape": shapes(),
    }
    Market.model_validate(content)
    target = Path("data/normalized/market.json")
    target.write_text(json.dumps(content, indent=1))
    print(f"{target}: {len(rates)} rate days")
