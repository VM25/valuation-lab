/* Panels opened from the first scenes: how risk was judged, how the buyer was valued, the closing figures, what better off means. */
import { Link } from 'react-router'
import { Tests, limitWords, verdicts } from '../../charts/Limits'
import { PartsStrip } from '../../charts/Strips'
import { Table } from '../../ui'
import { CASH_SHORTAGE, CLOSING, EBITDA, PLANNED_NOTE, REPORTED, TOLERANCE, TOLERANCES, TOLERANCE_NOTE } from '../../words'
import { TEST, TESTS, day, list, money, moneyLong, pct, pctShort, signed, word } from '../facts'
import type { PanelProps } from '.'
import './d.css'

const Filing = ({ f }: Pick<PanelProps, 'f'>) => <a href={f.d.filing.url}>Merger filing for {f.d.target}, {day(f.d.filing.date)}</a>

export function RiskPanel({ f, study, lib }: PanelProps) {
  const crossed = f.d.base.broken.reference.length
  return (
    <>
      <h2>How was risk judged?</h2>
      <p className="lead">Six limits cover possible losses for {f.buyer}&rsquo;s original shareholders and the ability of the combined business to carry debt. A deal stayed within the limits only by meeting all six.</p>
      <p>With the planned financing, {f.d.target} crossed {crossed ? word(crossed) : 'zero'} of the six Reference limits. Across the {word(study.deals.length)} deals, {study.crossed === study.deals.length ? `all ${word(study.crossed)}` : word(study.crossed)} crossed at least one limit.</p>
      <Tests reading={f.d.base} limits={lib.limits.reference} result={verdicts(f.d.base.broken.reference)} />
      <Table caption="The three sets of limits" head={['Risk measure', ...TOLERANCES.map((t) => TOLERANCE[t])]} rows={TESTS.map((c) => [TEST[c].name, ...TOLERANCES.map((t) => limitWords(c, lib.limits[t]).replace('at least ', 'min ').replace('at most ', 'max ').replace(' loss', ''))])} />
      <p>{TOLERANCE_NOTE}</p>
      <h3>How the figures were estimated</h3>
      <p>Each deal is estimated across many possible outcomes for sales, margins, savings and borrowing cost. Worst 5% means the average of the worst twentieth of outcomes. {CASH_SHORTAGE} {EBITDA} The debt limit applies at year ends from year three, and the interest limit every year.</p>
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
      <p className="lead">The estimated value to shareholders of {f.buyer} without the purchase was {moneyLong(f.buyerValue, 0)}, using only information public by {day(f.d.information)}.</p>
      <PartsStrip title={`${f.buyer} alone`} format={(n) => money(n, 0)} parts={[
        { name: `Agreed price for ${f.d.target}`, value: f.price, paint: 'price', text: money(f.price) },
        ...(f.buyerValue > f.price ? [{ name: 'The rest', value: f.buyerValue - f.price, paint: 'line' as const }] : []),
      ]} />
      <p>{pctShort(f.share)} compares two sizes. The percentage does not show how much cash {f.buyer} spent.</p>
      <Table caption="The forecast behind the estimate, $ million" head={['Year', 'Sales', 'EBITDA']} rows={f.det.alone.revenue.map((v, i) => [i + 1, money(v), money(f.det.alone.ebitda[i]!)])} />
      <h3>How the figures were estimated</h3>
      <p>The cash the business was forecast to produce, discounted at a required return of {pct(a.requiredReturn, 2)}, plus cash and less debt. Only information public by the filing date is used. {a.forecast ? 'The forecast is management\u2019s, from the filing.' : 'The filing gave no usable forecast for the buyer, so recent results and sector growth are used instead.'} Years count from {day(f.det.reference)}. {EBITDA}</p>
      {f.estimatedQuote && <p className="note">{f.d.acquirer}&rsquo;s share price before the announcement was estimated from a filed average or range.</p>}
      <p><Filing f={f} /></p>
    </>
  )
}

export function ClosingPanel({ f }: PanelProps) {
  const { uses, sources, d } = f
  const zero = ([['debt to repay', uses.redemption], ['new shares', sources.stock], ['borrowing', sources.debt], ['cash', sources.cash]] as const).filter(([, v]) => Number(v.toFixed(1)) === 0)
  return (
    <>
      <h2>Planned and reported closing figures</h2>
      <p className="lead">Before closing, the expected cost was {moneyLong(f.closing)}: the price of {f.d.target}{uses.redemption > 0 ? `, ${f.d.target} debt to repay` : ''} and estimated fees.</p>
      <PartsStrip title="Planned payments" parts={[
        { name: 'Price of the shares', value: uses.price, paint: 'price' },
        { name: 'Debt to repay', value: uses.redemption, paint: 'pale' },
        { name: 'Estimated fees', value: uses.fees, paint: 'fees' },
      ]} />
      <PartsStrip title="Planned funding" scale={f.closing} parts={[
        { name: 'Cash', value: sources.cash, paint: 'cash' },
        { name: 'Borrowing', value: sources.debt, paint: 'debt' },
        { name: 'New shares', value: sources.stock, paint: 'stock' },
      ]} />
      {zero.length > 0 && <p className="note">Zero in the plan, so not drawn: {list(zero.map(([n]) => n))}.</p>}
      {d.closing.length > 0 && <p>On these terms, the estimates show {list(d.closing.map((c) => CLOSING[c]!))}. The deal did close: the estimates leave {f.d.target} cash out of the funding, so a completed deal can fall short of the minimum.</p>}
      <p className="note">Each figure is rounded to one decimal, so a total can differ from the sum of the rounded parts by 0.1.</p>
      <h3>Reported after closing</h3>
      <p>{REPORTED[d.id]?.full}</p>
      <p className="note">Source: {REPORTED[d.id]?.source}. {PLANNED_NOTE}</p>
      <h3>Source of the planned figures</h3>
      <p><Filing f={f} /></p>
    </>
  )
}

export function BetterPanel({ f }: PanelProps) {
  const word_ = f.plan < 0 ? 'worse' : 'better'
  const held = (f.buyerValue * f.plan) / 100
  return (
    <>
      <h2>How is the {word_ === 'better' ? 'gain' : 'loss'} measured?</h2>
      <p className="lead">The value held by {f.buyer}&rsquo;s original shareholders with the purchase is compared with the value held without the purchase, under the same business conditions.</p>
      <p className="d-big">{signed(f.plan)}</p>
      <p>The difference is shown as a share of {f.buyer}&rsquo;s estimated value without the deal, {money(f.buyerValue, 0)}. On plan, the difference is about {money(Math.abs(held), 0)} {word_ === 'better' ? 'more' : 'less'}.</p>
      {f.det.sources.stock > 0 && <p>With new shares planned, original shareholders would keep {pct(f.det.ownership)} of the combined business, and only the value of that portion is counted.</p>}
      <Table caption="Different measures of the change" head={['Measure', 'Change']} rows={[
        ['On plan: every forecast and saving achieved', signed(f.plan)],
        ['Average of all outcomes', signed(f.d.base.average)],
        ...(f.d.market ? [['On plan, at market share prices', signed(f.d.market.planned)]] : []),
      ]} />
      <p className="note">These figures are estimates, not reported results or market returns. The plan assumes the forecasts and the announced savings are achieved.</p>
      <h3>How the figures were estimated</h3>
      <p>Forecast cash is discounted at each company&rsquo;s required return. Debt is counted, and new shares dilute original shareholders. <Link to="/assumptions">Assumptions and sources</Link></p>
      <p><Filing f={f} /></p>
    </>
  )
}
