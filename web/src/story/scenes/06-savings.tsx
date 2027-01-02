import { type Frame, inkOf, tw } from '../engine'
import { type Facts, money, word } from '../facts'
import type { Ctx, Scene } from '../types'
import { brief, field, said, words, years } from './a-lib'
import './a.css'

/* The same five years, now in dollars a year: what joining cost and what it saved. */
export function story(f: Facts) {
  const peak = Math.max(...f.savings)
  const from = f.savings.findIndex((v) => v > peak - 0.05)
  const lead = f.savings.findIndex((v, i) => v >= f.costs[i]!)
  const first = lead === 0 ? 'Savings were larger than the cost of joining from year one.'
    : lead === 1 ? 'Joining the businesses cost money first.'
    : lead < 0 ? 'Joining the businesses cost more than the savings in all five years.'
    : `For the first ${word(lead)} years, joining the businesses cost more than the savings.`
  return { peak, from, first, plateau: `By year ${word(from + 1)} the plan expected ${said(peak)} a year in savings.` }
}

function frame(c: Ctx): Frame {
  const out: Frame = new Map(), g = years(c), { f, m, W } = c, { lab, x, col, box } = g, st = story(f)
  const base = g.floor, bw = Math.min(c.stacked ? 30 : 92, col * (c.stacked ? 0.42 : 0.3)), gap = c.stacked ? 2 : 4
  const figure = brief(st.peak), unitY = box.y + lab
  /* the bracket runs from the first year of the level amount to year five */
  const bx0 = x(st.from) + gap / 2, bx1 = x(4) + gap / 2 + bw
  const span = st.from === 4 ? bw * 3 : bx1 - bx0
  const size = Math.max(48, Math.min(c.stacked ? 100 : 230, c.H * 0.24, Math.max(span, c.stacked ? 150 : 380) / tw(figure, 1, { f: 'd', wt: 760 })))
  const up = inkOf(figure, size, { f: 'd' }).up, sub = c.stacked ? lab * 1.1 : Math.max(18, Math.min(28, c.H * 0.028))
  const head = unitY + 14 + up + sub * 1.7 + 24
  const top = Math.max(...f.savings, ...f.costs)
  const k = (base - head) / top, h = (v: number) => v * k
  /* the surface sinks first: nothing grows until it has arrived */
  const sink: [number, number] = [0.1, 0.46]
  out.set('field', { ...field(c, base), win: sink })
  out.set('zero', { k: 'line', x1: 0, y1: base, x2: W, y2: base, stroke: 'white', sw: 2, z: 5, win: sink, out: [0.2, 0.52] })
  out.set('unit', words(m, unitY, lab * 1.1, 'Annual savings and costs', { wt: 700 }))
  out.set('planTag', c.stacked ? words(box.x + box.w, unitY, lab, 'Five-year plan', { a: 'end', wt: 700, fill: 'pale' }) : words(m, g.yearY, lab, 'Five-year plan', { wt: 700, fill: 'pale' }))
  for (let i = 0; i < 5; i++) {
    const px = x(i), spent = f.costs[i]!, saved = f.savings[i]!
    out.set(`year${i + 1}`, { k: 'line', x1: px, y1: base, x2: px, y2: base, stroke: 'pale', sw: 2, o: 0, win: sink })
    out.set(`yearL${i + 1}`, words(px, g.yearY, lab, `Year ${i + 1}`, { a: 'middle', wt: 550 }))
    const win: [number, number] = [0.36 + i * 0.07, 0.62 + i * 0.07]
    const grow = { from: { y: base, h: 0 }, win, to: { y: base, h: 0 }, out: [0.02 + i * 0.05, 0.3 + i * 0.05] as [number, number] } /* years leave in order, so the stage is never bare */
    if (spent > 0) out.set(`spent${i + 1}`, { k: 'rect', x: px - gap / 2 - bw, y: base - h(spent), w: bw, h: h(spent), fill: 'fees', stroke: 'pale', sw: 2, ...grow })
    out.set(`saved${i + 1}`, { k: 'rect', x: px + gap / 2, y: base - h(saved), w: bw, h: h(saved), fill: 'ice', ...grow })
  }
  /* the first pair named, each by a short upright leader */
  const narrow = col < 130, ls = c.stacked ? lab : lab * 1.1
  const tags: [string, number, number, string, string][] = [
    ['saved', x(0) + gap / 2 + bw / 2, h(f.savings[0]!), money(f.savings[0]!), 'saved'],
    ['spent', x(0) - gap / 2 - bw / 2, h(f.costs[0]!), money(f.costs[0]!), 'spent'],
  ]
  const wide = (t: typeof tags[number]) => t[1] + 7 + (narrow ? Math.max(tw(t[3], ls, { wt: 700 }), tw(t[4], ls, { wt: 700 })) : tw(`${t[3]} ${t[4]}`, ls, { wt: 700 }))
  let clear = base - Math.max(h(f.savings[0]!), h(f.costs[0]!))
  const reach = Math.max(...tags.map(wide))
  for (let i = 1; i < 5; i++) if (x(i) - gap / 2 - bw < reach + 4) clear = Math.min(clear, base - Math.max(h(f.savings[i]!), h(f.costs[i]!)))
  const lines = narrow ? 2 : 1
  let line = clear - 12 - (lines - 1) * ls * 1.15
  for (const t of tags) {
    const [name, cx, tall, value, what] = t
    if (narrow) {
      out.set(`${name}Tag`, words(cx + 6, line, ls, value, { wt: 700, win: [0.74, 0.94] }))
      out.set(`${name}Tag2`, words(cx + 6, line + ls * 1.15, ls, what, { wt: 700, win: [0.74, 0.94] }))
    } else out.set(`${name}Tag`, words(cx + 7, line, ls, `${value} ${what}`, { wt: 700, win: [0.74, 0.94] }))
    out.set(`${name}Lead`, { k: 'line', x1: cx, y1: base - tall, x2: cx, y2: line - ls * 0.75, stroke: 'white', sw: 1.5, z: 4, from: { y2: base - tall }, win: [0.7, 0.9] })
    line -= ls * (narrow ? 2.6 : 1.7)
  }
  /* one flat bracket over the level years and the amount a year, on its right end */
  const by = base - h(top) - 14, right = Math.min(bx1, box.x + box.w)
  const left = st.from === 4 ? right - span : bx0
  out.set('plat', { k: 'line', x1: left, y1: by, x2: right, y2: by, stroke: 'white', sw: 2, from: { x2: left }, win: [0.76, 0.92] })
  out.set('platL', { k: 'line', x1: left + 1, y1: by, x2: left + 1, y2: by + 9, stroke: 'white', sw: 2, win: [0.76, 0.86] })
  out.set('platR', { k: 'line', x1: right - 1, y1: by, x2: right - 1, y2: by + 9, stroke: 'white', sw: 2, win: [0.86, 0.94] })
  out.set('annualSub', words(right, by - 12, sub, 'saved a year', { a: 'end', wt: 650, win: [0.82, 0.98] }))
  out.set('annual', words(right, by - 12 - sub * 1.45, size, figure, { f: 'd', wt: 760, a: 'end', win: [0.8, 0.98] }))
  return out
}

export const scene: Scene = {
  id: 'savings', chapter: 'Financing',
  beats: () => [{ id: 'savings', travel: 0.9, hold: 0.6, frame, ratio: 0.9 }],
  question: () => 'What savings were expected?',
  place: (v) => {
    const y = v.top + Math.max(16, v.H * 0.026)
    return { head: { x: v.m, y, w: v.W * 0.6 }, foot: { x: v.W - v.m - v.W * 0.28, y: y + 6, w: v.W * 0.28, right: true } }
  },
  pieces: ({ f, open }) => [
    { slot: 'head', node: <p>{story(f).first} {story(f).plateau}</p> },
    { slot: 'foot', controls: true, node: <button type="button" className="more" onClick={() => open('savings')}>See all five years</button> },
  ],
  describe: ({ f }) => `Five-year plan, millions of dollars a year. Saved: ${f.savings.map((v) => money(v)).join(', ')}. Spent on joining the businesses: ${f.costs.map((v) => money(v)).join(', ')}.`,
}
