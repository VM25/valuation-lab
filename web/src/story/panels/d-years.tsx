/* Panels for the two five-year scenes. */
import { Link } from 'react-router'
import { useState } from 'react'
import { Pairs, Years } from '../../charts/Years'
import { perShare } from '../../format'
import { Pick, Table } from '../../ui'
import { EBITDA } from '../../words'
import { day, money, word } from '../facts'
import type { Lines } from '../../types'
import type { PanelProps } from '.'
import './d.css'

const cashOrDebt = (v: number) => (Number(v.toFixed(1)) < 0 ? `${money(-v)} net cash` : money(v))
const SERIES = [
  ['netDebt', 'Net debt', cashOrDebt, 'Net debt, debt minus cash, $ million at each year end'],
  ['revenue', 'Sales', money, 'Sales, $ million'],
  ['ebitda', 'EBITDA', money, 'EBITDA, $ million'],
  ['netIncome', 'Net income', money, 'Net income, $ million'],
  ['eps', 'Per share', perShare, 'Earnings per share, dollars'],
] as const
type Id = (typeof SERIES)[number][0]
const short = (v: number) => `${v < 0 ? '\u2212' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}m`

export function Plan5Panel({ f }: PanelProps) {
  const { det } = f
  const [draw, setDraw] = useState<Id>('netDebt')
  const get = (id: Id) => (id === 'eps' ? [det.eps.combined, det.eps.alone] : [det.combined[id as keyof Lines], det.alone[id as keyof Lines]]) as [number[], number[]]
  const [with_, alone] = get(draw)
  const crossing = det.combined.netDebt.findIndex((v) => v < 0)
  return (
    <>
      <h2>The five years, figure by figure</h2>
      <p className="lead">
        {crossing === 0 ? `The plan holds more cash than debt from the first year.` : crossing > 0 ? `The plan shows more cash than debt by year ${word(crossing + 1)}.` : 'The plan still shows more debt than cash in year five.'} These are projections, not reported results.
      </p>
      <Pick name="p5" legend="Draw" options={SERIES.map((s) => [s[0], s[1]] as const)} value={draw} onChange={setDraw} />
      <Years height={260} label={SERIES.find((s) => s[0] === draw)![3]} format={draw === 'eps' ? perShare : short} lines={[
        { name: 'With the deal, on plan', values: with_ },
        { name: `${f.buyer} alone`, values: alone, dashed: true },
      ]} />
      {SERIES.map(([id, , fmt, caption]) => {
        const [a, b] = get(id)
        return <Table key={id} caption={caption} head={['Year', 'With the deal', `${f.buyer} alone`]} rows={a.map((v, i) => [i + 1, fmt(v), fmt(b[i]!)])} />
      })}
      <h3>Method and source</h3>
      <p className="note">Years count from {day(det.reference)}. The combined business includes planned savings, the cost of combining and interest on new borrowing. Net cash does not mean every loan was repaid. {EBITDA}</p>
      <p><a href={f.d.filing.url}>Merger filing, {day(f.d.filing.date)}</a></p>
      <p><Link to={`/deals/${f.d.id}#years`}>The full analysis of {f.d.target}</Link></p>
    </>
  )
}

export function SavingsPanel({ f }: PanelProps) {
  const { savings, costs } = f
  const lead = costs.findIndex((c, i) => savings[i]! >= c)
  const top = Math.max(...savings), from = savings.indexOf(top)
  return (
    <>
      <h2>All five years of savings and costs</h2>
      <p className="lead">
        {lead > 0 ? `Combining the businesses cost more than it saved until year ${word(lead + 1)}.` : lead === 0 ? 'Savings covered the cost of combining from the first year.' : 'The cost of combining stayed above the savings in all five years.'} The plan reaches {money(top)} a year in year {word(from + 1)}.
      </p>
      <Pairs savings={savings} costs={costs} format={(v) => `$${v.toFixed(v < 100 ? 1 : 0)}m`} />
      <Table caption="$ million in each year" head={['Year', 'Saved', 'Spent to combine']} rows={savings.map((s, i) => [i + 1, money(s), money(costs[i]!)])} foot={['Five years', money(savings.reduce((a, b) => a + b, 0)), money(costs.reduce((a, b) => a + b, 0))]} />
      <h3>What was assumed</h3>
      <p>The plan takes the amounts and timing the companies disclosed. Where they did not disclose the cost of combining, it is set at one year of savings. The wider estimates let delivery run from 40% to 120% of the amount, with delays up to 18 months.</p>
      <p className="note">Savings are one part of the change in shareholder value, not the whole gain. The price, new shares and borrowing cost count too.</p>
      <p><a href={f.d.filing.url}>Merger filing, {day(f.d.filing.date)}</a></p>
    </>
  )
}
