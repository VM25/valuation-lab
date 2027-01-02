/* One ruler per risk test. Only what lies beyond the limit carries the risk colour. */
import type { Condition, Limits } from '../types'
import { TEST, TESTS, limitFor, pct, signed } from '../story/facts'

type Reading = { average: number; worst: number; loss: number; cash: number; debt: number; interest: number }
export type Verdict = 'Crossed' | 'Within' | 'Too close to call'

export function verdicts(broken: Condition[], open: Condition[] = []): Record<Condition, Verdict> {
  return Object.fromEntries(TESTS.map((c) => [c, broken.includes(c) ? 'Crossed' : open.includes(c) ? 'Too close to call' : 'Within'])) as Record<Condition, Verdict>
}

export const readingWords = (c: Condition, v: number) =>
  c === 'average' ? signed(v) : c === 'downside' ? `${pct(Math.max(0, -v))} loss` : pct(v)
export const limitWords = (c: Condition, l: Limits) =>
  c === 'average' ? 'at least 0%' : c === 'downside' ? `at most ${pct(-l.worst, 0)} loss` : `at most ${pct(limitFor(l, c), 0)}`

export const limitShort = (c: Condition, l: Limits) =>
  limitWords(c, l).replace('at least ', 'min ').replace('at most ', 'max ').replace(' loss', '')

/** The six tests for one set of figures. Crossed and within come from the stored judgment. */
export function Tests({ reading, limits, result }: { reading: Reading; limits: Limits; result: Record<Condition, Verdict> }) {
  return (
    <ul className="vd-tests">
      {TESTS.map((c) => {
        const raw = c === 'downside' ? reading.worst : reading[c]
        const value = c === 'downside' ? Math.max(0, -raw) : raw
        const limit = Math.abs(limitFor(limits, c))
        const bad = result[c] === 'Crossed'
        /* the average test is a floor at zero, the others are ceilings */
        const floor = c === 'average'
        const lo = floor ? Math.min(-10, value * 1.15) : 0
        const hi = floor ? Math.max(10, value * 1.15) : Math.max(limit * 2, value * 1.12)
        const x = (v: number) => (100 * (v - lo)) / (hi - lo)
        return (
          <li key={c} className={bad ? 'bad' : undefined}>
            <p className="vd-test-name">{TEST[c].name}</p>
            <p className="vd-test-value"><b>{readingWords(c, raw)}</b> <span>{result[c]}. Limit: {limitWords(c, limits)}.</span></p>
            <div aria-hidden className="vd-test-bar">
              {floor ? (
                <span className={value < 0 ? 'p-loss' : 'p-price'} style={{ left: `${x(Math.min(0, value))}%`, width: `${Math.abs(x(value) - x(0))}%` }} />
              ) : (
                <>
                  <span className="p-price" style={{ left: 0, width: `${x(bad ? Math.min(value, limit) : value)}%` }} />
                  {bad && value > limit && <span className="p-loss" style={{ left: `${x(limit)}%`, width: `${x(value) - x(limit)}%` }} />}
                </>
              )}
              <i style={{ left: `${x(floor ? 0 : limit)}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
