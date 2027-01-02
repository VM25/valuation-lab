/* One company becomes nine. The price strip of the featured deal folds into its own row, then the same
   nine rows are read three ways: the plan, the planned financing, and the price beside the estimate. */
import type { Deal } from '../../types'
import { type Frame, tw } from '../engine'
import { cap, list, money, moneyLong, signed, TEST, TESTS, word } from '../facts'
import { opening } from '../geometry'
import type { Box, Ctx, Scene, Words } from '../types'
import { wrap } from './c-kit'
import './c.css'

type Read = 1 | 2 | 3
const estimate = (d: Deal) => (d.paid.reference === 'undetermined' || d.base.limit.reference.multiple === null ? null : d.price * d.base.limit.reference.multiple)
const ratio = (d: Deal) => { const e = estimate(d); return e === null ? null : e / d.price }
const about = (v: number) => `about ${money(v, 0)}`

function layout(c: Ctx) {
  const stacked = c.stacked, phone = stacked && c.W <= 600, col = Math.min(430, Math.max(280, (c.W - 2 * c.m) * 0.28))
  const D: Box = stacked ? c.free : { x: c.m + col + 44, y: c.top + 18, w: c.W - 2 * c.m - col - 44, h: c.bottom - c.top - 38 }
  const head = stacked ? 48 : 56, y0 = D.y + head, rh = (D.h - head) / c.study.deals.length
  const ns = stacked ? (phone ? 13 : 17) : Math.max(15, Math.min(20, rh * 0.25))
  const sig = stacked ? 20 : 60, nameX = D.x + sig + (stacked ? 6 : 14)
  /* phones: a long name takes two lines, so that the four tests keep a column each */
  const nameW = phone ? 104 : Math.max(...c.study.deals.map((d) => Math.max(tw(d.target, ns, { wt: 700 }), tw(d.acquirer, ns - 3)))) + 4
  const plotL = nameX + nameW + (stacked ? 6 : 20), plotR = D.x + D.w
  return { D, y0, rh, ns, sig, nameX, nameW, plotL, plotR, col, stacked }
}
type L = ReturnType<typeof layout>

/** the split-strip signature, or the full strip, of one deal: kept length, and what is cut or added */
function strip(out: Frame, d: Deal, featured: boolean, x: number, y: number, len: number, h: number, mode: 'sign' | 'full', win: [number, number], whole?: Record<string, number>) {
  const r = ratio(d), kept = featured ? 'purchase' : `s-${d.id}`, tip = featured ? (r !== null && r >= 1 ? 'extension' : 'tip') : `x-${d.id}`
  const body = mode === 'sign' && !featured ? 'rest' : 'white'
  const drop = mode === 'sign' ? 3 : Math.min(5, h * 0.25), gap = mode === 'sign' ? 2 : 4
  /* the featured strip comes out of the whole price strip it was, wherever the scene before left it */
  const from = featured ? undefined : { w: 0 }
  /* the nine prices close towards their names, the featured one last, while the next scene sets its scale */
  const leave = mode === 'full' ? { to: { w: 0 }, out: (featured ? [0.14, 0.5] : [0.02, 0.36]) as [number, number] } : {}
  if (r === null) {
    out.set(kept, { k: 'rect', x, y, w: len, h, fill: mode === 'sign' ? body : 'unsure', win, from: featured ? whole : from, ...leave })
    return
  }
  out.set(kept, { k: 'rect', x, y, w: len * Math.min(1, r), h, fill: body, win, from: featured ? whole : from, ...leave })
  if (r < 1) out.set(tip, { k: 'rect', x: x + len * r + gap, y: y + drop, w: len * (1 - r), h, fill: 'loss', win, from: featured ? undefined : { x: x + len * r, y }, ...(mode === 'full' ? { out: [0, 0.2] as [number, number] } : {}) })
  else out.set(tip, { k: 'rect', x: x + len, y, w: len * (r - 1), h, fill: 'none', stroke: 'ice', sw: 2, win, from: featured ? undefined : { w: 0 } })
}

function names(out: Frame, c: Ctx, g: L, d: Deal, x: number, y: number, two: boolean, win: [number, number]) {
  const me = d.id === c.f.d.id
  const lines = g.stacked ? wrap(d.target, g.ns, g.nameW, { wt: me ? 750 : 600 }) : [d.target]
  lines.forEach((t, j) => out.set(j ? `name${j}-${d.id}` : `name-${d.id}`, { k: 'text', x, y: y + (j - (lines.length - 1) / 2) * g.ns * 1.02, s: g.ns, t, wt: me ? 750 : 600, fill: me ? 'white' : 'pale', win, out: [0, 0.25] }))
  if (two) out.set(`by-${d.id}`, { k: 'text', x, y: y + g.ns, s: g.ns - 3, t: d.acquirer, fill: me ? 'white' : 'pale', win, out: [0, 0.25] })
}

/* the other eight join one after another, once the featured strip has landed */
const join = (i: number, me: boolean): [number, number] => (me ? [0.46, 0.7] : [0.56 + i * 0.025, 0.76 + i * 0.025])

function frame(c: Ctx, read: Read): Frame {
  const out: Frame = new Map(), g = layout(c), { study, f } = c, { D, y0, rh, ns, stacked } = g
  const order = study.deals.toSorted((a, b) => b.base.planned - a.base.planned)
  const tests = TESTS.filter((t) => study.deals.some((d) => d.base.broken.reference.includes(t)))
  const highlight = (y: number, h: number) => out.set('field', { k: 'rect', x: stacked ? 0 : D.x - 12, y, w: stacked ? c.W : c.W - D.x + 12, h, fill: 'deep', z: 0, win: [0.05, 0.5] })
  const twoLines = !stacked && rh >= 40
  const sigH = stacked ? 9 : 13
  const sign = (d: Deal, top: number, i: number) => { const me = d.id === f.d.id; strip(out, d, me, D.x, stacked ? top + rh / 2 - sigH / 2 : nameBase(top) - ns * 0.8, g.sig, sigH, 'sign', me ? [0.05, 0.55] : join(i, false), me ? { ...opening(c).strip } : undefined) }
  const nameBase = (top: number) => (stacked ? top + rh / 2 + ns * 0.35 : twoLines ? top + rh / 2 - 2 : top + rh / 2 + ns * 0.35)
  const barTop = (top: number, h: number) => top + (rh - h) / 2
  const barH = stacked ? Math.max(9, Math.min(c.W > 600 ? 34 : 20, rh * 0.55)) : Math.max(12, Math.min(34, rh * 0.46))

  if (read === 1) {
    const vs = stacked ? 13 : 18, lw = tw(signed(-Math.max(...order.map((d) => Math.abs(d.base.planned)))), vs, { wt: 700 }) + 10
    const lo = Math.min(0, ...order.map((d) => d.base.planned)), hi = Math.max(0, ...order.map((d) => d.base.planned))
    const L = g.plotL + (lo < 0 ? lw : 2), R = g.plotR - lw, X = (v: number) => L + ((v - lo) / (hi - lo)) * (R - L), zero = X(0)
    out.set('zeroName', { k: 'text', x: zero, y: y0 - (stacked ? 10 : 16), s: stacked ? 12 : 15, t: 'Without the deal', a: 'middle', fill: 'pale', wt: 600, win: [0.7, 0.95], out: [0, 0.2] })
    order.forEach((d, i) => {
      const top = y0 + i * rh, me = d.id === f.d.id, v = d.base.planned, h = barH, y = barTop(top, h), w = Math.abs(X(v) - zero)
      if (me) highlight(top + 1, rh - 2)
      names(out, c, g, d, g.nameX, nameBase(top), twoLines, join(i, me))
      out.set(`bar-${d.id}`, { k: 'rect', x: v < 0 ? X(v) : zero, y, w: Math.max(2, w), h, fill: v < 0 ? 'loss' : me ? 'white' : 'rest', from: { x: zero, w: 0 }, win: [0.72 + i * 0.015, 0.9 + i * 0.012], out: [0.05, 0.3] })
      out.set(`zero-${i}`, { k: 'line', x1: zero, y1: top, x2: zero, y2: top + rh, stroke: 'white', sw: 2, win: [0.6, 0.75] })
      out.set(`val-${d.id}`, { k: 'text', x: v < 0 ? X(v) - 8 : X(v) + 8, y: y + h / 2 + vs * 0.36, s: vs, t: signed(v), a: v < 0 ? 'end' : 'start', wt: me || v < 0 ? 750 : 600, tab: true, win: [0.86, 1], out: [0, 0.2] })
      sign(d, top, i)
    })
    return out
  }

  if (read === 2) {
    const cw = (g.plotR - g.plotL) / tests.length, s = Math.max(14, Math.min(stacked ? (c.W > 600 ? 34 : 22) : 46, rh * 0.62))
    const hs = Math.max(13, Math.min(18, cw / 7.6))
    tests.forEach((t, j) => {
      const x = g.plotL + cw * j, n = study.deals.filter((d) => d.base.broken.reference.includes(t)).length
      if (stacked) {
        wrap(cap(TEST[t].short), 12, cw - 2, { wt: 700 }).slice(0, 2).forEach((l, k) => out.set(`th-${t}-${k}`, { k: 'text', x, y: D.y + 12 + k * 13, s: 12, t: l, wt: 700, win: [0.72, 0.95], out: [0, 0.2] }))
        out.set(`tn-${t}`, { k: 'text', x, y: D.y + 39, s: 12, t: `${n} of ${study.deals.length}`, fill: 'pale', win: [0.72, 0.95], out: [0, 0.2] })
        return
      }
      out.set(`th-${t}`, { k: 'text', x, y: D.y + 20, s: hs, t: cap(TEST[t].short), wt: 700, win: [0.72, 0.95], out: [0, 0.2] })
      out.set(`tn-${t}`, { k: 'text', x, y: D.y + 22 + hs, s: Math.max(12, hs - 2), t: `${n} of ${study.deals.length} crossed`, fill: 'pale', win: [0.72, 0.95], out: [0, 0.2] })
    })
    order.forEach((d, i) => {
      const top = y0 + i * rh, me = d.id === f.d.id
      if (me) highlight(top + 1, rh - 2)
      names(out, c, g, d, g.nameX, nameBase(top), twoLines, [0.08, 0.6])
      sign(d, top, i)
      tests.forEach((t, j) => {
        const x = g.plotL + cw * j
        if (d.base.broken.reference.includes(t)) out.set(`t-${d.id}-${t}`, { k: 'rect', x, y: top + (rh - s) / 2, w: s, h: s, fill: 'loss', from: { x, y: barTop(top, barH), w: cw * 0.86, h: barH }, win: [0.2 + j * 0.06, 0.62 + j * 0.06], out: [0, 0.3] })
        else out.set(`n-${d.id}-${t}`, { k: 'line', x1: x + s * 0.32, y1: top + rh / 2, x2: x + s * 0.68, y2: top + rh / 2, stroke: 'line', sw: 2, win: [0.72, 0.95] })
      })
    })
    return out
  }

  /* reading 3: the agreed price as each deal's own strip, cut where the estimate falls */
  const sets = [
    { ds: study.above.toSorted((a, b) => ratio(a)! - ratio(b)!), t: `${cap(word(study.above.length))} above the estimated maximum` },
    { ds: study.within, t: `${cap(word(study.within.length))} within` },
    { ds: study.uncertain, t: `${cap(word(study.uncertain.length))} uncertain` },
  ].filter((x) => x.ds.length)
  const headK = 0.72, lane = stacked ? 0 : 20, unit = (D.h - lane) / (study.deals.length + sets.length * headK)
  const ext = Math.max(1, ...study.deals.map((d) => ratio(d) ?? 1))
  const vs = stacked ? 12 : Math.max(14, Math.min(17, unit * 0.3))
  const paidW = tw('$4,517.8m', vs, { wt: 700 }) + 18, estW = Math.max(tw('about $8,888m', vs, { wt: 700 }), tw('Estimated maximum', 13)) + 18
  const L = (stacked ? D.w - 4 : g.plotR - g.plotL - paidW - estW - 16) / ext
  const ns3 = stacked ? Math.max(13, Math.min(c.W > 600 ? 17 : 15, unit * 0.3)) : Math.min(ns, unit * 0.34)
  if (!stacked) {
    out.set('h-paid', { k: 'text', x: g.plotR - estW, y: D.y + 12, s: 13, t: 'Agreed price', a: 'end', fill: 'pale', wt: 600, win: [0.7, 0.95] })
    out.set('h-est', { k: 'text', x: g.plotR, y: D.y + 12, s: 13, t: 'Estimated maximum', a: 'end', fill: 'pale', wt: 600, win: [0.7, 0.95] })
    if (tw('Each agreed price, drawn to one length', 13, { wt: 600 }) < g.plotR - estW - paidW - g.plotL) out.set('h-strip', { k: 'text', x: g.plotL, y: D.y + 12, s: 13, t: 'Each agreed price, drawn to one length', fill: 'pale', wt: 600, win: [0.7, 0.95] })
  }
  let y = D.y + lane, n = 0
  sets.forEach((set, k) => {
    out.set(`set-${k}`, { k: 'text', x: D.x, y: y + unit * headK - (stacked ? 4 : 8), s: stacked ? Math.min(15, ns3 + 1) : Math.max(16, ns3 + 2), t: set.t, wt: 750, win: [0.66, 0.9] })
    out.set(`rule-${k}`, { k: 'line', x1: D.x, y1: y + unit * headK, x2: D.x + D.w, y2: y + unit * headK, stroke: 'grid', sw: 1, win: [0.6, 0.85] })
    y += unit * headK
    for (const d of set.ds) {
      const me = d.id === f.d.id, e = estimate(d), two = !stacked && unit >= 40
      if (me) highlight(y + 1, unit - 2)
      const h = stacked ? Math.max(7, Math.min(c.W > 600 ? 30 : 18, unit - ns3 - 11)) : Math.max(10, Math.min(30, unit * 0.44))
      const base = stacked ? y + ns3 + 1 : two ? y + unit / 2 - 2 : y + unit / 2 + ns3 * 0.35
      const sx = stacked ? D.x : g.plotL, sy = stacked ? y + ns3 + 6 : y + (unit - h) / 2
      out.set(me ? `name-${d.id}` : `sorted-${d.id}`, { k: 'text', x: stacked ? D.x : g.nameX - g.sig - 14, y: base, s: ns3, t: d.target, wt: me ? 750 : 600, fill: me ? 'white' : 'pale', win: me ? [0.3, 0.68] : [0.66, 0.9], out: [0, 0.25] })
      if (two) out.set(me ? `by-${d.id}` : `sortedBy-${d.id}`, { k: 'text', x: D.x, y: base + ns3, s: Math.max(12, ns3 - 3), t: d.acquirer, fill: me ? 'white' : 'pale', win: me ? [0.3, 0.68] : [0.66, 0.9], out: [0, 0.25] })
      strip(out, d, me, sx, sy, L, h, 'full', me ? [0.3, 0.68] : [0.15 + n * 0.02, 0.72 + n * 0.02])
      const est = e === null ? 'Uncertain' : about(e)
      if (stacked) out.set(`est-${d.id}`, { k: 'text', x: D.x + D.w, y: base, s: ns3, t: e === null ? 'Uncertain' : `Agreed ${money(d.price, 0)}, about ${money(e, 0)}`, a: 'end', fill: me ? 'white' : 'pale', wt: me ? 700 : 500, tab: true, win: [0.8, 1] })
      else {
        out.set(`paid-${d.id}`, { k: 'text', x: g.plotR - estW, y: y + unit / 2 + vs * 0.36, s: vs, t: money(d.price), a: 'end', fill: me ? 'white' : 'pale', wt: me ? 750 : 500, tab: true, win: [0.78, 1] })
        out.set(`est-${d.id}`, { k: 'text', x: g.plotR, y: y + unit / 2 + vs * 0.36, s: vs, t: est, a: 'end', fill: 'white', wt: me ? 750 : 600, tab: true, win: [0.78, 1] })
      }
      y += unit; n++
    }
  })
  return out
}

const READINGS = ['How the plans looked', 'How the financing fared', 'Could a different mix help?']
function nav({ go, open }: Words, at: number) {
  return (
    <div className="c-readings">
      <div role="group" aria-label="Three comparisons of the nine deals">
        {READINGS.map((t, i) => <button key={t} type="button" aria-pressed={i === at} onClick={() => go(`comparison-${i + 1}`)}>{t}</button>)}
      </div>
      <button type="button" className="more" onClick={() => open('compare')}>Compare deals</button>
    </div>
  )
}
function lines({ f, study }: Words) {
  const n = study.deals.length, every = study.crossed === n
  const lenient = study.lenient.map((d) => d.target)
  const mine = study.deals.find((d) => d.id === f.d.id)!
  return [
    `${cap(word(study.gains))} plans suggested gains. With the planned financing, ${every ? 'no deal met all the risk limits' : `${word(n - study.crossed)} met all the risk limits`}.`,
    `${every ? `All ${word(n)}` : cap(word(study.crossed))} deals crossed at least one Reference limit. ${lenient.length ? `Under the Lenient limits, only ${list(lenient)} met every limit.` : 'No deal met every limit, even under the Lenient set.'}`,
    `Even with a different financing mix, ${word(study.above.length)} prices stood above the estimated maximum. ${mine.paid.reference === 'above' ? `The price for ${f.d.target} was above the estimate.` : mine.paid.reference === 'within' ? `The price for ${f.d.target} was within the estimate.` : `For ${f.d.target} the answer is uncertain.`}`,
  ]
}

export const scene: Scene = {
  id: 'comparison', chapter: 'Results', small: true,
  beats: () => ([1, 2, 3] as Read[]).map((r) => ({ id: `comparison-${r}`, travel: r === 1 ? 1.2 : 1, hold: 0.55, frame: (c: Ctx) => frame(c, r), ratio: 1.5 })),
  question: ({ f }) => `Was ${f.d.target.replace('-', '-\u2060')} unusual?`,
  place: (v) => ({ head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: Math.min(430, Math.max(280, (v.W - 2 * v.m) * 0.28)) } }),
  pieces: (w) => lines(w).flatMap((t, i) => [
    { slot: 'head', group: 'say', beats: [`comparison-${i + 1}`], node: <p className="c-say">{t}</p> },
    { slot: 'head', group: 'nav', beats: [`comparison-${i + 1}`], controls: true, node: nav(w, i) },
  ]),
  describe: ({ f, study }) => {
    const by = study.deals.toSorted((a, b) => b.base.planned - a.base.planned)
    return `Nine deals. Change for the buyer\u2019s shareholders on plan: ${by.map((d) => `${d.target} ${signed(d.base.planned)}`).join(', ')}. Limits crossed with planned financing: ${by.map((d) => `${d.target}, ${list(d.base.broken.reference.map((t) => TEST[t].short))}`).join('; ')}. Agreed price beside the estimated maximum: ${by.map((d) => { const e = estimate(d); return `${d.target}, ${moneyLong(d.price)}, ${e === null ? 'uncertain' : `estimate ${about(e)}`}` }).join('; ')}. The featured deal is ${f.d.target}.`
  },
}
