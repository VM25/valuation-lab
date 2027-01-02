import { Link } from 'react-router'
import { day, limitFor, pct, TEST, TESTS, word } from '../facts'
import type { PanelProps } from '.'

export function Sources({ f, study, lib, details }: PanelProps) {
  const sets = ['strict', 'reference', 'lenient'] as const
  const returns = details.filter((x) => study.deals.some((d) => d.id === x.id)).map((x) => x.acquirer.requiredReturn)
  const holds = study.deals.filter((d) => d.steady.share >= 90).length, least = study.deals.toSorted((a, b) => a.steady.share - b.steady.share)[0]!
  const clears = study.clears
  return (
    <>
      <h2>Assumptions and sources</h2>
      <p>The figures for {f.d.target} come from filings dated before closing, then are checked against later reports.</p>

      <h3>Terms</h3>
      <dl>
        <dt>Change in shareholder value</dt><dd>What the buyer&#x2019;s original shareholders hold with the deal, less what they would hold without it, under the same business conditions.</dd>
        <dt>Plan</dt><dd>The one case in which every forecast is met and the planned savings arrive as expected.</dd>
        <dt>EBITDA</dt><dd>Earnings before interest, taxes, depreciation and amortisation: what the business earns from its operations before those costs.</dd>
        <dt>Cash shortage</dt><dd>Cash falls below 2% of sales in any year, even after using the whole credit line.</dd>
        <dt>Estimated maximum price</dt><dd>The highest price, with the most favourable financing mix, that still meets every limit. It is not a price a seller agreed to accept.</dd>
      </dl>

      <h3>Risk limits</h3>
      <p>These limits were chosen for this study, to compare deals on one footing. Reference is the usual set.</p>
      <div className="scroll">
        <table>
          <thead><tr><th scope="col">Test</th><th scope="col" className="num">Strict</th><th scope="col" className="num">Reference</th><th scope="col" className="num">Lenient</th></tr></thead>
          <tbody>
            {TESTS.map((c) => (
              <tr key={c}>
                <th scope="row">{TEST[c].name}</th>
                {sets.map((s) => <td key={s} className="num">{c === 'average' ? 'at least ' : 'at most '}{pct(Math.abs(limitFor(lib.limits[s], c)), 0)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">The high-debt test looks at each year end from year three. Interest cover is checked every year.</p>

      <h3>What the estimates rest on</h3>
      <dl>
        <dt>Forecasts</dt><dd>Management forecasts in merger filings where available. Otherwise recent results, with sector growth fading to a long-run rate. FormFactor and Veeco had recent losses and no forecast, so their margins are matched to the share price.</dd>
        <dt>Required return</dt><dd>The five-year average ten-year Treasury rate, plus sector risk times the average equity premium.{returns.length === study.deals.length && ` The nine buyers average ${pct(returns.reduce((a, b) => a + b, 0) / returns.length)}.`} Advisers in the three early deals mostly used higher rates, so planned values lean high.</dd>
        <dt>Long-run growth</dt><dd>The lower of 2.5% and the average Treasury rate.</dd>
        <dt>Savings and integration cost</dt><dd>Amounts and timing as the companies disclosed them. Delivery is estimated from 40% to 120% of the amount, with delays up to 18 months. Where the cost of combining was not disclosed, it is set at one year of savings.</dd>
        <dt>Swings in results</dt><dd>Growth, margin, investment and working capital vary as they did at comparable listed companies, excluding those studied.</dd>
        <dt>Borrowing cost</dt><dd>The Treasury rate plus a spread set by interest cover and market conditions at the time of the deal.</dd>
        <dt>Funding limits at closing</dt><dd>Net debt up to 4.5 times EBITDA, new shares up to half the existing number and cash of at least 2% of sales. Higher levels apply where the actual deal shows they were available.</dd>
      </dl>

      <h3>How firm the results are</h3>
      <ul>
        <li>With sales and profit margins held to plan, {word(clears)} of the {word(study.deals.length)} deals no longer clearly crossed a limit.</li>
        <li>In {word(holds)} deals the conclusion held under at least 90% of single assumption changes.{holds < study.deals.length && ` ${least.target} was lowest, at ${pct(least.steady.share, 0)}.`}</li>
        <li>Later results fell outside the expected ranges more often than they should have. The ranges proved too narrow, mostly for margins and debt.</li>
      </ul>

      <h3>Gaps and scope</h3>
      <ul>
        <li>These are {word(study.deals.length)} completed acquisitions, mostly tied to chip making and mostly from 2016 to 2018. Abandoned deals are absent.</li>
        <li>For Coherent, Keysight and Thermo Fisher the filings lack the last share price before the announcement. A filed average or range stands in, and it affects only mixes with new shares.</li>
        <li>Nothing here forecasts shareholder approval, completion, market reaction or investment performance.</li>
      </ul>

      <h3>Merger filings</h3>
      <ul>
        {study.deals.map((d) => <li key={d.id}><a href={d.filing.url} target="_blank" rel="noreferrer">{d.acquirer} and {d.target}</a>, filed {day(d.filing.date)}</li>)}
      </ul>
      <p className="note">Prices, funding, forecasts and planned savings come from merger filings. Balance sheets and later results come from annual and quarterly reports. Market rates come from the US Federal Reserve and sector figures from Aswath Damodaran at New York University.</p>
      <p><Link to="/assumptions">Open the full assumptions page</Link></p>
      <p><a href="https://github.com/VM25/valuation-lab" target="_blank" rel="noreferrer">Project code and figures on GitHub</a></p>
    </>
  )
}
