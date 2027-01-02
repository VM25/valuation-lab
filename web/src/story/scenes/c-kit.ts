/* Small helpers shared by scenes 13 to 15. */
import { tw } from '../engine'
import type { LaterOutcome } from '../facts'

/** breaks words into lines no wider than the measure */
export function wrap(t: string, s: number, width: number, o: { f?: 'd' | 's'; wt?: number } = {}) {
  const lines: string[] = []
  for (const w of t.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && tw(`${last} ${w}`, s, o) <= width) lines[lines.length - 1] = `${last} ${w}`
    else lines.push(w)
  }
  return lines
}
/** the same words at the largest size that keeps them inside both measures */
export function block(t: string, width: number, height: number, max: number, min: number, o: { f?: 'd' | 's'; wt?: number } = {}, lead = 1.14) {
  let s = max
  while (s > min && (wrap(t, s, width, o).length * s * lead > height || t.split(' ').some((w) => tw(w, s, o) > width))) s -= 1
  return { s, lines: wrap(t, s, width, o), step: s * lead }
}

/** One reading as a six-point outline, so any kind can turn into any other:
    inside is a square, higher points up, lower points down. A missing report is the square, unfilled and broken. */
export function reading(kind: LaterOutcome, x: number, y: number, w: number, h = w) {
  const up = kind === 'higher' ? h * 0.42 : 0, down = kind === 'lower' ? h * 0.42 : 0
  return [x, y + up, x + w / 2, y, x + w, y + up, x + w, y + h - down, x + w / 2, y + h, x, y + h - down]
}
export const READING_PAINT = {
  inside: { fill: 'white', stroke: undefined, dash: undefined },
  higher: { fill: 'ice', stroke: undefined, dash: undefined },
  lower: { fill: 'ice', stroke: undefined, dash: undefined },
  missing: { fill: 'none', stroke: 'line', dash: '4 3' },
} as const
export const READING_NAME: Record<LaterOutcome, string> = { inside: 'Within the range', higher: 'Outside, higher', lower: 'Outside, lower', missing: 'Unavailable' }
