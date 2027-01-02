import { Finding } from './01-price'
/* The finding of all the deals, and then the ending: the opening picture returns in its own places, now with
   the second edge and the answer. */
import type { Deal } from '../../types'
import { type Frame, fit, inkOf, tw } from '../engine'
import { cap, day, moneyLong, word } from '../facts'
import type { Facts, Study } from '../facts'
import { opening } from '../geometry'
import type { Ctx, Scene } from '../types'
import { block, wrap } from './c-kit'
import './c.css'

const held = (f: Facts) => (f.maximum === null ? null : f.maximum / f.price)
const answerOf = (f: Facts) => {
  if (f.maximum === null) return { big: 'Uncertain', after: `The agreed price was ${moneyLong(f.price)}. The buyer share price before the announcement was estimated, so no conclusion is drawn on whether the price was too high.` }
  return { big: `About ${moneyLong(f.maximum, 0)}`, after: `within the risk limits, with a different financing mix. The agreed price was ${moneyLong(f.price)}.` }
}
const GENERAL = 'A deal can look profitable on plan and still expose shareholders to large losses if sales or profit margins disappoint.'
const takeaway = (s: Study) => `When sales and profit margins were held to plan, ${word(s.clears)} of the ${word(s.deals.length)} deals stopped clearly exceeding the limits.`
const SCOPE = (s: Study) => `${cap(word(s.deals.length))} completed acquisitions. The limits were chosen for comparison. Actual results can fall outside the estimates.`

/** The strip of scene 01, rejoined, with the estimate marked in it. */
function edges(out: Frame, c: Ctx) {
  const g = opening(c), s = g.strip, r = held(c.f)
  out.set('field', { k: 'rect', x: 0, y: s.y + s.h / 2, w: c.W, h: c.H - s.y - s.h / 2 + 2, fill: 'deep', z: 0, win: [0.05, 0.6] })
  const kept = r === null ? 1 : Math.min(1, r), end = r === null ? 1 : r
  out.set('purchase', { k: 'rect', x: s.x, y: s.y, w: s.w * kept, h: s.h, fill: 'white', win: [0.1, 0.65] })
  if (r !== null && r < 1) out.set('tip', { k: 'rect', x: s.x + s.w * r, y: s.y, w: s.w * (1 - r), h: s.h, fill: 'loss', win: [0.15, 0.7] })
  if (r !== null && r >= 1) out.set('extension', { k: 'rect', x: s.x + s.w, y: s.y, w: s.w * (r - 1), h: s.h, fill: 'none', stroke: 'ice', sw: 2, win: [0.15, 0.7] })
  const ls = c.stacked ? 14 : 18, right = s.x + s.w
  const paid = `Agreed price ${moneyLong(c.f.price)}`
  const ex = s.x + s.w * end
  if (r !== null) {
    const label = `Estimate: about ${moneyLong(c.f.maximum!, 0)}`
    out.set('cut', { k: 'line', x1: ex, y1: s.y - 8, x2: ex, y2: s.y + s.h + ls + 18, stroke: 'white', sw: 2, win: [0.6, 0.8] })
    out.set('cutLabel', { k: 'text', x: Math.min(right, ex) - 8, y: s.y + s.h + ls + 18, s: ls, t: label, a: 'end', wt: 700, win: [0.72, 0.92] })
    out.set('paidLine', { k: 'line', x1: right - 1, y1: s.y + s.h, x2: right - 1, y2: s.y + s.h + ls * 2 + 30, stroke: 'white', sw: 2, win: [0.6, 0.8] })
  }
  const paidY = r === null ? s.y + s.h + ls + 16 : s.y + s.h + ls * 2 + 30
  out.set('paidLabel', { k: 'text', x: right - (r === null ? 0 : 9), y: paidY, s: ls, t: paid, a: 'end', fill: 'pale', wt: 650, win: [0.72, 0.92] })
  return { g, s, ls, under: paidY + 10 }
}

function first(c: Ctx): Frame {
  const out: Frame = new Map(), { m, W } = c, { g, under } = edges(out, c), a = answerOf(c.f)
  out.set('priceLabel', { k: 'text', x: g.label.x, y: g.label.y, s: c.stacked ? 17 : 22, t: 'Agreed price', wt: 650, win: [0.62, 0.86] })
  out.set('priceFigure', { k: 'text', f: 'd', x: g.x, y: g.base, s: g.size, t: g.figure, wt: 760, on: 'purchase', win: [0.62, 0.9] })
  out.set('priceUnit', { k: 'text', f: 'd', x: g.unitX, y: g.unitBase, s: g.unitSize, t: g.unit, wt: 740, win: [0.64, 0.92] })
  /* the answer, in the lower field where the reason to keep reading stood */
  const room = c.bottom - under - 10
  if (c.stacked) {
    /* the answer, what it rests on, and the general warning: each step down gives up size until all three fit */
    const set = ([bs, ss, gs]: number[]) => {
      const one = Math.min(bs!, fit(a.big, W - 2 * m, 200, { f: 'd', wt: 760 }))
      const big = bs! < 50 ? { lines: [a.big], s: one, step: one * 1.02 } : block(a.big, W - 2 * m, room * 0.5, bs!, 24, { f: 'd', wt: 760 }, 1.02)
      const small = block(a.after, W - 2 * m, room, ss!, 14, { wt: 500 }, 1.32), gen = block(GENERAL, W - 2 * m, room, gs!, 12.5, {}, 1.32)
      return { big, small, gen, h: big.lines.length * big.step + small.lines.length * small.step + gen.lines.length * gen.step + 30 }
    }
    let t = set([58, 19, 16])
    for (const step of [[48, 17, 15], [38, 15.5, 14], [32, 14, 12.5]]) if (t.h > room) t = set(step)
    const { big, small, gen } = t, y0 = under + Math.max(2, Math.min(40, (room - t.h) * 0.4))
    big.lines.forEach((l, i) => out.set(`ans-${i}`, { k: 'text', f: 'd', x: m, y: y0 + big.s * 0.8 + i * big.step, s: big.s, t: l, wt: 760, win: [0.74, 0.96] }))
    const sy = y0 + big.lines.length * big.step + 6
    small.lines.forEach((l, i) => out.set(`after-${i}`, { k: 'text', x: m, y: sy + small.s + i * small.step, s: small.s, t: l, win: [0.78, 1] }))
    const gy = sy + small.lines.length * small.step + 14
    gen.lines.forEach((l, i) => out.set(`gen-${i}`, { k: 'text', x: m, y: gy + gen.s + i * gen.step, s: gen.s, t: l, fill: 'pale', win: [0.82, 1] }))
    return out
  }
  /* wide: the answer stands left of the two edge labels, which hang at the right */
  const labelsLeft = Math.min(W - m - 330, m + (W - 2 * m) * Math.min(1, held(c.f) ?? 1) - tw(`Estimate: about ${moneyLong(c.f.maximum ?? 0, 0)}`, 18, { wt: 700 }) - 48)
  const width = labelsLeft - m, top = g.strip.y + g.strip.h + 14, h = c.bottom - top - 14
  const size = Math.min(104, h * 0.6, fit(a.big, width, 200, { f: 'd', wt: 760 }))
  const small = block(a.after, width, h - size * 0.95 - 6, 23, 15, { wt: 500 }, 1.3)
  const base = top + inkOf(a.big, size, { f: 'd', wt: 760 }).up + 6 + Math.max(0, h - size * 0.95 - small.lines.length * small.step - 20) * 0.4
  out.set('ans-0', { k: 'text', f: 'd', x: m, y: base, s: size, t: a.big, wt: 760, win: [0.74, 0.96] })
  small.lines.forEach((t, i) => out.set(`after-${i}`, { k: 'text', x: m, y: base + small.s + 14 + i * small.step, s: small.s, t, win: [0.8, 1] }))
  /* the general warning takes the open corner under the two edge labels */
  const gx = Math.max(labelsLeft + 40, W - m - 400), gen = block(GENERAL, W - m - gx, c.bottom - under - 24, 20, 14, {}, 1.35)
  const gy = Math.max(under + 14, Math.min(base - small.s, c.bottom - 14 - gen.lines.length * gen.step))
  gen.lines.forEach((t, i) => out.set(`gen-${i}`, { k: 'text', x: gx, y: gy + gen.s + i * gen.step, s: gen.s, t, fill: 'pale', win: [0.84, 1] }))
  return out
}

/* ---------- the finding, just before the ending ---------- */
/** Nine marks: whether a limit was still clearly crossed with sales and margins on plan. */
function nine(c: Ctx): Frame {
  const out: Frame = new Map(), { m, W, study } = c, head = c.slot('head')
  const x0 = c.stacked ? m : Math.max(head.x + head.w + 56, m + (W - 2 * m) * 0.42), y0 = c.stacked ? c.free.y : c.top + 26
  const w = W - m - x0, y1 = c.stacked ? c.free.y + c.free.h : c.bottom - 18
  const ks = c.stacked ? 13 : 17, ns = c.stacked ? 13 : 17, key = wrap(KEY, ks, w)
  key.forEach((t, i) => out.set(`lk-${i}`, { k: 'text', x: x0, y: y0 + ks + i * ks * 1.3, s: ks, t, fill: 'pale', win: [0.7, 0.92] }))
  const top = y0 + key.length * ks * 1.3 + (c.stacked ? 16 : 26), cw = w / 3, row = (y1 - top) / 3
  const sq = Math.max(16, Math.min(cw * 0.62, row - ns * 2.5 - 14, 150))
  study.deals.forEach((d: Deal, n) => {
    const x = x0 + cw * (n % 3), y = top + row * Math.floor(n / 3), me = d.id === c.f.d.id, clear = d.steady.clearOnPlannedResults
    out.set(`nine-${d.id}`, { k: 'rect', x: x + 1, y, w: sq, h: sq, fill: clear ? 'none' : 'loss', stroke: clear ? 'ice' : undefined, sw: 2, win: [0.32 + n * 0.035, 0.6 + n * 0.035], from: { y: y + 16 } })
    wrap(d.target, ns, cw - 10, { wt: me ? 750 : 500 }).slice(0, 2).forEach((t, i) => out.set(`nn-${d.id}-${i}`, { k: 'text', x, y: y + sq + ns * (i * 1.12 + 1.4), s: ns, t, wt: me ? 750 : 500, fill: me ? 'white' : 'pale', win: [0.62 + n * 0.02, 0.86 + n * 0.015] }))
    if (me) out.set('mine', { k: 'rect', x: x - 4, y: y - 5, w: sq + 10, h: sq + 10, fill: 'none', stroke: 'white', sw: 2, win: [0.7, 0.92] })
  })
  return out
}
const KEY = 'Filled: a limit was still clearly crossed. Open: no longer clearly crossed.'

export const finding: Scene = {
  id: 'finding', chapter: 'Results', small: true,
  beats: () => [{ id: 'finding', travel: 1, hold: 0.6, frame: nine, ratio: 1.15 }],
  question: () => 'Where did the risk come from?',
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: (v.W - 2 * v.m) * 0.34 },
    foot: { x: v.m, y: v.bottom - Math.max(16, v.H * 0.025), w: (v.W - 2 * v.m) * 0.34, foot: true },
  }),
  pieces: ({ study }) => [
    { slot: 'head', node: <p className="c-say">{takeaway(study)}</p> },
    { slot: 'foot', node: <p className="note">{SCOPE(study)}</p> },
  ],
  describe: ({ study }) => `${study.deals.map((d) => `${d.target}: ${d.steady.clearOnPlannedResults ? 'no longer clearly crossed a limit' : 'still clearly crossed a limit'}`).join('; ')}.`,
}

/** The words of scene 01, kept only for their size, so the picture lands exactly where it began. */
export const scene: Scene = {
  id: 'lesson', chapter: 'Results',
  beats: () => [
    { id: 'lesson', travel: 1.1, hold: 0.8, frame: first, ratio: 1.8 },
  ],
  question: ({ f }) => f.question,
  /* the same places as scene 01 */
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: v.W * 0.62 },
    who: { x: v.W - v.m - v.W * 0.26, y: v.top + Math.max(24, v.H * 0.036), w: v.W * 0.26, right: true },
    foot: { x: v.m, y: v.bottom - Math.max(14, v.H * 0.025), w: Math.min(980, v.W - 2 * v.m), foot: true },
  }),
  pieces: (w) => [
    { slot: 'who', node: <p className="who">{w.f.d.acquirer} <span>buys</span> {w.f.d.target}<br /><span>Announced {day(w.f.d.announced)}</span></p> },
    { slot: 'foot', node: <div className="c-ghost" aria-hidden="true"><Finding study={w.study} /></div> },
    { slot: 'foot', node: <div className="c-ghost" aria-hidden="true"><span className="more">How was risk judged?</span></div> },
  ],
  describe: ({ f }) => {
    const a = answerOf(f), r = held(f)
    return `The price strip from the start, ${moneyLong(f.price)}.${r === null ? '' : ` A line marks the estimated maximum, about ${moneyLong(f.maximum!, 0)}, ${r < 1 ? 'inside the strip' : 'past the end of the strip'}.`} ${a.big} ${a.after} ${GENERAL}`
  },
}
