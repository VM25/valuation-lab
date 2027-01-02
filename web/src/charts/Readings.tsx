/* Later results: one square per company, year and measure. */
import { type LaterOutcome, MEASURE_NAME, day, laterOutcome } from '../story/facts'
import type { Later } from '../types'

export const LATER: Record<LaterOutcome, string> = { inside: 'Inside the expected range', higher: 'Outside, higher', lower: 'Outside, lower', missing: 'Not reported' }

export function Squares({ rows }: { rows: Later[] }) {
  return (
    <ul className="vd-squares">
      {rows.map((r) => (
        <li key={r.measure + r.end} className={`s-${laterOutcome(r)}`} title={`${MEASURE_NAME[r.measure]}, year ended ${day(r.end)}: ${LATER[laterOutcome(r)]}`}>
          <span className="vd-sr">{MEASURE_NAME[r.measure]}, year ended {day(r.end)}: {LATER[laterOutcome(r)]}</span>
        </li>
      ))}
    </ul>
  )
}
export function SquareKey() {
  return (
    <ul className="vd-key">
      {(Object.keys(LATER) as LaterOutcome[]).map((k) => <li key={k}><i aria-hidden className={`s-${k}`} />{LATER[k]}</li>)}
    </ul>
  )
}
