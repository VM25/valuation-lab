"""Turns a dated case record and public facts into model inputs by one fixed set of rules."""

from __future__ import annotations

import tomllib
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import date, timedelta
from itertools import pairwise
from pathlib import Path

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, model_validator

from valuedelta.data.facts import FactStore, annual, latest_balances, run_rate, trailing
from valuedelta.data.market import Market, MarketInputs
from valuedelta.financials.operating import OperatingPlan
from valuedelta.financing.schedule import CreditPolicy
from valuedelta.transactions.accounting import PurchaseAllocation
from valuedelta.transactions.deal import Company, Deal, Terms
from valuedelta.transactions.synergy import SynergyPlan
from valuedelta.types import FADE, HORIZON, InvalidInputError
from valuedelta.valuation.market_view import at_market_margin

LONG_RUN_GROWTH = 0.025
TAX_RANGE = (0.20, 0.35)
LARGE_EQUITY = 5000.0
STRUCTURAL_CHANGE = 0.15
LEVERAGE_CAP = 4.5
ISSUANCE_CAP = 0.5
QUARTER_GAP = timedelta(days=35)


class Record(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")


class Forecast(Record):
    """Management projections as disclosed, by fiscal year end."""

    ends: tuple[date, ...]
    revenue: tuple[float, ...]
    ebitda: tuple[float, ...]
    free_cash_flow: tuple[float, ...] | None = None
    stock_compensation_deducted: bool = True
    source: str

    @model_validator(mode="after")
    def _lengths(self) -> Forecast:
        sizes = {len(self.ends), len(self.revenue), len(self.ebitda)}
        if self.free_cash_flow is not None:
            sizes.add(len(self.free_cash_flow))
        if len(sizes) != 1:
            raise InvalidInputError("forecast lines need the same number of years")
        return self


class CompanyRecord(Record):
    name: str
    cik: int
    industry: str
    forecast: Forecast | None = None
    revolver: float = Field(ge=0)
    other_claims: float = 0.0
    values: dict[str, float] = {}
    """Filed values that the tagged data lacks or states on a different basis."""
    maturities: tuple[float, ...] | None = None
    notes: dict[str, str] = {}
    balance_date: date | None = None
    """Own quarter-end where it falls up to a month after the reference date."""


class Consideration(Record):
    cash_per_share: float = Field(default=0.0, ge=0)
    exchange_ratio: float = Field(default=0.0, ge=0)
    target_shares: float = Field(gt=0)
    awards: float = Field(default=0.0, ge=0)
    """Value of target awards settled or replaced, beyond ``target_shares``."""
    quote: float = Field(gt=0)
    quote_date: date
    cash_on_hand: float = Field(default=0.0, ge=0)
    """Balance sheet cash applied to the price rather than to fees or redemptions."""

    @property
    def price(self) -> float:
        per_share = self.cash_per_share + self.exchange_ratio * self.quote
        return self.target_shares * per_share + self.awards

    @property
    def weights(self) -> tuple[float, float, float]:
        stock = self.target_shares * self.exchange_ratio * self.quote
        cash = self.target_shares * self.cash_per_share
        if cash > 0:
            cash += self.awards
        else:
            stock += self.awards
        if self.cash_on_hand > cash + 1e-9:
            raise InvalidInputError("cash on hand exceeds the cash owed to target holders")
        total = self.price
        return self.cash_on_hand / total, (cash - self.cash_on_hand) / total, stock / total


class CaseRecord(Record):
    case_id: str
    title: str
    structure: str
    announced: date
    cutoff: date
    reference_date: date
    acquirer: CompanyRecord
    target: CompanyRecord
    consideration: Consideration
    fees: float = Field(ge=0)
    redemption: float = Field(ge=0)
    synergy: SynergyPlan
    allocation: PurchaseAllocation
    later_quote: float | None = None
    """Acquirer price shortly before the cutoff, for sensitivity only."""
    target_quote: float | None = None
    """Target price on the last day unaffected by the offer."""
    sources: dict[str, str]

    @model_validator(mode="after")
    def _order(self) -> CaseRecord:
        if not self.reference_date < self.cutoff or not self.announced <= self.cutoff:
            raise InvalidInputError("dates must run reference, announcement, cutoff")
        if self.consideration.quote_date > self.cutoff:
            raise InvalidInputError("the reference quote postdates the cutoff")
        for company in (self.acquirer, self.target):
            gap = (company.balance_date or self.reference_date) - self.reference_date
            if not timedelta(0) <= gap <= QUARTER_GAP:
                raise InvalidInputError(f"{company.name}: quarter-end is not near the reference")
            # Filed results replace any projection of a year that is already over.
            if company.forecast and min(company.forecast.ends) <= self.reference_date:
                raise InvalidInputError(f"{company.name}: a forecast year has already ended")
        return self


def read_case(path: Path) -> CaseRecord:
    return CaseRecord.model_validate(tomllib.loads(path.read_text()))


def _later(day: date, years: int) -> date:
    try:
        return day.replace(year=day.year + years)
    except ValueError:
        return day.replace(year=day.year + years, day=28)


def calendarize(years: Mapping[date, float], reference: date) -> list[float]:
    """Amounts for the year ending on the reference date and each following full year."""
    ends = sorted(years)
    tolerance = timedelta(days=10)
    values: list[float] = []
    for k in range(HORIZON + 1):
        close = _later(reference, k)
        match = [e for e in ends if abs(e - close) <= tolerance]
        if match:
            values.append(years[match[0]])
            continue
        before = [e for e in ends if e < close]
        after = [e for e in ends if e > close]
        if not before or not after or (after[0] - before[-1]).days > 380:
            break
        share = (close - before[-1]).days / 365
        values.append(years[before[-1]] * (1 - share) + years[after[0]] * share)
    return values


def extend(growth: Sequence[float], long_run: float) -> tuple[float, ...]:
    """Carry growth in even steps from the last forecast year to the long-run rate."""
    known = list(growth)[:HORIZON]
    last, count = known[-1], len(known)
    step = (long_run - last) / (HORIZON + FADE - count)
    return tuple(known + [last + step * (i + 1) for i in range(HORIZON - count)])


def stepped_maturities(table: Sequence[float], debt: float) -> tuple[float, ...]:
    total = sum(table)
    scale = min(1.0, debt / total) if total > 0 else 1.0
    return tuple(float(x) * scale for x in table)


def _dated(series: pd.Series[float]) -> dict[date, float]:
    days = pd.DatetimeIndex(series.index).date
    return dict(zip(days, series.to_numpy(float).tolist(), strict=True))


def filed_debt(balances: pd.DataFrame) -> float:
    """Long-term plus current debt, leaving out a current part that is older or repaid."""
    if "long_debt" not in balances.index:
        names = ["total_debt", "current_debt"]
        found = [float(balances["val"][n]) for n in names if n in balances.index]
        return found[0] / 1e6 if found else 0.0
    day = str(balances["end_date"]["long_debt"])
    total = float(balances["val"]["long_debt"])
    for name in ("current_debt", "short_borrowings"):
        if name in balances.index and str(balances["end_date"][name]) >= day:
            total += float(balances["val"][name])
            break
    return total / 1e6


@dataclass(frozen=True)
class CompanyInputs:
    company: Company
    """Model inputs with every rule applied."""
    filed: dict[str, float]
    """Balances and ratios the inputs were built from, USD millions."""
    disclosed_cash_flow: tuple[float, ...] | None
    unproven: bool = False
    """No forecast and an operating loss before impairments in the last three years."""


@dataclass(frozen=True)
class Case:
    record: CaseRecord
    deal: Deal
    acquirer: CompanyInputs
    target: CompanyInputs
    market: MarketInputs


def _company(
    record: CompanyRecord,
    frame: pd.DataFrame,
    reference: date,
    required_return: float,
    growth: float,
    long_run: float,
) -> CompanyInputs:
    key = f"{record.cik:010d}"
    # Share counts on report covers postdate the balance sheet by design.
    closing = record.balance_date or reference
    dated = frame["start"].notna() | (frame["concept"] == "shares_outstanding")
    limit = pd.Timestamp(closing) + pd.Timedelta(days=10)
    frame = frame[dated | (frame["end"] <= limit)]
    history = pd.DataFrame(annual(frame).xs(key, level=0)) / 1e6
    history = history.reindex(columns=sorted({*history.columns, *_HISTORY}))
    noncash = history["depreciation_amortization"].fillna(
        history["depreciation"].fillna(0) + history["amortization"].fillna(0)
    )
    history["ebitda"] = history["operating_income"] + noncash + history["impairment"].fillna(0)
    own = history["depreciation"].fillna(noncash - history["amortization"].fillna(0))
    recent = history.tail(3)
    sales = recent["revenue"]
    filed = latest_balances(frame, record.cik)
    balance = {str(k): float(v) / 1e6 for k, v in filed["val"].items()} | record.values

    def need(name: str) -> float:
        if name not in balance:
            raise InvalidInputError(f"{record.name}: no filed value for {name}")
        return balance[name]

    def part(name: str) -> float:
        value = record.values.get(f"trailing_{name}")
        if value is not None:
            return value
        found = trailing(frame, record.cik, name, closing)
        return (found or 0.0) / 1e6

    last_year = float(history["revenue"].iloc[-1])
    twelve = part("revenue") or last_year
    if record.forecast is not None:
        f = record.forecast
        share = float((history["stock_compensation"] / history["revenue"]).iloc[-1])
        burden = 0.0 if f.stock_compensation_deducted else share
        if not np.isfinite(burden):
            raise InvalidInputError(f"{record.name}: stock compensation is needed but not filed")
        revenue, profit = _dated(history["revenue"]), _dated(history["ebitda"])
        for end, r, e in zip(f.ends, f.revenue, f.ebitda, strict=True):
            for old in [d for d in revenue if abs((d - end).days) <= 10]:
                del revenue[old], profit[old]
            revenue[end], profit[end] = r, e - burden * r
        dated_revenue = calendarize(revenue, reference)
        dated_profit = calendarize(profit, reference)
        base = dated_revenue[0]
        pace = [b / a - 1 for a, b in pairwise(dated_revenue)]
        margins = [p / r for p, r in zip(dated_profit[1:], dated_revenue[1:], strict=True)]
        path = extend(pace, long_run)
    else:
        base = twelve
        path = extend((growth,), long_run)
        average = float(recent["ebitda"].sum() / sales.sum())
        if abs(twelve / last_year - 1) > STRUCTURAL_CHANGE:
            income, charge = part("operating_income"), part("impairment")
            average = (income + part("depreciation_amortization") + charge) / twelve
        margins = [record.values.get("margin", average)]
    margins = (margins + [margins[-1]] * HORIZON)[:HORIZON]

    depreciation = record.values.get("depreciation_share", float(own.tail(3).sum() / sales.sum()))
    capex = record.values.get("capex_share", float(recent["capex"].sum() / sales.sum()))
    working = need("receivables") + balance.get("inventory", 0.0) - need("payables")
    profitable = recent[recent["pretax_income"] > 0]
    rate = (
        float(profitable["income_tax"].sum() / profitable["pretax_income"].sum())
        if len(profitable)
        else 0.25
    )
    rate = float(np.clip(record.values.get("tax_rate", rate), *TAX_RANGE))
    debt = balance.get("debt", filed_debt(filed))
    cash = need("cash") + balance.get("short_investments", 0.0)
    paid = part("interest") or float(history["interest"].iloc[-1])
    cost = record.values.get("debt_rate", paid / debt if debt > 0 else 0.0)
    if debt > 0 and not np.isfinite(cost):
        raise InvalidInputError(f"{record.name}: interest is needed but not filed")
    table_five = record.maturities or tuple(balance.get(f"maturity_{i}", 0.0) for i in range(1, 6))
    # The last fiscal year can include a one-off payment that will not recur.
    paid_out = run_rate(frame, record.cik, "dividends", closing)
    last_paid = float(np.nan_to_num(history["dividends"].iloc[-1]))
    dividends = last_paid if paid_out is None else paid_out / 1e6
    company = Company(
        name=record.name,
        plan=OperatingPlan(
            revenue_base=base,
            growth=path,
            margin=tuple(margins),
            depreciation=(depreciation,) * HORIZON,
            capex=(capex,) * HORIZON,
            nwc_intensity=float(np.clip(working / base, -0.5, 1.0)),
            tax_rate=rate,
            terminal_growth=long_run,
        ),
        required_return=required_return,
        cash=cash,
        debt=debt,
        debt_rate=float(np.clip(cost, 0.01, 0.10)) if debt > 0 else 0.0,
        maturities=stepped_maturities(table_five, debt),
        revolver=record.revolver,
        other_claims=record.other_claims,
        dividends=balance.get("dividends", dividends),
        shares=need("shares_outstanding"),
    )
    disclosed = record.forecast.free_cash_flow if record.forecast else None
    before_impairment = recent["operating_income"] + recent["impairment"].fillna(0)
    unproven = record.forecast is None and bool((before_impairment < 0).any())
    amortization = part("amortization") or float(np.nan_to_num(history["amortization"].iloc[-1]))
    memo = {"trailing_revenue": twelve, "trailing_amortization": amortization}
    return CompanyInputs(company, balance | memo, disclosed, unproven)


_HISTORY = (
    "revenue",
    "operating_income",
    "depreciation",
    "amortization",
    "depreciation_amortization",
    "impairment",
    "capex",
    "stock_compensation",
    "pretax_income",
    "income_tax",
    "interest",
    "dividends",
)


def interest_cap(cutoff: date, ebitda: float, operating_income: float) -> float | None:
    """U.S. limit on deductible interest in force at the cutoff, as a share of EBITDA."""
    if cutoff.year < 2018:
        return None
    if cutoff.year < 2022:
        return 0.30
    return 0.30 * float(np.clip(operating_income / ebitda, 0.0, 1.0))


def build(record: CaseRecord, facts: Path, market: Market, sector_growth: float) -> Case:
    store = FactStore(facts, record.cutoff)
    frame = store.load([record.acquirer.cik, record.target.cik])
    quote = record.consideration.quote
    balances = latest_balances(frame, record.acquirer.cik)["val"]
    default = float(balances.get("shares_outstanding", 0.0)) / 1e6
    shares = record.acquirer.values.get("shares_outstanding", default)
    large = shares * quote >= LARGE_EQUITY
    own = market.as_of(record.cutoff, record.acquirer.industry, large)
    other = market.as_of(record.cutoff, record.target.industry, large)
    long_run = min(LONG_RUN_GROWTH, own.long_rate)
    a, t = (
        _company(c, frame, record.reference_date, m.required_return, sector_growth, long_run)
        for c, m in ((record.acquirer, own), (record.target, other))
    )
    if t.unproven:
        raise InvalidInputError(f"{record.target.name}: a target needs a forecast or profits")

    def credit(company: Company) -> CreditPolicy:
        margin, worn = company.plan.margin[0], company.plan.depreciation[0]
        return CreditPolicy(
            base_rate=own.risk_free,
            table=own.table,
            flat_spread=own.baa_spread,
            interest_cap=interest_cap(record.cutoff, margin, margin - worn) if margin > 0 else 0.0,
        )

    if a.unproven:
        a = replace(a, company=at_market_margin(a.company, credit(a.company), quote))
    price, weights = record.consideration.price, record.consideration.weights
    issued = weights[2] * price / quote / a.company.shares
    borrowed = a.company.debt + t.company.debt - record.redemption + weights[1] * price
    borrowed += max(record.fees + record.redemption - a.company.cash, 0.0)
    profit = sum(
        c.company.plan.revenue_base * (1 + c.company.plan.growth[0]) * c.company.plan.margin[0]
        for c in (a, t)
    )
    deal = Deal(
        deal_id=record.case_id,
        acquirer=a.company,
        target=t.company,
        synergy=record.synergy,
        terms=Terms(
            price=price,
            weights=weights,
            reference_quote=quote,
            fees=record.fees,
            redemption=record.redemption,
            retired_claim=min(record.redemption, t.company.debt),
            # Committed financing shows that access reached at least the proposed level.
            closing_leverage_cap=max(LEVERAGE_CAP, borrowed / profit),
            issuance_cap=max(ISSUANCE_CAP, issued),
        ),
        credit=credit(a.company),
    )
    return Case(record, deal, a, t, own)
