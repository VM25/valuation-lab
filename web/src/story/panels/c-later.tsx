import { useState } from 'react'
import { day, fiscalYear, laterOutcome, MEASURE_NAME, MEASURES, readingText, word } from '../facts'
import type { PanelProps } from '.'

const SAID = { inside: 'Inside the expected range', higher: 'Outside, higher than expected', lower: 'Outside, lower than expected', missing: 'Unavailable' }
const MEANS = {
  revenue: 'Sales for the fiscal year, in millions of dollars.',
  margin: 'EBITDA is earnings before interest, taxes, depreciation and amortisation. The margin is the part of each dollar of sales left as EBITDA.',
  leverage: 'Debt less cash, divided by one year of EBITDA. Zero means cash covered the debt.',
  coverage: 'One year of EBITDA divided by the year\u2019s interest. A larger figure means interest was easier to pay.',
}

export function LaterResults({ f, study, details, arg }: PanelProps) {
  const [id, setId] = useState(arg && study.deals.some((d) => d.id === arg) ? arg : f.d.id)
  const detail = details.find((x) => x.id === id) ?? (id === f.d.id ? f.det : undefined)
  const deal = study.deals.find((d) => d.id === id)!
  const rows = detail ? MEASURES.flatMap((m) => detail.later.filter((r) => r.wholeYear && r.measure === m)) : []
  return (
    <>
      <h2>Reported results</h2>
      <p>What each combined company later reported, beside the figure expected before closing. Only full years after the deal are counted.</p>
      {study.later.length > 0 && (
        <p className="lead">{study.inside} of {study.later.length} readings in the study fell inside ranges built to hold 90% of outcomes. Ranges that reliable would hold about {study.expectedInside}. The count does not say which readings should have landed inside.</p>
      )}
      <label className="c-sort">Deal <select value={id} onChange={(e) => setId(e.target.value)}>{study.deals.map((d) => <option key={d.id} value={d.id}>{d.acquirer} buys {d.target}</option>)}</select></label>
      {!detail ? <p role="status">The later results for {deal.target} have not loaded.</p> : (
        <>
          <p>For {deal.acquirer}, {word(rows.filter((r) => r.inside).length)} of {word(rows.length)} full-year readings fell inside.</p>
          <div className="scroll">
            <table>
              <caption>{deal.acquirer} and {deal.target} combined</caption>
              <thead><tr><th scope="col">Measure and year end</th><th scope="col" className="num">Expected</th><th scope="col" className="num">Reported</th><th scope="col">Result</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.measure}${r.year}`}>
                    <th scope="row">{MEASURE_NAME[r.measure]}<span className="c-sub">Fiscal {fiscalYear(r.end)}, ended {day(r.end)}</span></th>
                    <td className="num">{readingText(r.measure, r.expected)}</td>
                    <td className="num">{readingText(r.measure, r.reported)}</td>
                    <td>{SAID[laterOutcome(r)]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <h3>The four measures</h3>
      <dl>{MEASURES.map((m) => <div key={m}><dt>{MEASURE_NAME[m]}</dt><dd>{MEANS[m]}</dd></div>)}</dl>
      <p className="note">An expected figure is a single estimate. The export records whether a result fell inside its range but not where the range ended, so no range is drawn. A later margin or debt figure says nothing by itself about what shareholders gained.</p>
    </>
  )
}
