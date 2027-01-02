/* Panels opened from the first scenes: how risk was judged, how the buyer was valued, the closing figures, what better off means. */
import { Link } from 'react-router'
import { Tests, limitWords, verdicts } from '../../charts/Limits'
import { PartsStrip } from '../../charts/Strips'
import { Table } from '../../ui'
import { CASH_SHORTAGE, CLOSING, EBITDA, TOLERANCE, TOLERANCES, TOLERANCE_NOTE } from '../../words'
import { TEST, TESTS, day, list, money, moneyLong, pct, pctShort, signed, word } from '../facts'
import type { PanelProps } from '.'
import './d.css'

const Filing = ({ f }: Pick<PanelProps, 'f'>) => <a href={f.d.filing.url}>Merger filing for {f.d.target}, {day(f.d.filing.date)}</a>

export function RiskPanel({ f, study, lib }: PanelProps) {
  const crossed = f.d.base.broken.reference.length
  return (
    <>
      <h2>How was risk judged?</h2>
      <p className="lead">By six tests on what {f.buyer}&rsquo;s original shareholders stood to lose and on whether the combined business could carry its debt. A deal stayed inside only if it met all six.</p>
      <p>With its original financing, {f.d.target} crossed {crossed ? word(crossed) : 'none'} of them at the usual limits. Across the {word(study.deals.length)} deals, {study.crossed === study.deals.length ? `all ${word(study.crossed)}` : word(study.crossed)} crossed at least one.</p>
      <Tests reading={f.d.base} limits={lib.limits.reference} result={verdicts(f.d.base.broken.reference)} />
      <Table caption="The limits, as chosen for this study" head={['Test', ...TOLERANCES.map((t) => TOLERANCE[t])]} rows={TESTS.map((c) => [TEST[c].name, ...TOLERANCES.map((t) => limitWords(c, lib.limits[t]).replace('at least ', 'min ').replace('at most ', 'max ').replace(' loss', ''))])} />
      <p>{TOLERANCE_NOTE}</p>
      <h3>Method</h3>
      <p>Each deal is tried across many possible futures for sales, margins, savings and borrowing cost. Worst 5% means the average of the worst one twentieth of those outcomes. {CASH_SHORTAGE} {EBITDA} Debt is tested at year ends from year three, interest cover every year.</p>
      <p><Filing f={f} /></p>
      <p><Link to="/assumptions">Assumptions and sources</Link></p>
    </>
  )
}

export function ValuePanel({ f }: PanelProps) {
  const a = f.det.acquirer
  return (
    <>
      <h2>How was {f.buyer} valued?</h2>
      <p className="lead">As what it was estimated to be worth to its shareholders if it stayed on its own: {moneyLong(f.buyerValue, 0)}, using only what was public by {day(f.d.information)}.</p>
      <PartsStrip title={`${f.buyer} on its own`} format={(n) => money(n, 0)} parts={[
        { name: `Price paid for ${f.d.target}`, value: f.price, paint: 'price', text: money(f.price) },
        ...(f.buyerValue > f.price ? [{ name: 'The rest', value: f.buyerValue - f.price, paint: 'line' as const }] : []),
      ]} />
      <p>{pctShort(f.share)} compares two sizes. It says nothing about how much of {f.buyer}&rsquo;s cash was spent.</p>
      <Table caption="The forecast behind the estimate, $ million" head={['Year', 'Sales', 'EBITDA']} rows={f.det.alone.revenue.map((v, i) => [i + 1, money(v), money(f.det.alone.ebitda[i]!)])} />
      <h3>Method</h3>
      <p>The cash the business was forecast to produce, discounted at a required return of {pct(a.requiredReturn, 2)}, plus its cash and less its debt. The filing date sets what was known. {a.forecast ? 'The forecast is management\u2019s, from the filing.' : 'The filing gave no usable forecast for the buyer, so recent results and sector growth stand in.'} Years count from {day(f.det.reference)}. {EBITDA}</p>
      {f.estimatedQuote && <p className="note">{f.d.acquirer}&rsquo;s share price before the announcement was estimated from a filed average or range.</p>}
      <p><Filing f={f} /></p>
    </>
  )
}

export function ClosingPanel({ f }: PanelProps) {
  const { uses, sources, d } = f
  const zero = ([['debt repaid', uses.redemption], ['new shares', sources.stock], ['borrowing', sources.debt], ['cash', sources.cash]] as const).filter(([, v]) => Number(v.toFixed(1)) === 0)
  return (
    <>
      <h2>The closing figures</h2>
      <p className="lead">{f.buyer} needed {moneyLong(f.closing)}: the price of {f.d.target}, {uses.redemption > 0 ? `the debt ${f.d.target} owed and ` : 'and '}fees.</p>
      <PartsStrip title="Payments" parts={[
        { name: 'Price of the shares', value: uses.price, paint: 'price' },
        { name: 'Debt repaid', value: uses.redemption, paint: 'pale' },
        { name: 'Fees', value: uses.fees, paint: 'fees' },
      ]} />
      <PartsStrip title="Funding" scale={f.closing} parts={[
        { name: 'Cash', value: sources.cash, paint: 'cash' },
        { name: 'Borrowing', value: sources.debt, paint: 'debt' },
        { name: 'New shares', value: sources.stock, paint: 'stock' },
      ]} />
      {zero.length > 0 && <p className="note">Zero here, so not drawn: {list(zero.map(([n]) => n))}.</p>}
      {d.closing.length > 0 && <p>As funded, the study estimates {list(d.closing.map((c) => CLOSING[c]!))}. The deal did close: the study leaves {f.d.target}&rsquo;s own cash out of the funding, which is one reason a completed deal can fall short of the minimum.</p>}
      <p className="note">Each figure is rounded to one decimal, so a total can differ from the sum of the rounded parts by 0.1. The export does not adjust any part to hide this.</p>
      <h3>Source</h3>
      <p><Filing f={f} /></p>
    </>
  )
}

export function BetterPanel({ f }: PanelProps) {
  const word_ = f.plan < 0 ? 'worse' : 'better'
  const held = (f.buyerValue * f.plan) / 100
  return (
    <>
      <h2>What does {word_} off mean?</h2>
      <p className="lead">It compares what {f.buyer}&rsquo;s original shareholders would hold with the purchase against what they would hold without it, under the same business conditions.</p>
      <p className="d-big">{signed(f.plan)}</p>
      <p>The difference is shown as a share of {f.buyer}&rsquo;s estimated value on its own, {money(f.buyerValue, 0)}. On this plan it is about {money(Math.abs(held), 0)} {word_ === 'better' ? 'more' : 'less'}.</p>
      {f.det.sources.stock > 0 && <p>Because new shares were issued, the original shareholders keep {pct(f.det.ownership)} of the combined business, and only that share counts as theirs.</p>}
      <Table caption="Three different readings" head={['Reading', 'Change']} rows={[
        ['On plan: every forecast and saving achieved', signed(f.plan)],
        ['Average of all outcomes', signed(f.d.base.average)],
        ...(f.d.market ? [['On plan, at market share prices', signed(f.d.market.planned)]] : []),
      ]} />
      <p className="note">None of these is a reported result or a market return. The plan assumes the forecasts and the announced savings are achieved.</p>
      <h3>Method</h3>
      <p>Forecast cash is discounted at each company&rsquo;s required return. Debt is counted, and new shares dilute the original holders. <Link to="/assumptions">Assumptions and sources</Link></p>
      <p><Filing f={f} /></p>
    </>
  )
}
