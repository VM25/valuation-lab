import { useState } from 'react'
import { day, fiscalYear, laterOutcome, MEASURE_NAME, MEASURES, readingText, splitWords, word } from '../facts'
import type { PanelProps } from '.'

const SAID = { inside: 'Within the expected range', higher: 'Outside, higher than expected', lower: 'Outside, lower than expected', missing: 'Unavailable' }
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
      <p>Later reported results for each combined company, beside the figures expected before closing. Only full years after the deal are counted.</p>
      {study.later.length > 0 && (
        <p className="lead">Of {study.later.length} comparisons, {splitWords(study.later)}. The ranges were designed to cover 90% of outcomes, or about {study.expectedInside} of the {study.later.length - study.missing} available results.</p>
      )}
      <label className="c-sort">Deal <select value={id} onChange={(e) => setId(e.target.value)}>{study.deals.map((d) => <option key={d.id} value={d.id}>{d.acquirer} buys {d.target}</option>)}</select></label>
      {!detail ? <p role="status">The later results for {deal.target} have not loaded.</p> : (
        <>
          <p>{rows.length ? `Of the ${word(rows.length)} full-year comparisons for ${deal.acquirer}, ${splitWords(rows, word)}.` : `No full-year results are available for ${deal.acquirer}.`}</p>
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
      <p className="note">An expected figure is a single estimate. Each result is marked within or outside the expected range, but the ends of the range are not available, so no range is drawn. A later margin or debt figure alone does not show a gain or loss for shareholders.</p>
    </>
  )
}
