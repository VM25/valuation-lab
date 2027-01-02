import { use } from 'react'
import { Link } from 'react-router'
import { limitShort } from '../charts/Limits'
import { Key } from '../charts/Strips'
import { library } from '../data'
import { TEST, TESTS, day, pct } from '../story/facts'
import { Fold, Page, Section, Table, useTitle } from '../ui'
import { CASH_SHORTAGE, EBITDA, REPOSITORY, TOLERANCE, TOLERANCES, TOLERANCE_NOTE } from '../words'

const TERMS: [string, string][] = [
  ['EBITDA and EBITDA margin', `${EBITDA} The margin is EBITDA divided by sales.`],
  ['Buyer on its own', 'The estimated value of the buyer for its shareholders before the purchase, on information public at the time. Every percentage change is measured against it.'],
  ['Change in shareholder value', 'What the buyer\u2019s original shareholders would hold with the purchase, less what they would hold without it, under the same business conditions.'],
  ['On plan', 'A single case in which the forecasts come true and the planned savings arrive as announced. It is not the average of all outcomes, and not a reported result.'],
  ['Estimated maximum', 'The highest price, with the most favourable financing mix, that still stayed inside every limit.'],
  ['Cash shortage', CASH_SHORTAGE],
  ['Net debt', 'Debt minus cash. Below zero there is more cash than debt.'],
  ['Interest cover', 'EBITDA divided by the interest due that year.'],
]

const INPUTS: [string, string][] = [
  ['Company forecasts', 'Management forecasts from the merger filing where it gives them.'],
  ['When a forecast is missing', 'Recent results, with sector growth fading to a long-run rate. FormFactor and Veeco had recent losses and no forecast, so their margins are matched to the share price.'],
  ['Required return', 'Five-year average of the ten-year Treasury rate, plus sector risk times the average equity premium. The average for the nine buyers was 9.2%. Advisers in the three early cases mostly used higher rates, so planned values lean high.'],
  ['Long-run growth', 'Capped at 2.5%, or the average Treasury rate if lower.'],
  ['Planned savings', 'Amounts and timing disclosed by the companies. Outcomes deliver between 40% and 120% of the amount, with delays of up to 18 months.'],
  ['Cost of combining', 'As disclosed. Where it was not disclosed, one year of savings.'],
  ['Swings in results', 'Growth, margin, investment and working capital vary as they did at comparable listed companies, leaving out the companies studied.'],
  ['Borrowing cost', 'The Treasury rate plus a spread set by interest cover and by market conditions when the deal was made.'],
  ['Funding at closing', 'Net debt up to 4.5 times EBITDA, new shares up to half the existing number, and cash of at least 2% of sales. Higher debt or share levels are allowed where the actual deal shows they were available.'],
]

const LABELS = ['Loss in the worst 5%', 'Chance of loss', 'Cash shortage', 'High debt', 'Low interest cover']

export function Assumptions() {
  useTitle('Assumptions and sources')
  const { deals, limits } = use(library())
  const max = 35
  return (
    <Page
      question="What are the figures built on?"
      answer={
        <>
          <p>Merger filings made before each purchase closed, estimates under stated conditions, and risk limits the study chose so that deals could be compared.</p>
          <p>The limits are illustrations. A different owner could reasonably draw them elsewhere, which is why there are three sets.</p>
        </>
      }
      lead={
        <>
          <ul className="vd-limitset" aria-label="Where each limit was drawn">
            {TESTS.slice(1).map((c, i) => {
              const at = TOLERANCES.map((t) => Math.abs(c === 'downside' ? limits[t].worst : limits[t][c as 'loss']))
              const x = (v: number) => `${(100 * v) / max}%`
              return (
                <li key={c}>
                  <p><b>{LABELS[i]}</b><span>Strict {pct(at[0]!, 0)}, Reference {pct(at[1]!, 0)}, Lenient {pct(at[2]!, 0)}</span></p>
                  <div className="vd-bar" role="img" aria-label={`${TEST[c].name}: strict ${at[0]}%, reference ${at[1]}%, lenient ${at[2]}%`} data-seam={i === 0 || undefined}>
                    <span className="p-price" style={{ left: 0, width: x(at[0]!) }} />
                    <span className="p-debt" style={{ left: x(at[0]!), width: x(at[1]! - at[0]!) }} />
                    <span className="p-loss3" style={{ left: x(at[1]!), width: x(at[2]! - at[1]!) }} />
                    <span className="p-loss" style={{ left: x(at[2]!), right: 0 }} />
                    {at.map((v) => <i key={v} style={{ left: x(v) }} />)}
                  </div>
                </li>
              )
            })}
          </ul>
          <Key items={[['price', 'Within Strict'], ['debt', 'Within Reference'], ['loss3', 'Within Lenient only'], ['loss', 'Beyond all three']]} />
          <p className="vd-note">All five bars share one scale from 0% to {max}%. The sixth test is the same in every set: the average change in shareholder value must not be below zero.</p>
        </>
      }
    >
      <Section id="limits" title="What were the limits?" lede={TOLERANCE_NOTE}>
        <Table caption="Six risk tests" head={['Test', ...TOLERANCES.map((t) => TOLERANCE[t])]} rows={TESTS.map((c) => [TEST[c].name, ...TOLERANCES.map((t) => limitShort(c, limits[t]).replace(' ', '\u00a0'))])} />
        <p className="vd-note">A deal stays inside only when every reading, allowing for its margin of error, meets the limit. Otherwise it is outside, or too close to call. Debt is checked at each year-end from year three, interest cover in every year. Funding the purchase at closing is a separate question from operating risk afterwards.</p>
      </Section>
      <Section id="terms" title="What do the words mean?">
        <Fold summary="Eight words used here, from EBITDA and net debt to interest cover">
          <dl className="vd-terms">{TERMS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
        </Fold>
      </Section>
      <Section id="inputs" title="What was estimated?" lede="Where a filing did not say, the study had to decide.">
        <Fold summary="Nine inputs: required returns averaged 9.2% and long-run growth was capped at 2.5%">
          <dl className="vd-terms">{INPUTS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
        </Fold>
      </Section>
      <Section id="sensitivity" title="How much does a single assumption matter?" lede="Each assumption was changed on its own to see whether the conclusion held.">
        <Fold summary={`${deals.filter((d) => d.counted && d.steady.share >= 90).length} of ${deals.filter((d) => d.counted).length} conclusions held under at least 90% of single changes`}>
        <Table caption="Share of single changes under which the conclusion held" head={['Deal', 'Held under', 'With sales and margins on plan']} short={['Deal', 'Held', 'Sales and margins on plan']} rows={deals.filter((d) => d.counted).map((d) => [
          <Link key="d" to={`/deals/${d.id}`}>{d.target}</Link>, `${d.steady.share.toFixed(0)}%`, d.steady.clearOnPlannedResults ? 'No longer clearly crossed' : 'Still crossed',
        ])} />
        </Fold>
      </Section>
      <Section id="gaps" title="What is missing?">
        <Fold summary="Five gaps: some share prices, the ends of expected ranges, some debt ratios and source splits">
        <ul className="vd-gaps">
          <li>The filings on hand lack the buyer&rsquo;s last share price before the announcement for {deals.filter((d) => d.standInQuote).map((d) => d.acquirer).join(', ')}. A filed average or range stands in. It affects mixes with new shares, and the market-price view is unavailable for these.</li>
          <li>The export records whether a later reading fell inside its expected range, not the ends of the range.</li>
          <li>A ratio to EBITDA is unavailable where EBITDA was negative. It is not drawn as zero.</li>
          <li>Purchase-only amounts by source come from published, rounded proportions, so they can add to slightly more or less than the price.</li>
          <li>Estimated ranges proved too narrow for several later margins and debt ratios.</li>
        </ul>
        </Fold>
      </Section>
      <Section id="scope" title="What does the study cover?">
        <p>Nine completed acquisitions, mostly related to chip making and mostly from 2016 to 2018. Abandoned deals are absent. Three further cases helped set the assumptions and stay outside every total.</p>
        <p>The analysis uses information available before each closing and checks later reports separately. It does not predict whether an offer is accepted, whether a deal completes, how the market reacts or how an investment performs.</p>
      </Section>
      <Section id="filings" title="Which filing supports each deal?" lede="Price, funding, forecasts and planned savings come from merger filings. Balance sheets and later results come from annual and quarterly reports.">
        <Fold summary={`${deals.length} dated merger filings: ${deals.filter((d) => d.counted).length} in the study, ${deals.filter((d) => !d.counted).length} outside every total`}>
        <Table caption="Dated merger filings" head={['Deal', 'Filed', 'Information up to', 'Counted']} short={['Deal', 'Filed', 'Known by', 'Counted']} rows={deals.map((d) => [
          <a key="a" href={d.filing.url}>{d.target} and {d.acquirer}</a>, day(d.filing.date), day(d.information), d.counted ? 'In the nine' : 'Outside every total',
        ])} />
        </Fold>
      </Section>
      <Section id="sources" title="Where do the market figures and the code come from?">
        <ul className="vd-links">
          <li><a href="https://fred.stlouisfed.org/series/DGS10">Ten-year Treasury rate</a>, US Federal Reserve</li>
          <li><a href="https://fred.stlouisfed.org/series/BAA10YM">Corporate borrowing spread over Treasury</a>, Moody&rsquo;s through the US Federal Reserve</li>
          <li><a href="https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datacurrent.html">Sector risk, equity premium and spread tables</a>, Aswath Damodaran, New York University</li>
          <li><a href={REPOSITORY}>Project code and figures on GitHub</a></li>
        </ul>
      </Section>
    </Page>
  )
}
