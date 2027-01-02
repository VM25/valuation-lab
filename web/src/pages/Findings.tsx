import { use, useState } from 'react'
import { Link } from 'react-router'
import { Tests, limitShort, readingWords, verdicts } from '../charts/Limits'
import { LATER, SquareKey, Squares } from '../charts/Readings'
import { Key, Signed, signedScale } from '../charts/Strips'
import { details, library } from '../data'
import { about, floorMultiple, splitText } from '../format'
import { MEASURES, MEASURE_NAME, TEST, TESTS, cap, laterOutcome, laterSplit, splitWords, list, money, pct, signed, studyOf, word } from '../story/facts'
import type { Deal, Library, Tolerance } from '../types'
import { Facts, Fold, LimitPick, Mark, MarkKey, Page, Section, Table, useTitle } from '../ui'
import { TOLERANCE, TOLERANCE_NOTE } from '../words'

const deal = (d: Deal) => <Link to={`/deals/${d.id}`}>{d.target}</Link>
const names = (ds: Deal[]) => list(ds.map((d) => d.target))

function Nine({ deals, limits }: { deals: Deal[]; limits: Tolerance }) {
  const scale = signedScale(deals.map((d) => d.base.planned))
  return (
    <>
      <ul className="vd-nine" aria-label="Nine deals: planned change and risk limits">
        <li className="vd-nine-head" aria-hidden>
          <span className="vd-name">Deal</span>
          <span className="vd-signed">Planned change in value, from zero</span>
          <span className="vd-val">Plan</span>
          <span className="vd-six">{['Average', 'Worst', 'Loss', 'Cash', 'Debt', 'Interest'].map((t) => <span key={t}>{t}</span>)}</span>
        </li>
        {deals.map((d, i) => {
          const broken = d.base.broken[limits]
          return (
            <li key={d.id}>
              <span className="vd-name">{deal(d)}</span>
              <Signed value={d.base.planned} scale={scale} seam={i === 0} label={`${d.target}: planned change ${signed(d.base.planned)}`} />
              <span className="vd-val">{signed(d.base.planned)}</span>
              <span className="vd-six" role="img" aria-label={`${d.target}: ${broken.length ? `crossed ${list(broken.map((c) => TEST[c].short))}` : 'no limit crossed'}`}>
                {TESTS.map((c) => <i key={c} className={broken.includes(c) ? 'p-loss' : undefined} title={`${TEST[c].name}: ${broken.includes(c) ? 'crossed' : 'within'}`} />)}
              </span>
            </li>
          )
        })}
      </ul>
      <Key items={[['debt', 'Gain on plan'], ['loss', 'Loss on plan, or a limit crossed'], ]} />
      <p className="vd-note">The six boxes, in order: average value, worst losses, chance of losing value, cash shortage, high debt and low interest cover. A box fills when the deal crossed that limit.</p>
    </>
  )
}

function Later({ deals }: { deals: Deal[] }) {
  const held = use(details(deals.map((d) => d.id)))
  const per = deals.map((d, i) => ({ d, rows: held[i]!.later.filter((r) => r.wholeYear) }))
  const all = per.flatMap((p) => p.rows)
  const split = laterSplit(all), known = all.length - split.missing
  return (
    <Section id="later" title={`Of ${all.length} reported-results comparisons, ${splitWords(all)}`} lede={`The ranges were designed to cover 90% of outcomes, or about ${Math.round(known * 0.9)} of the ${known} available results.`}>
      <ul className="vd-later">
        {per.map(({ d, rows }) => (
          <li key={d.id}>
            <p><b>{deal(d)}</b><span>{rows.filter((r) => r.inside).length} of {rows.length} within</span></p>
            <Squares rows={rows} />
          </li>
        ))}
      </ul>
      <SquareKey />
      <Fold summary={`By measure: ${split.inside} within, ${split.outside} outside and ${split.missing} unavailable`}>
        <Table caption="By measure" head={['Measure', 'Comparisons', 'Within', 'Higher', 'Lower', 'Unavailable']} rows={MEASURES.map((m) => {
        const some = all.filter((r) => r.measure === m)
        return [MEASURE_NAME[m], some.length, some.filter((r) => laterOutcome(r) === 'inside').length, some.filter((r) => laterOutcome(r) === 'higher').length, some.filter((r) => laterOutcome(r) === 'lower').length, some.filter((r) => laterOutcome(r) === 'missing').length]
      })} />
      </Fold>
      <p className="vd-note">{LATER.higher} and {LATER.lower.toLowerCase()} describe direction only: a higher margin or interest cover is good news, higher debt is not. An unavailable result counts as neither within nor outside.</p>
      <h3>Where the estimates fell short</h3>
      <p>CECO Environmental&rsquo;s net debt later exceeded 4.5 times EBITDA. At Cohu and Veeco, EBITDA later fell below three times interest. Before closing, the estimated chance of each result was 2% or less. Several ranges for sales, margins and debt proved too narrow. Later acquisitions and one-time costs also shaped the reported figures.</p>
    </Section>
  )
}

export function Findings() {
  useTitle('Findings')
  const lib: Library = use(library())
  const study = studyOf(lib, [])
  const deals = study.deals
  const [limits, setLimits] = useState<Tolerance>('reference')
  const set = lib.limits[limits]
  const inside = deals.filter((d) => d.base.state[limits] === 'within')
  const over = (c: (typeof TESTS)[number], t: Tolerance = 'reference') => deals.filter((d) => d.base.broken[t].includes(c)).length
  const count = (n: number) => (n === 0 ? 'no deal' : word(n))
  const quoted = deals.filter((d) => d.market)
  const favourable = quoted.filter((d) => d.base.planned > 0)
  const turned = favourable.filter((d) => d.market!.planned < 0)
  const already = quoted.filter((d) => d.base.planned < 0)
  const marketScale = signedScale(quoted.flatMap((d) => [d.base.planned, d.market!.planned]))
  const steadyHigh = deals.filter((d) => d.steady.share >= 90)
  const steadyLow = deals.filter((d) => d.steady.share < 90)
  return (
    <Page
      question="How did the nine acquisitions compare?"
      answer={
        <>
          <p>{cap(word(study.gains))} plans suggested gains. With the planned financing, {study.crossed === deals.length ? 'no deal met' : `${count(deals.length - study.crossed)} met`} every Reference limit.</p>
          <p>Gains and losses are for the buyer&rsquo;s original shareholders, judged on information public before each purchase closed.</p>
        </>
      }
      lead={
        <>
          <div className="vd-lead-pick">
            <LimitPick name="findings-limits" value={limits} onChange={setLimits} />
            <p aria-live="polite" className="vd-verdict">{TOLERANCE[limits]} limits: {inside.length} of {deals.length} deals met every limit{inside.length ? `, ${names(inside)}` : ''}.</p>
          </div>
          <Nine deals={deals} limits={limits} />
          <p><Link className="vd-more" to="/#comparison">See the comparison in the story</Link></p>
        </>
      }
    >
      <Section id="tests" title="Which limits did the planned financing cross?" lede={`At the Reference limits, ${word(over('downside'))} deals crossed the worst-loss limit, ${word(over('loss'))} the chance of loss and ${word(over('cash'))} the chance of a cash shortage. The groups of deals overlap.`}>
        <Table short={['Deal', 'Avg', 'Worst', 'Loss', 'Cash', 'Debt', 'Cover']} caption={`Results against ${TOLERANCE[limits]} limits`} head={['Deal', 'Average value', 'Worst 5%', 'Chance of loss', 'Cash shortage', 'High debt', 'Low interest cover']} rows={deals.map((d) => [
          deal(d),
          ...TESTS.map((c) => {
            const bad = d.base.broken[limits].includes(c)
            return <Mark key={c} bad={bad}>{readingWords(c, c === 'downside' ? d.base.worst : d.base[c]).replace(' loss', '')}</Mark>
          }),
        ])} foot={['Limit', ...TESTS.map((c) => limitShort(c, set))]} />
        <MarkKey />
        <p className="vd-note">{TOLERANCE_NOTE} Met-Pro and Xcerra also leave less cash at closing than the 2% minimum, so both deals stay outside under every set.</p>
        <details className="vd-fold">
          <summary>Draw the six limits for one deal</summary>
          <div><OneDeal deals={deals} lib={lib} limits={limits} /></div>
        </details>
      </Section>

      <Section id="drivers" title="Where did the risk come from?" lede={`With sales and margins held to plan, ${word(study.clears)} of the ${word(deals.length)} no longer clearly crossed a limit.`}>
        <p>Fixing planned savings alone, or borrowing spreads alone, did not change a result. In {word(steadyHigh.length)} deals the conclusion held under at least 90% of single changes in the assumptions. {steadyLow.map((d) => `${d.target} was at ${d.steady.share.toFixed(0)}%.`).join(' ')}</p>
        <Fold summary={`${cap(word(steadyHigh.length))} of ${word(deals.length)} conclusions held under at least 90% of single changes`}>
        <Table caption="How often the conclusion held when one assumption changed" head={['Deal', 'Held under', 'With sales and margins on plan']} short={['Deal', 'Held', 'Sales and margins on plan']} rows={deals.map((d) => [
          deal(d),
          `${d.steady.share.toFixed(0)}% of changes`,
          d.steady.clearOnPlannedResults ? 'No longer clearly crossed' : 'Still crossed',
        ])} />
        </Fold>
      </Section>

      <Section id="payment" title="Could a different mix have supported the price?" lede={`${cap(word(study.above.length))} prices stood above the estimated maximum, ${word(study.within.length)} were within the estimate, and ${word(study.uncertain.length)} were too uncertain to say.`}>
        <div className="vd-three">
          {([['Above the estimated maximum', study.above], ['Within the estimated maximum', study.within], ['Too uncertain to say', study.uncertain]] as const).map(([title, group]) => (
            <div key={title} className="vd-group">
              <b>{group.length}</b>
              <h3>{title}</h3>
              <ul>{group.map((d) => <li key={d.id}>{deal(d)}</li>)}</ul>
            </div>
          ))}
        </div>
        <Fold summary={`Estimated maximums: ${word(study.above.length)} prices above, ${word(study.within.length)} within, ${word(study.uncertain.length)} not settled`}>
        <Table caption="Estimated maximum at the Reference limits" head={['Deal', 'Agreed price', 'Best financing mix', 'Planned mix', 'Cash / borrowing / shares at the best']} short={['Deal', 'Agreed', 'Best mix', 'Planned', 'Best split']} rows={deals.map((d) => {
          const l = d.base.limit.reference, open = d.paid.reference === 'undetermined'
          const words = (m: number | null) => (open ? 'Not settled' : m === null ? 'No price in range' : `${about(m * d.price)} (${floorMultiple(m)} times)`)
          return [deal(d), money(d.price), words(l.multiple), words(l.ownMultiple), open || !l.mix ? 'Not settled' : splitText(l.mix, 0)]
        })} />
        </Fold>
        <p className="vd-note">For {names(study.uncertain)} the buyer&rsquo;s share price before the announcement had to be estimated, with an effect on any mix with new shares. A maximum with a different mix does not show that a seller would have accepted the price.</p>
        <p><Link className="vd-more" to="/#mixes">See the ways to pay in the story</Link></p>
      </Section>

      <Section id="average" title="How risky was the mix with the highest average value?" lede={`At the agreed price, that mix still crossed a limit in ${word(deals.filter((d) => d.funding.broken.length > 0).length)} of the ${word(deals.length)} deals.`}>
        <Fold summary={`The highest-average mix still crossed a limit in ${word(deals.filter((d) => d.funding.broken.length > 0).length)} of the ${word(deals.length)} deals`}>
        <Table caption="Planned financing against the mix with the highest average value" head={['Deal', 'Borrowing, planned to best average', 'Change in average value', 'Estimated value above share price', 'Limits still crossed']} short={['Deal', 'Borrow', 'Average', 'Above quote', 'Crossed']} rows={deals.map((d) => [
          deal(d),
          `${pct(d.mix[1], 0)} to ${pct(d.funding.mix[1], 0)}`,
          signed(d.funding.average),
          signed(d.funding.valueAgainstQuote, 0),
          d.funding.broken.length ? list(d.funding.broken.map((c) => TEST[c].short)) : 'No limit crossed',
        ])} />
        </Fold>
        <p className="vd-note">Where the buyer&rsquo;s shares are estimated to be worth more than the market price, borrowing in place of new shares lifts average value mainly because of the price gap, rather than through better funding. Cascade Microtech and Ultratech show no gap because buyer margins are matched to the share price after recent losses.</p>
      </Section>

      <Section id="breakeven" title="Is a price that breaks even the same as a price within the limits?" lede="No. The break-even price shows when the plan adds value. The maximum also covers results below the plan.">
        <Fold summary={`${cap(word(deals.filter((d) => d.paid.reference !== 'undetermined' && d.base.limit.reference.multiple !== null && (d.base.breakEven === null || d.base.limit.reference.multiple < d.base.breakEven)).length))} estimated maximums lie below the price that breaks even`}>
        <Table caption="Multiples of the agreed price" head={['Deal', 'Estimated maximum, Reference limits', 'Breaks even on plan']} short={['Deal', 'Maximum', 'Break-even']} rows={deals.map((d) => [
          deal(d),
          d.paid.reference === 'undetermined' ? 'Not settled' : d.base.limit.reference.multiple === null ? 'No price in range' : `${floorMultiple(d.base.limit.reference.multiple)} times`,
          d.base.breakEven === null ? 'Not in range' : `${d.base.breakEven.toFixed(2)} times`,
        ])} />
        </Fold>
        <p className="vd-note">Rudolph Technologies is the exception: the maximum lies above the break-even price, because switching from new shares to borrowing raises the value of the deal to original shareholders.</p>
      </Section>

      <Section id="market" title="Did market share prices agree with the forecasts?" lede={`For the ${word(quoted.length)} deals with both share prices on file, ${turned.length === favourable.length ? `all ${word(turned.length)}` : `${word(turned.length)} of the ${word(favourable.length)}`} positive plans turned negative at market prices. ${cap(names(already))} was negative already.`}>
        <ul className="vd-market">
          {quoted.map((d) => (
            <li key={d.id}>
              <b>{deal(d)}</b>
              <span>Forecasts {signed(d.base.planned)}</span>
              <Signed value={d.base.planned} scale={marketScale} label={`${d.target} on forecasts ${signed(d.base.planned)}`} />
              <span>Market prices {signed(d.market!.planned)}</span>
              <Signed value={d.market!.planned} scale={marketScale} label={`${d.target} at market share prices ${signed(d.market!.planned)}`} />
            </li>
          ))}
        </ul>
        <p className="vd-note">The sign of a plan therefore rests on how far the forecasts are trusted.</p>
      </Section>

      <Later deals={deals} />

      <Section title="Limits of the comparison">
        <Facts items={[['Completed acquisitions', deals.length], ['Mostly', 'Chip making, 2016 to 2018'], ['Abandoned deals', 'Absent'], ['Limits', 'Illustrative']]} />
        <div className="vd-acts"><Link className="vd-more" to="/assumptions">Assumptions and sources</Link><Link className="vd-more" to="/#lesson">How the story ends</Link></div>
      </Section>
    </Page>
  )
}

function OneDeal({ deals, lib, limits }: { deals: Deal[]; lib: Library; limits: Tolerance }) {
  const [id, setId] = useState('mksi-newp')
  const d = deals.find((x) => x.id === id)!
  return (
    <div className="vd-in">
      <label className="vd-field"><span>Deal</span>
        <select value={id} onChange={(e) => setId(e.target.value)}>{deals.map((x) => <option key={x.id} value={x.id}>{x.target}, bought by {x.acquirer}</option>)}</select>
      </label>
      <Tests reading={d.base} limits={lib.limits[limits]} result={verdicts(d.base.broken[limits])} />
    </div>
  )
}
