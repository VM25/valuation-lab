import { use, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Groups } from '../charts/Groups'
import { Tests, verdicts } from '../charts/Limits'
import { SquareKey, Squares, LATER } from '../charts/Readings'
import { CutStrip, PartsStrip, Ruler, Signed, signedScale } from '../charts/Strips'
import { Pairs, Years } from '../charts/Years'
import { detail, grid, library } from '../data'
import { about, aboutLong, buyerName, floorMultiple, perShare, ratio, splitText } from '../format'
import { type Facts as DealFacts, MEASURE_NAME, PAID, cap, day, factsOf, laterOutcome, list, money, moneyLong, pct, pctShort, readingText, rowsOf, signed, splitWords, usedMix, word } from '../story/facts'
import type { Deal, Detail, Library, Lines, Tolerance } from '../types'
import { Facts, Fold, LimitPick, Page, Pick, Section, StoryLink, Table, useTitle } from '../ui'
import { CLOSING, EBITDA, PLANNED_NOTE, REPORTED, STRESS, TOLERANCE, TOLERANCES, TOLERANCE_NOTE, between } from '../words'
import { Missing } from './Missing'

const cashOrDebt = (v: number) => (Number(v.toFixed(1)) < 0 ? `${money(-v)} net cash` : money(v))
const owes = (v: number) => (Number(v.toFixed(1)) < 0 ? `${money(-v)} of net cash` : `${money(v)} of net debt`)
const METRICS = [
  ['netDebt', 'Net debt', cashOrDebt, 'Net debt (debt minus cash), $ million, at each year-end'],
  ['revenue', 'Sales', money, 'Sales, $ million'],
  ['ebitda', 'EBITDA', money, 'EBITDA, $ million'],
  ['netIncome', 'Net income', money, 'Net income, $ million'],
  ['eps', 'Earnings per share', perShare, 'Earnings per share, dollars'],
] as const
type Metric = (typeof METRICS)[number][0]
const pair = (det: Detail, m: Metric) => (m === 'eps' ? [det.eps.combined, det.eps.alone] : [det.combined[m as keyof Lines], det.alone[m as keyof Lines]]) as [number[], number[]]

function Answer({ d }: { d: Deal }) {
  const verdict = d.paid.reference, limit = d.base.limit.reference
  const max = limit.multiple === null ? null : limit.multiple * d.price
  const paid = verdict === 'within' ? rowsOf(use(grid(d.id, 'expected')), d.price)[PAID]!.counts : null
  if (verdict === 'undetermined')
    return (
      <>
        <p>The figures do not settle the question. The agreed price was {moneyLong(d.price)}.</p>
        <p>{d.standInQuote ? `The price of ${d.acquirer}\u2019s shares before the announcement had to be estimated from a filed average or range, and the answer depends on the estimate. ` : ''}No estimated maximum, difference or verdict is shown as a conclusion.</p>
      </>
    )
  if (max === null)
    return <p>No price in the range considered met the Reference limits. The agreed price was {moneyLong(d.price)}.</p>
  return (
    <>
      <p>{cap(aboutLong(max))} within the Reference limits{verdict === 'above' ? ', with the most favourable financing mix' : ''}. The agreed price was {moneyLong(d.price)}.</p>
      <p>{verdict === 'above' ? `The gap is about ${money(d.price - max, 0)}: a difference between two prices, not money lost.` : 'The agreed price was within the estimate.'} {paid && paid.funded > 0 && paid.met === 0 && `${between(cap(word(paid.funded)))} `}The estimate uses {limit.mix ? usedMix(limit.mix) : 'a mix not on file'}.</p>
    </>
  )
}

function Money({ f }: { f: DealFacts }) {
  const { d, det } = f
  return (
    <>
      <PartsStrip title="Planned closing cost" parts={[
        { name: 'Price of the shares', value: det.uses.price, paint: 'price' },
        { name: 'Debt to repay', value: det.uses.redemption, paint: 'pale' },
        { name: 'Estimated fees', value: det.uses.fees, paint: 'fees' },
      ]} />
      <PartsStrip title="Planned funding" scale={f.closing} parts={[
        { name: 'Cash', value: det.sources.cash, paint: 'cash' },
        { name: 'Borrowing', value: det.sources.debt, paint: 'debt' },
        { name: 'New shares', value: det.sources.stock, paint: 'stock' },
      ]} />
      <p className="vd-note">
        On the planned terms, using published rounded proportions, the price alone was split into about {money(f.purchase.cash)} cash, about {money(f.purchase.debt)} borrowing and {money(f.purchase.stock)} new shares ({splitText(d.mix)}).
        {det.sources.stock > 0 ? ` New shares give the sellers part ownership: ${f.buyer}\u2019s original shareholders would keep ${pct(det.ownership)} of the combined business.` : ` The estimates include no new shares, so ${f.buyer}\u2019s original shareholders are shown with all of the combined business.`}
      </p>
      {d.closing.length > 0 && (
        <p className="vd-warn">On the planned terms, the estimates show {list(d.closing.map((c) => CLOSING[c]!))}. The deal did close. The estimates leave target company cash out of the funding, so a completed deal can fall short of the minimum.</p>
      )}
      <h3>Reported after closing</h3>
      <p>{REPORTED[d.id]?.full}</p>
      <p className="vd-note">Source: {REPORTED[d.id]?.source}. {PLANNED_NOTE}</p>
    </>
  )
}

function Plan({ f }: { f: DealFacts }) {
  const { det, d } = f
  const [metric, setMetric] = useState<Metric>('netDebt')
  const [, , , caption] = METRICS.find((m) => m[0] === metric)!
  const [combined, alone] = pair(det, metric)
  const forecast = (c: Detail['acquirer']) => (c.forecast ? 'management forecast in the filing' : 'recent results and sector growth')
  const matched = d.id === 'form-cscd' || d.id === 'veco-utek'
  return (
    <>
      <Pick name="metric" legend="Draw" options={METRICS.map((m) => [m[0], m[1]] as const)} value={metric} onChange={setMetric} />
      <Years label={caption} format={metric === 'eps' ? perShare : (v) => (v < 0 ? `\u2212$${Math.round(-v).toLocaleString('en-US')}m` : `$${Math.round(v).toLocaleString('en-US')}m`)} lines={[
        { name: 'With the deal, on plan', values: combined },
        { name: `${f.buyer} alone`, values: alone, dashed: true },
      ]} />
      {metric === 'netDebt' && <p className="vd-note">Below the zero line there is more cash than debt. A net cash position does not mean every loan was repaid.</p>}
      <Pairs savings={det.synergy.savings} costs={det.synergy.costs} format={money} />
      <Fold summary={`By year five the plan shows ${owes(det.combined.netDebt[4]!)} with the deal, against ${owes(det.alone.netDebt[4]!)} for ${f.buyer} alone: all figures by year`}>
      <div className="vd-cols">
        {METRICS.map(([id, , fmt, cap_]) => {
          const [with_, without] = pair(det, id)
          return <Table key={id} caption={cap_} head={['Year', 'With the deal', `${f.buyer} alone`]} rows={with_.map((v, i) => [i + 1, fmt(v), fmt(without[i]!)])} />
        })}
        <Table caption="Savings and costs of combining, $ million" head={['Year', 'Saved', 'Spent']} rows={det.synergy.savings.map((s, i) => [i + 1, money(s), money(det.synergy.costs[i]!)])} />
      </div>
      </Fold>
      <p className="vd-note">
        Year 1 begins after {day(det.reference)}. {f.buyer}: {matched ? 'sales trend, with margins matched to the share price after recent losses' : forecast(det.acquirer)}, required return {pct(det.acquirer.requiredReturn)}. {d.target}: {forecast(det.target)}, required return {pct(det.target.requiredReturn)}. {EBITDA}
      </p>
    </>
  )
}

function Risk({ f, lib }: { f: DealFacts; lib: Library }) {
  const { d, det } = f
  const [limits, setLimits] = useState<Tolerance>('reference')
  const broken = d.base.broken[limits], state = d.base.state[limits]
  const stress = STRESS.filter(([id]) => det.stress[id])
  const scale = signedScale([...stress.map(([id]) => det.stress[id]!.change), d.market?.planned ?? 0])
  return (
    <>
      <Facts items={[
        ['On plan, compared with no deal', signed(d.base.planned)],
        ['Average of all outcomes', signed(d.base.average)],
        ['Chance of losing value', pct(d.base.loss)],
        ['Average of the worst 5%', signed(d.base.worst)],
        ['Chance of a cash shortage', pct(d.base.cash)],
      ]} />
      <Groups groups={d.groups} plan={d.base.planned} limit={lib.limits[limits].worst} />
      <LimitPick name="deal-limits" value={limits} onChange={setLimits} />
      <p aria-live="polite" className="vd-verdict">
        {TOLERANCE[limits]} limits: {state === 'within' ? 'every limit met' : state === 'unclear' ? 'too close to call' : `${broken.length} of 6 limits crossed`}.
        {d.closing.length > 0 && ' The funding shortfall at closing keeps the deal outside at every setting.'}
      </p>
      <Tests reading={d.base} limits={lib.limits[limits]} result={verdicts(broken)} />
      <p className="vd-note">{TOLERANCE_NOTE} The debt limit applies at each year-end from year three, and the interest limit every year. A failed average is a change in value below zero, not a probability.</p>
      <Fold summary={det.stress.together ? `Under harder conditions, all together, the plan\u2019s change is ${signed(det.stress.together.change)}` : 'The plan under harder conditions'}>
      <Table caption="The plan under harder conditions" head={['Case', 'Change in value', 'Peak net debt to EBITDA']} short={['Case', 'Change', 'Peak debt']} rows={stress.map(([id, label]) => [
        label,
        <span key="c" className="vd-barcell"><Signed value={det.stress[id]!.change} scale={scale} /><b>{signed(det.stress[id]!.change)}</b></span>,
        ratio(det.stress[id]!.peakDebt),
      ])} />
      </Fold>
      {d.market && (
        <p className="vd-note">Valued at the share prices before the announcement, the planned change is {signed(d.market.planned)} in place of {signed(d.base.planned)}, and the chance of losing value {pct(d.market.loss)}.</p>
      )}
    </>
  )
}

function Price({ d }: { d: Deal }) {
  const undetermined = d.paid.reference === 'undetermined'
  const ref = d.base.limit.reference.multiple, even = d.base.breakEven
  const marks = [
    { at: d.price, kind: 'paid' as const, label: 'Agreed price', text: money(d.price) },
    ...(!undetermined && ref !== null ? [{ at: ref * d.price, kind: 'maximum' as const, label: 'Estimated maximum, Reference limits', text: about(ref * d.price) }] : []),
    ...(even !== null ? [{ at: even * d.price, kind: 'even' as const, label: 'Break-even price on plan', text: about(even * d.price) }] : []),
    ...(d.market?.breakEven != null ? [{ at: d.market.breakEven * d.price, kind: 'market' as const, label: 'Break-even at market share prices', text: about(d.market.breakEven * d.price) }] : []),
  ]
  const words = (t: Tolerance, multiple: number | null) =>
    d.paid[t] === 'undetermined' ? 'Not settled' : multiple === null ? 'No price in range' : `${about(multiple * d.price)} (${floorMultiple(multiple)} times)`
  return (
    <>
      <Ruler max={Math.max(...marks.map((m) => m.at)) * 1.06} marks={marks} />
      <Fold summary={`Maximum by set of limits: ${TOLERANCES.map((t) => `${TOLERANCE[t]} ${d.paid[t] === 'undetermined' ? 'not settled' : d.base.limit[t].multiple === null ? 'no price in range' : about(d.base.limit[t].multiple! * d.price)}`).join(', ')}`}>
      <Table caption="Estimated maximum under each set of limits" head={['Limits', 'Best financing mix', 'Cash / borrowing / shares', 'Planned mix', 'Agreed price was']} short={['Limits', 'Best mix', 'Best split', 'Planned', 'Agreed was']} rows={TOLERANCES.map((t) => {
        const l = d.base.limit[t], open = d.paid[t] === 'undetermined'
        return [
          TOLERANCE[t],
          words(t, l.multiple),
          open || !l.mix ? 'Not settled' : splitText(l.mix, 0),
          words(t, l.ownMultiple),
          { above: 'Above the estimate', within: 'Within the estimate', undetermined: 'Not settled' }[d.paid[t]],
        ]
      })} />
      </Fold>
      <p className="vd-note">
        The estimate lets the financing mix change and checks adjustments finer than the ten-point steps of the triangle. The estimate does not show that a seller would have accepted the price. The break-even price is a separate figure and ignores the risk limits.
        {d.id === 'nano-rtec' && ' In this deal the maximum lies above the break-even price, because switching from new shares to borrowing raises the value of the deal to original shareholders.'}
      </p>
    </>
  )
}

function Reported({ f }: { f: DealFacts }) {
  if (!f.later.length) return <p>No comparable full fiscal year is on file.</p>
  return (
    <>
      <Squares rows={f.later} />
      <SquareKey />
      <Fold summary={`Of ${f.later.length} comparisons, ${splitWords(f.later)}: expected beside reported`}>
        <Table caption="Full fiscal years after closing" head={['Measure and year ended', 'Expected', 'Reported', 'Result']} short={['Measure', 'Expected', 'Reported', 'Result']} rows={f.later.map((r) => [
          <span key="m">{MEASURE_NAME[r.measure]}, {day(r.end)}</span>,
          readingText(r.measure, r.expected),
          r.reported === null && r.measure !== 'revenue' ? 'Unavailable (EBITDA negative)' : readingText(r.measure, r.reported),
          <span key="o" className={laterOutcome(r) === 'inside' ? undefined : 'vd-out'}>{LATER[laterOutcome(r)]}</span>,
        ])} />
      </Fold>
      <p className="vd-note">Expected figures are point estimates. Each result is marked within or outside a range designed to cover 90% of outcomes, but the ends of the range are not available. Reported figures include later acquisitions and one-time costs, so a gap does not measure the effect of this purchase.</p>
    </>
  )
}

function Body({ d, lib, next }: { d: Deal; lib: Library; next: Deal }) {
  useTitle(`${d.acquirer} buys ${d.target}`)
  const det = use(detail(d.id))
  const f = factsOf(d, det, null)
  const story = (scene: string) => (d.counted ? { deal: d.id, scene } : null)
  const limit = d.base.limit.reference.multiple
  return (
    <Page
      above={<p className="vd-crumb"><Link to="/deals">All deals</Link></p>}
      question={<>How much could {buyerName(d)} afford to pay for {d.target}?</>}
      answer={<Answer d={d} />}
      lead={
        <>
          <CutStrip price={d.price} maximum={d.paid.reference === 'undetermined' || limit === null ? null : limit * d.price} paidLabel="Agreed price" />
          {!d.counted && <p className="vd-note">An earlier deal, outside every nine-deal total. No story is available for this deal.</p>}
          {d.counted && <p><StoryLink deal={d.id} scene="maximum">{d.paid.reference === 'above' ? 'See the cut in the story' : 'See the estimate in the story'}</StoryLink></p>}
        </>
      }
    >
      <nav className="vd-jump" aria-label="On this page">
        {[['terms', 'Terms'], ['money', 'Closing'], ['years', 'Five years'], ['risk', 'Risk'], ['price', 'Price and payment'], ['later', 'Later results']].map(([id, name]) => (
          <a key={id} href={`#${id}`}>{name}</a>
        ))}
      </nav>
      <Section id="terms" title="Terms of the purchase" lede={`${cap(d.makes)}. The agreed price equalled ${pctShort(d.priceShare)} of the estimated value of ${buyerName(d)} alone.`} story={story('size')}>
        <Facts items={[
          ['Announced', day(d.announced)],
          ['Information up to', day(d.information)],
          ['Agreed price', money(d.price)],
          [`${buyerName(d)} alone, estimated`, money(d.acquirerValue, 0)],
          ['Cash / borrowing / new shares', splitText(d.mix)],
          ['Merger filing', <a key="f" href={d.filing.url}>Filed {day(d.filing.date)}</a>],
        ]} />
        {d.standInQuote && <p className="vd-note">The filings on hand lack {d.acquirer}&rsquo;s last share price before the announcement. A filed average or range is used instead, with an effect on any mix with new shares.</p>}
      </Section>
      <Section id="money" title="How was closing planned, and how was the deal funded?" lede={`Before closing, the expected cost was ${moneyLong(f.closing)}.`} story={story('closing')}>
        <Money f={f} />
      </Section>
      <Section id="years" title="How did the five-year plan look?" lede="With the deal set beside the buyer alone. Projected figures, not reported results." story={story('debt')}>
        <Plan f={f} />
      </Section>
      <Section id="risk" title="How large were the possible gains and losses?" lede="All twenty groups of outcomes, the six risk limits and four harder cases." story={story('plan')}>
        <Risk f={f} lib={lib} />
      </Section>
      <Section id="price" title="Which price and payment did the limits support?" lede={d.paid.reference === 'undetermined' ? 'The estimate is not settled for this deal.' : 'Under three sets of limits, with the best mix and with the planned mix.'} story={story('mixes')}>
        <Price d={d} />
        <div className="vd-acts">
          <Link className="vd-act main" to={`/price?deal=${d.id}&conditions=expected&limits=reference&price=1&mix=30-30-40`}>Try a different price or mix</Link>
        </div>
      </Section>
      <Section id="later" title="How did reported results compare?" lede={f.later.length ? `Of the ${word(f.later.length)} full-year comparisons, ${splitWords(f.later, word)}.` : undefined} story={story('later')}>
        <Reported f={f} />
      </Section>
      <Section title="Where do the figures come from?">
        <p>Price, funding, forecasts and planned savings come from the merger filing. Balance sheets and later results come from annual and quarterly reports.</p>
        <div className="vd-acts">
          <a className="vd-more" href={d.filing.url}>Merger filing, {day(d.filing.date)}</a>
          <Link className="vd-more" to="/assumptions">Assumptions and sources</Link>
          <Link className="vd-more" to={`/deals/${next.id}`}>Next deal: {next.target}</Link>
        </div>
      </Section>
    </Page>
  )
}

export function DealPage() {
  const { id } = useParams()
  const lib = use(library())
  const i = lib.deals.findIndex((d) => d.id === id)
  if (i < 0) return <Missing />
  return <Body key={id} d={lib.deals[i]!} lib={lib} next={lib.deals[(i + 1) % lib.deals.length]!} />
}
