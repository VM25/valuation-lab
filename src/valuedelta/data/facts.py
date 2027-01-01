"""Company-reported facts as they stood in public on a given date."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date, timedelta
from pathlib import Path

import duckdb
import pandas as pd

CONCEPTS: dict[str, tuple[str, ...]] = {
    "revenue": (
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "SalesRevenueNet",
        "Revenues",
        "SalesRevenueGoodsNet",
        "RevenueFromContractWithCustomerIncludingAssessedTax",
    ),
    "operating_income": ("OperatingIncomeLoss",),
    "pretax_income": (
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic",
    ),
    "income_tax": ("IncomeTaxExpenseBenefit",),
    "net_income": ("NetIncomeLoss", "ProfitLoss"),
    "depreciation_amortization": (
        "DepreciationDepletionAndAmortization",
        "DepreciationAndAmortization",
        "DepreciationAmortizationAndAccretionNet",
    ),
    "depreciation": ("Depreciation", "DepreciationNonproduction"),
    "amortization": ("AmortizationOfIntangibleAssets",),
    "impairment": (
        "GoodwillAndIntangibleAssetImpairment",
        "GoodwillImpairmentLoss",
        "AssetImpairmentCharges",
    ),
    "stock_compensation": ("ShareBasedCompensation", "AllocatedShareBasedCompensationExpense"),
    "capex": (
        "PaymentsToAcquirePropertyPlantAndEquipment",
        "PaymentsToAcquireProductiveAssets",
    ),
    "operating_cash": (
        "NetCashProvidedByUsedInOperatingActivities",
        "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
    ),
    "interest": ("InterestExpense", "InterestExpenseDebt", "InterestAndDebtExpense"),
    "dividends": ("PaymentsOfDividendsCommonStock", "PaymentsOfDividends"),
    "cash": (
        "CashAndCashEquivalentsAtCarryingValue",
        "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
    ),
    "short_investments": (
        "ShortTermInvestments",
        "AvailableForSaleSecuritiesCurrent",
        "MarketableSecuritiesCurrent",
        "AvailableForSaleSecuritiesDebtSecuritiesCurrent",
    ),
    "receivables": (
        "AccountsReceivableNetCurrent",
        "ReceivablesNetCurrent",
        "AccountsNotesAndLoansReceivableNetCurrent",
    ),
    "inventory": ("InventoryNet",),
    "payables": ("AccountsPayableCurrent", "AccountsPayableTradeCurrent"),
    "fixed_assets": ("PropertyPlantAndEquipmentNet",),
    "goodwill": ("Goodwill",),
    "intangibles": (
        "IntangibleAssetsNetExcludingGoodwill",
        "FiniteLivedIntangibleAssetsNet",
        "OtherIntangibleAssetsNet",
    ),
    "assets": ("Assets",),
    "equity": (
        "StockholdersEquity",
        "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
    ),
    "long_debt": ("LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations"),
    "current_debt": (
        "DebtCurrent",
        "LongTermDebtCurrent",
        "LongTermDebtAndCapitalLeaseObligationsCurrent",
    ),
    "total_debt": ("LongTermDebt", "DebtInstrumentCarryingAmount"),
    "short_borrowings": ("ShortTermBorrowings", "CommercialPaper"),
    "deferred_tax": (
        "DeferredTaxLiabilitiesNoncurrent",
        "DeferredIncomeTaxLiabilitiesNet",
        "DeferredTaxLiabilities",
    ),
    "maturity_1": ("LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths",),
    "maturity_2": ("LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo",),
    "maturity_3": ("LongTermDebtMaturitiesRepaymentsOfPrincipalInYearThree",),
    "maturity_4": ("LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFour",),
    "maturity_5": ("LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFive",),
    "shares_outstanding": ("EntityCommonStockSharesOutstanding", "CommonStockSharesOutstanding"),
    "diluted_shares": ("WeightedAverageNumberOfDilutedSharesOutstanding",),
}


class FactStore:
    """Read-only view over the bulk facts files with a hard public-date limit."""

    def __init__(self, root: Path, as_of: date) -> None:
        self.as_of = as_of
        self.pattern = str(root if root.is_file() else root / "facts_part_*.parquet")
        self.connection = duckdb.connect()

    def load(self, ciks: Sequence[int], concepts: Sequence[str] | None = None) -> pd.DataFrame:
        names = list(concepts or CONCEPTS)
        rows = [(tag, c, rank) for c in names for rank, tag in enumerate(CONCEPTS[c])]
        tags = pd.DataFrame(rows, columns=["tag", "concept", "rank"])
        self.connection.register("tags", tags)
        keys = ",".join(f"'{c:010d}'" for c in ciks)
        frame = self.connection.execute(
            f"""
            select f.cik, t.concept, t.rank, f.tag, f.unit, f.val, f.start_date, f.end_date,
                   f.accn, f.form, f.filed_date
            from read_parquet('{self.pattern}') f join tags t using (tag)
            where f.cik in ({keys}) and f.filed_date <= ? and f.end_date <= ?
              and f.unit in ('USD', 'shares')
            """,
            [self.as_of.isoformat(), self.as_of.isoformat()],
        ).df()
        frame["start"] = pd.to_datetime(frame["start_date"], errors="coerce")
        frame["end"] = pd.to_datetime(frame["end_date"], errors="coerce")
        frame["filed"] = pd.to_datetime(frame["filed_date"])
        frame["days"] = (frame["end"] - frame["start"]).dt.days + 1
        return frame


def _latest_version(frame: pd.DataFrame) -> pd.DataFrame:
    """Preferred tag first, then the most recently filed value for each period."""
    ordered = frame.sort_values(["rank", "filed"], ascending=[True, False])
    return ordered.drop_duplicates(["cik", "concept", "end"])


def annual(frame: pd.DataFrame) -> pd.DataFrame:
    """Full-year flows and year-end balances, one row per company and fiscal year end."""
    flows = _latest_version(frame[frame["days"].between(350, 380)])
    wide = flows.pivot(index=["cik", "end"], columns="concept", values="val")
    stocks = _latest_version(frame[frame["start"].isna()])
    points = stocks.pivot(index=["cik", "end"], columns="concept", values="val")
    joined = wide.join(points, how="left", suffixes=("", "_point"))
    return joined.dropna(subset=["revenue"]).sort_index()


def latest_balances(frame: pd.DataFrame, cik: int) -> pd.DataFrame:
    """Most recent reported balance for each concept with its date and filing."""
    own = frame[(frame["cik"] == f"{cik:010d}") & frame["start"].isna()]
    last = own["end"].max()
    recent = own[own["end"] >= last - timedelta(days=400)]
    ordered = recent.sort_values(["end", "rank", "filed"], ascending=[False, True, False])
    first = ordered.drop_duplicates("concept").set_index("concept")
    columns = ["val", "unit", "tag", "end_date", "accn", "form", "filed_date"]
    table: pd.DataFrame = first[columns]
    return table
