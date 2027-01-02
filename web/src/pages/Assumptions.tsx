import { use } from 'react'
import { Link } from 'react-router'
import { limitShort } from '../charts/Limits'
import { Key } from '../charts/Strips'
import { library } from '../data'
import { TEST, TESTS, day, pct } from '../story/facts'
import { Fold, Page, Section, Table, useTitle } from '../ui'
import { CASH_SHORTAGE, EBITDA, TOLERANCE, TOLERANCES, TOLERANCE_NOTE } from '../words'

const TERMS: [string, string][] = [
  ['EBITDA and EBITDA margin', `${EBITDA} The margin is EBITDA divided by sales.`],
  ['Buyer alone', 'The estimated value of the buyer to shareholders before the purchase, on information public at the time. Every percentage change is measured against this value.'],
  ['Change in shareholder value', 'The value held by the buyer\u2019s original shareholders with the purchase, less the value held without the purchase, under the same business conditions.'],
  ['On plan', 'A single case with every forecast met and the planned savings achieved as announced. The figure is neither the average of all outcomes nor a reported result.'],
  ['Estimated maximum', 'The highest price estimated to stay within every limit, with the most favourable financing mix.'],
  ['Cash shortage', CASH_SHORTAGE],
  ['Net debt', 'Debt minus cash. Below zero there is more cash than debt.'],
  ['Interest cover', 'EBITDA divided by the interest due that year.'],
]

const INPUTS: [string, string][] = [
  ['Company forecasts', 'Management forecasts from the merger filing, where available.'],
  ['When a forecast is missing', 'Recent results, with sector growth fading to a long-run rate. FormFactor and Veeco had recent losses and no forecast, so margins for the two companies are matched to the share price.'],
  ['Required return', 'Five-year average of the ten-year Treasury rate, plus sector risk times the average equity premium. The average for the nine buyers was 9.2%. Advisers in the three earlier deals mostly used higher rates, so planned values lean high.'],
  ['Long-run growth', 'Capped at 2.5%, or the average Treasury rate if lower.'],
  ['Planned savings', 'Amounts and timing disclosed by the companies. Outcomes deliver between 40% and 120% of the amount, with delays of up to 18 months.'],
  ['Cost of combining', 'As disclosed. Where the cost was not disclosed, one year of savings.'],
  ['Swings in results', 'Growth, margin, investment and working capital vary as at comparable listed companies, leaving out the companies compared here.'],
  ['Borrowing cost', 'The Treasury rate plus a spread set by interest cover and by market conditions when the deal was made.'],
  ['Funding at closing', 'Net debt up to 4.5 times EBITDA, new shares up to half the existing number, and cash of at least 2% of sales. Higher debt or share levels are allowed where the actual deal shows higher levels were available.'],
]

const LABELS = ['Loss in the worst 5%', 'Chance of loss', 'Cash shortage', 'High debt', 'Low interest cover']

export function Assumptions() {
  useTitle('Assumptions and sources')
  const { deals, limits } = use(library())
  const max = 35
  return (
    <Page
      question="Which assumptions and sources support the figures?"
      answer={
        <>
          <p>Merger filings made before each purchase closed, estimates under stated conditions, and risk limits chosen to compare the deals.</p>
          <p>The limits are illustrations. Different shareholders could reasonably choose different limits, so three sets are shown.</p>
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
          <p className="vd-note">All five bars share one scale from 0% to {max}%. The sixth limit is the same in every set: the average change in shareholder value must not be below zero.</p>
        </>
      }
    >
      <Section id="limits" title="Which limits were used?" lede={TOLERANCE_NOTE}>
        <Table caption="Six risk limits" head={['Risk measure', ...TOLERANCES.map((t) => TOLERANCE[t])]} rows={TESTS.map((c) => [TEST[c].name, ...TOLERANCES.map((t) => limitShort(c, limits[t]).replace(' ', '\u00a0'))])} />
        <p className="vd-note">A deal stays within the limits only when every result, allowing for a margin of error, meets the limit. Other deals are outside, or too close to call. Debt is checked at each year-end from year three, interest cover in every year. Funding the purchase at closing is a separate question from operating risk afterwards.</p>
      </Section>
      <Section id="terms" title="Meaning of the financial terms">
        <Fold summary="Eight terms used here, from EBITDA and net debt to interest cover">
          <dl className="vd-terms">{TERMS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
        </Fold>
      </Section>
      <Section id="inputs" title="Which figures were estimated?" lede="Where a filing gave no figure, an assumption was needed.">
        <Fold summary="Nine inputs: required returns averaged 9.2% and long-run growth was capped at 2.5%">
          <dl className="vd-terms">{INPUTS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
        </Fold>
      </Section>
      <Section id="sensitivity" title="How much does a single assumption matter?" lede="Each assumption was changed separately to see whether the conclusion held.">
        <Fold summary={`${deals.filter((d) => d.counted && d.steady.share >= 90).length} of ${deals.filter((d) => d.counted).length} conclusions held under at least 90% of single changes`}>
        <Table caption="Share of single changes under which the conclusion held" head={['Deal', 'Held under', 'With sales and margins on plan']} short={['Deal', 'Held', 'Sales and margins on plan']} rows={deals.filter((d) => d.counted).map((d) => [
          <Link key="d" to={`/deals/${d.id}`}>{d.target}</Link>, `${d.steady.share.toFixed(0)}%`, d.steady.clearOnPlannedResults ? 'No longer clearly crossed' : 'Still crossed',
        ])} />
        </Fold>
      </Section>
      <Section id="gaps" title="Missing information">
        <Fold summary="Five gaps: some share prices, the ends of expected ranges, some debt ratios and source splits">
        <ul className="vd-gaps">
          <li>The filings on hand lack the buyer&rsquo;s last share price before the announcement for {deals.filter((d) => d.standInQuote).map((d) => d.acquirer).join(', ')}. A filed average or range is used instead. The choice affects mixes with new shares, and market-price results are unavailable for these deals.</li>
          <li>Later results are marked within or outside the expected range. The ends of each range are not available.</li>
          <li>A ratio to EBITDA is unavailable where EBITDA was negative. An unavailable ratio is not drawn as zero.</li>
          <li>Purchase-only amounts by source come from published, rounded proportions, so the amounts can add to slightly more or less than the price.</li>
          <li>Estimated ranges proved too narrow for several later margins and debt ratios.</li>
        </ul>
        </Fold>
      </Section>
      <Section id="scope" title="Which deals are covered?">
        <p>Nine completed acquisitions, mostly related to chip making and mostly from 2016 to 2018. Abandoned deals are absent. Three further deals helped set the assumptions and stay outside every total.</p>
        <p>The estimates use information available before each closing and compare later reports separately. The estimates do not predict whether an offer is accepted, whether a deal completes, the market reaction or the performance of an investment.</p>
      </Section>
      <Section id="filings" title="Which filing supports each deal?" lede="Price, funding, forecasts and planned savings come from merger filings. Balance sheets and later results come from annual and quarterly reports.">
        <Fold summary={`${deals.length} dated merger filings: ${deals.filter((d) => d.counted).length} among the nine deals, ${deals.filter((d) => !d.counted).length} outside every total`}>
        <Table caption="Dated merger filings" head={['Deal', 'Filed', 'Information up to', 'Counted']} short={['Deal', 'Filed', 'Known by', 'Counted']} rows={deals.map((d) => [
          <a key="a" href={d.filing.url}>{d.target} and {d.acquirer}</a>, day(d.filing.date), day(d.information), d.counted ? 'In the nine' : 'Outside every total',
        ])} />
        </Fold>
      </Section>
      <Section id="sources" title="Where do the market figures come from?">
        <ul className="vd-links">
          <li><a href="https://fred.stlouisfed.org/series/DGS10">Ten-year Treasury rate</a>, US Federal Reserve</li>
          <li><a href="https://fred.stlouisfed.org/series/BAA10YM">Corporate borrowing spread over Treasury</a>, Moody&rsquo;s through the US Federal Reserve</li>
          <li><a href="https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datacurrent.html">Sector risk, equity premium and spread tables</a>, Aswath Damodaran, New York University</li>
        </ul>
      </Section>
    </Page>
  )
}
