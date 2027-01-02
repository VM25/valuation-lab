import { useState } from 'react'
import { library } from '../../data'
import type { Condition, Limits } from '../../types'
import { type Frame, fit, inkOf, tw } from '../engine'
import { type Facts, TEST, asLoss, cap, list, pct, poss, signed, word } from '../facts'
import type { Ctx, Scene } from '../types'
import { seamMarks } from './07-plan'

/* The study's chosen limits live in the library file and facts.ts does not carry them. The request is the
   one the page already makes, so the values are here before any scene is drawn. */
let limits: Limits | null = null
library().then((l) => { limits = l.limits.reference }, () => {})

/* the worst losses first: that row is the one that travels from the field of outcomes */
const ORDER: Condition[] = ['downside', 'loss', 'cash', 'debt', 'interest', 'average']
const crossedOf = (f: Facts) => ORDER.filter((x) => f.broken.includes(x))

const NAME: Record<Condition, string> = {
  downside: 'Average loss in the worst 5% of outcomes',
  loss: 'Chance of losing value',
  cash: 'Chance of running short of cash',
  debt: 'Chance of net debt above 4.5 times EBITDA',
  interest: 'Chance EBITDA falls below three times interest',
  average: 'Average change in shareholder value',
}
function reading(f: Facts, t: Condition) {
  if (t === 'downside') return asLoss(f.worst)
  if (t === 'average') return asLoss(f.d.base.average)
  return f.d.base[t]
}
const shown = (f: Facts, t: Condition) => (t === 'average' ? signed(f.d.base.average) : pct(reading(f, t)))
function limitOf(t: Condition) {
  if (t === 'average') return 0
  if (!limits) return null
  return t === 'downside' ? -limits.worst : limits[t]
}
function wrap(text: string, width: number, size: number) {
  if (tw(text, size, { wt: 650 }) <= width) return [text]
  const words = text.split(' ')
  let best = [text, ''], score = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), s = Math.max(tw(a, size, { wt: 650 }), tw(b, size, { wt: 650 }))
    if (s < score) { score = s; best = [a, b] }
  }
  return best
}

function frameFor(shownCount: number) {
  return (c: Ctx): Frame => {
    const out: Frame = new Map(), f = c.f, all = crossedOf(f), tests = all.slice(0, shownCount), k = tests.length
    const head = c.slot('head'), span = c.bottom - c.top
    const zone = c.stacked
      ? { x: c.m, y: c.free.y + 4, w: c.W - 2 * c.m, h: c.free.h - 6 }
      : { x: c.m, y: Math.max(head.y + head.h + 44, c.top + span * 0.4), w: c.W - 2 * c.m, h: 0 }
    if (!c.stacked) zone.h = c.bottom - 30 - zone.y
    if (!k) {
      out.set('noLimit', { k: 'text', x: c.m, y: zone.y + zone.h / 2, t: 'No limit crossed', s: fit('No limit crossed', zone.w, 120, { f: 'd' }), f: 'd' })
      return out
    }
    const gap = c.stacked ? 14 : 90
    const cols = tests.map((_, i) => c.stacked
      ? { x: zone.x, y: zone.y + i * ((zone.h - gap * (k - 1)) / k + gap), w: zone.w, h: (zone.h - gap * (k - 1)) / k }
      : { x: zone.x + i * ((zone.w - gap * (k - 1)) / k + gap), y: zone.y, w: (zone.w - gap * (k - 1)) / k, h: zone.h })

    const ns = c.stacked ? (k > 2 ? 13.5 : 15) : k > 2 ? 18 : 21, ls = c.stacked ? 13 : 17, face = { f: 'd' as const, wt: 770 }
    /* side by side or stacked, the readings are equals: one size, the largest that suits every one */
    const place = (i: number) => {
      const q = cols[i]!
      return c.stacked && k === 1 ? { ...q, y: q.y + Math.max(0, q.h - 270) * 0.2, h: Math.min(270, q.h) } : q
    }
    const barOf = (h: number) => Math.round(Math.max(c.stacked && k > 2 ? 12 : 18, Math.min(c.stacked ? 44 : 74, h * 0.13)))
    const lines = Math.max(...tests.map((t, i) => wrap(NAME[t], place(i).w, ns).length))
    const equal = Math.max(30, Math.min(...tests.map((t, i) => {
      const q = place(i), value = shown(f, t), up = inkOf(value, 1, face).up
      const barY = q.y + q.h - (ls + 8) - barOf(q.h)
      return Math.min(fit(value, q.w, c.stacked ? 150 : 300, face), (barY - (ls + 10) - (q.y + lines * ns * 1.2) - 26) / (up + 0.04))
    })))
    tests.forEach((t, i) => {
      /* one crossed test stands enormous in the middle of the space */
      const q = place(i)
      const name = wrap(NAME[t], q.w, ns), value = shown(f, t), up = inkOf(value, 1, face).up
      const barH = barOf(q.h)
      const under = ls + 8, over = ls + 10
      const barY = q.y + q.h - under - barH
      const size = equal
      /* the digits clear the limit label by a little of their own size */
      const valueBase = barY - over - 6 - size * 0.05
      /* stacked, the name sits right on its number; side by side, the names share one line */
      const top = c.stacked ? valueBase - up * size - 12 - (name.length - 1) * ns * 1.2 : q.y + ns
      name.forEach((line, n) => out.set(`name${n}-${t}`, { k: 'text', x: q.x, y: top + n * ns * 1.2, t: line, s: ns, wt: 650 }))
      out.set(`value-${t}`, { k: 'text', x: q.x, y: valueBase, t: value, s: size, ...face })

      const v = reading(f, t), lim = limitOf(t), max = Math.max(v, lim ?? 0) * 1.1 || 1, at = (n: number) => q.x + (n / max) * q.w
      const within = lim === null ? v : Math.min(v, lim), excessName = t === 'downside' ? 'row1' : `excess-${t}`
      out.set(`track-${t}`, { k: 'rect', x: q.x, y: barY + barH / 2 - 0.5, w: q.w, h: 1, fill: 'grid', z: 1 })
      if (within > 0) out.set(`within-${t}`, { k: 'rect', x: at(0), y: barY, w: at(within) - at(0), h: barH, fill: 'pale', from: { w: 0 }, win: [0.35, 0.75] })
      out.set(excessName, { k: 'rect', x: at(within), y: barY, w: at(v) - at(within), h: barH, fill: 'loss', from: { x: at(within), w: 0 }, win: t === 'downside' ? [0.06, 0.6] : [0.45, 0.88] })
      out.set(`zeroTick-${t}`, { k: 'line', x1: q.x, y1: barY - 4, x2: q.x, y2: barY + barH + 4, stroke: 'pale', sw: 2 })
      const base = barY + barH + ls + 5
      const zeroText = t === 'downside' || t === 'average' ? 'Loss 0%' : 'Chance 0%'
      out.set(`zeroName-${t}`, { k: 'text', x: q.x, y: base, t: zeroText, s: ls, wt: 600, fill: 'pale' })
      const end = t === 'average' ? `${pct(v)} loss` : pct(v)
      out.set(`endName-${t}`, { k: 'text', x: at(v), y: base, t: end, s: ls, wt: 750, a: 'end' })
      if (lim !== null) {
        const x = at(lim), text = t === 'average' ? 'Limit: no average loss' : `Limit ${pct(lim, 0)}`, w = tw(text, ls, { wt: 750 })
        out.set(`limit-${t}`, { k: 'line', x1: x, y1: barY - 10, x2: x, y2: barY + barH + 6, stroke: 'white', sw: 3, win: [0.5, 0.8] })
        const left = x - w / 2 < q.x, right = x + w / 2 > q.x + q.w
        out.set(`limitName-${t}`, { k: 'text', x, y: barY - 15, t: text, s: ls, wt: 750, a: left ? 'start' : right ? 'end' : 'middle' })
      }
    })
    /* the deep plane of the outcomes sinks out of the way */
    /* it only goes down: its edge stays on zero for as long as it can be seen */
    const held: Frame = new Map()
    seamMarks(c, held)
    const plane = held.get('field')!
    if (plane.k === 'rect') out.set('field', { ...plane, y: c.H, h: 2, z: 0 })
    return out
  }
}

/** the meaning of a cash shortage, opened in place */
function Shortage({ buyer }: { buyer: string }) {
  const [on, set] = useState(false)
  return (
    <>
      <button type="button" className="more" aria-expanded={on} onClick={() => set(!on)}>Cash shortage explained</button>
      {on && <p className="note define">A cash shortage means {poss(buyer)} cash falls below 2% of sales, even after drawing on the credit line.</p>}
    </>
  )
}

export function limitsSentence(f: Facts) {
  const t = crossedOf(f)
  if (!t.length) return 'The planned financing stayed within every limit.'
  const plain = t.map((x) => TEST[x].plain)
  return `The planned financing crossed ${word(t.length)} ${t.length === 1 ? 'limit' : 'limits'}. ${cap(list(plain))}.`
}
/** what keeps a reader from confusing the chance of loss with the size of a bad loss */
export function limitsAside(f: Facts) {
  const L = limits, t = crossedOf(f)
  if (!L) return ''
  const chance = `The ${pct(f.loss)} chance of losing value`
  if (t.includes('downside') && !t.includes('loss')) return `${chance} was ${L.loss - f.loss < 2 ? 'just under' : 'within'} the ${pct(L.loss, 0)} limit. The size of the worst losses had a separate limit.`
  if (t.includes('downside') && t.includes('loss')) return 'The chance of a loss and the size of the worst losses have separate limits. The planned financing crossed both limits.'
  if (t.includes('loss')) return `The worst losses stayed within the limit. The ${pct(f.loss)} chance of any loss did not.`
  return `${chance} was within the ${pct(L.loss, 0)} limit, and so were the worst losses. Other limits were crossed.`
}

export const scene: Scene = {
  id: 'limits', chapter: 'Risk',
  beats: (f) => Array.from({ length: Math.max(1, crossedOf(f).length) }, (_, i) => ({ id: `limits-${i + 1}`, travel: i ? 0.6 : 0.95, hold: i === Math.max(0, crossedOf(f).length - 1) ? 0.55 : 0.3, frame: frameFor(i + 1), ratio: 0.9, passage: i ? { move: [0.04, 0.5], leave: [0, 0.3], arrive: [0.6, 0.96] } : undefined })),
  question: () => 'How much risk was acceptable?',
  small: true,
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: v.W * 0.52 },
    note: { x: v.W - v.m - v.W * 0.33, y: v.top + Math.max(24, v.H * 0.04), w: v.W * 0.33 },
  }),
  pieces: ({ f, open }) => [
    { slot: 'head', node: <p>{limitsSentence(f)}</p> },
    { slot: 'note', node: <p className="note">{limitsAside(f)} The limits were chosen to compare the nine deals.</p> },
    {
      slot: 'note', controls: true,
      node: (
        <div className="acts">
          <button type="button" className="more" onClick={() => open('tests')}>See all six risk limits</button>
          {crossedOf(f).includes('cash') && <Shortage buyer={f.buyer} />}
        </div>
      ),
    },
  ],
  describe: ({ f }) => crossedOf(f).map((t) => `${NAME[t]}: ${shown(f, t)}, limit ${limitOf(t) === null ? 'not loaded' : pct(limitOf(t)!, 0)}.`).join(' '),
}
