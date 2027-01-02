/* Panels for the ways to pay and the estimated maximum. */
import { Link } from 'react-router'
import { limitShort, readingWords } from '../../charts/Limits'
import { Ruler } from '../../charts/Strips'
import { about, aboutLong, floorMultiple, splitText } from '../../format'
import { Mark, MarkKey, Table } from '../../ui'
import { CLOSING, TOLERANCE, TOLERANCES, between } from '../../words'
import { PAID, TEST, TESTS, cap, day, list, mixKey, mixWords, money, moneyLong, pct, usedMix, word } from '../facts'
import { useStory } from '../store'
import type { Mix, Point, Tolerance } from '../../types'
import type { PanelProps } from '.'
import './d.css'

const broken = (p: Point, t: Tolerance) => (p.unfunded ? [] : p.tolerance[t].broken)

export function WhyPanel({ f, lib, rows, arg, retry }: PanelProps) {
  const s = useStory()
  const asked = arg?.split('-').map(Number)
  const mix: Mix = asked?.length === 3 && asked.every(Number.isFinite) ? (asked as Mix) : (s.mix ?? f.example?.mix ?? [30, 30, 40])
  if (!rows)
    return (
      <>
        <h2>Why this result?</h2>
        <p>The figures for the ways to pay for {f.d.target} have not loaded yet. No figures are shown until loading succeeds.</p>
        <button type="button" className="act" onClick={retry}>Try again</button>
      </>
    )
  const limits = s.limits, set = lib.limits[limits]
  const row = rows[s.price]!, paid = rows[PAID]!
  const cell = row.cells.get(mixKey(mix)), base = paid.cells.get(mixKey(mix))
  if (!cell || !base) return (<><h2>Why this result?</h2><p>The chosen split is not among the 66 shown.</p></>)
  const p = cell.point, q = base.point
  const names = (a: typeof TESTS) => list(a.map((c) => TEST[c].short))
  const why = p.unfunded
    ? `The split could not be funded: ${list(p.unfunded.map((u) => CLOSING[u] ?? u))}.`
    : cell.outcome === 'met' ? 'All six risk limits were met.'
    : cell.outcome === 'close' ? `The result is too close to call${p.tolerance[limits].open.length ? ` on ${names(p.tolerance[limits].open)}` : ''}.`
    : broken(p, limits).length ? `The split crossed ${word(broken(p, limits).length)} ${broken(p, limits).length === 1 ? 'limit' : 'limits'}: ${names(broken(p, limits))}.` : `Closing fell short: ${list(p.closing.map((c) => CLOSING[c] ?? c))}.`
  const gone = broken(q, limits).filter((c) => !broken(p, limits).includes(c))
  const come = broken(p, limits).filter((c) => !broken(q, limits).includes(c))
  const change = s.price === PAID || p.unfunded || q.unfunded ? null
    : gone.length || come.length
      ? `Against the agreed price, ${[gone.length && `${names(gone)} no longer ${gone.length === 1 ? 'crosses the limit' : 'cross the limits'}`, come.length && `${names(come)} now ${come.length === 1 ? 'crosses' : 'cross'}`].filter(Boolean).join(' and ')}.`
      : 'The same limits are crossed as at the agreed price.'
  return (
    <>
      <h2>Why this result?</h2>
      <p className="lead">{cap(moneyLong(row.price))}, paid with {mixWords(mix)}. {why}</p>
      {change && <p>{change}</p>}
      {!p.unfunded && <MarkKey />}
      {!p.unfunded && (
        <Table caption={`${TOLERANCE[limits]} limits`} head={['Risk measure', 'At this price', ...(s.price !== PAID ? ['At the agreed price'] : []), 'Limit']} rows={TESTS.map((c) => {
          const show = (x: Point) => x.unfunded ? 'Not funded' : <Mark bad={x.tolerance[limits].broken.includes(c)}>{readingWords(c, c === 'downside' ? x.worst : x[c]).replace(' loss', '')}</Mark>
          return [TEST[c].name, show(p), ...(s.price !== PAID ? [show(q)] : []), limitShort(c, set)]
        })} />
      )}
      <p>At {money(row.price)}, {row.counts.funded ? `${row.counts.funded} of the 66 mixes could be funded and ${row.counts.met} met every limit` : 'no mix could be funded'}.{f.estimatedQuote && ` ${f.d.acquirer}\u2019s share price before the announcement was estimated, with an effect on every split with new shares.`}</p>
      <h3>Why a split can meet the limits at one price but not at a different price</h3>
      <p className="note">A higher price needs more cash, borrowing or shares for the same business. More borrowing raises interest and debt. More new shares give away more of the combined business. Cash is limited to the amount on hand. The limit with the most effect depends on the deal, so the table shows each limit at both prices.</p>
      <p className="d-acts"><Link className="act" to={`/price?deal=${f.d.id}&conditions=expected&limits=${limits}&price=${row.multiple}&mix=${mixKey(mix)}`}>Open in Price and payment</Link></p>
      <p><a href={f.d.filing.url}>Merger filing, {day(f.d.filing.date)}</a></p>
    </>
  )
}

export function MaximumPanel({ f, lib, rows }: PanelProps) {
  const { d } = f
  const ref = d.base.limit.reference
  const own = f.ownMaximum
  const lead = f.verdict === 'undetermined'
    ? `No maximum was settled for ${d.target}. ${d.standInQuote ? `${d.acquirer}\u2019s share price had to be estimated, and the answer depends on the estimate.` : 'The figures do not support a conclusion.'}`
    : f.maximum === null
      ? 'No price in the range considered met the Reference limits.'
      : `By comparing prices and financing mixes to find the highest price within every limit: ${aboutLong(f.maximum)}, ${floorMultiple(ref.multiple!)} times the agreed price of ${money(f.price)}.`
  const met = rows?.map((r) => ({ price: r.price, met: r.counts.met, funded: r.counts.funded }))
  return (
    <>
      <h2>{f.verdict === 'undetermined' ? 'Why is the estimate uncertain?' : `How was ${f.maximum === null ? 'the maximum' : money(f.maximum, 0)} found?`}</h2>
      <p className="lead">{lead}</p>
      {rows && f.verdict === 'within' && rows[PAID]!.counts.met === 0 && <p>{between(cap(word(rows[PAID]!.counts.funded)))} At {about(f.maximum!)} the mix is {usedMix(ref.mix!)}.</p>}
      {f.maximum !== null && ref.mix && (
        <>
          <Ruler max={Math.max(f.price, f.maximum) * 1.08} marks={[
            { at: f.price, kind: 'paid', label: 'Agreed price', text: money(f.price) },
            { at: f.maximum, kind: 'maximum', label: 'Estimated maximum', text: about(f.maximum) },
            ...(own !== null ? [{ at: own, kind: 'even' as const, label: 'With the planned mix', text: about(own) }] : []),
          ]} />
          <p>The mix at the maximum is {usedMix(ref.mix)}. The triangle shows steps of ten points; the search also checks smaller adjustments, so the estimate can lie between the prices and splits on screen.</p>
          {own === null && <p>With the planned financing mix, no price in the range considered met the limits.</p>}
          {f.verdict === 'above' && <p>The agreed price was about {money(f.gap!, 0)} more. The gap is a difference between two prices, not money lost, and does not mean a seller would have accepted less.</p>}
          {f.verdict === 'within' && <p>The agreed price was within the estimate.</p>}
        </>
      )}
      <Table caption="Under each set of limits" head={['Limits', 'Maximum', 'Cash / borrowing / shares', 'With the planned mix']} rows={TOLERANCES.map((t) => {
        const l = d.base.limit[t], open = d.paid[t] === 'undetermined'
        return [
          TOLERANCE[t],
          open ? 'Not settled' : l.multiple === null ? 'No price in range' : about(l.multiple * d.price),
          open || !l.mix ? 'Not settled' : splitText(l.mix, 0),
          open ? 'Not settled' : l.ownMultiple === null ? 'No price in range' : about(l.ownMultiple * d.price),
        ]
      })} />
      {f.estimatedQuote && <p>The counts below rest on an estimate of {d.acquirer}&rsquo;s share price before the announcement.</p>}
      {met && <Table caption="The ten-point triangle at each price shown, Reference limits" head={['Price', 'Met every limit', 'Could be funded']} rows={met.map((m) => [money(m.price), String(m.met), String(m.funded)])} />}
      <h3>Basis and source</h3>
      <p className="note">The search applies the same six Reference limits, allowing for a margin of error on each limit. The chance of losing value, for example, must stay at or below {pct(lib.limits.reference.loss, 0)}. <Link to="/assumptions">Assumptions and sources</Link></p>
      <p><a href={d.filing.url}>Merger filing, {day(d.filing.date)}</a></p>
    </>
  )
}
