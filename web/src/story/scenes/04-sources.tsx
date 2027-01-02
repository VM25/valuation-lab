import { type Frame, fit, inkOf, tw } from '../engine'
import { type Facts, SOURCES, SOURCE_NAME, type Source, list, money, moneyLong, pct, poss } from '../facts'
import { store } from '../store'
import { SYMBOL_NAME, symbol } from '../symbols'
import type { Ctx, Scene } from '../types'
import { REPORTED } from '../../words'
import { field, inside, label, room, said, words } from './a-lib'
import './a.css'

/* Two strips with the same two edges: what closing required, and where it came from.
   Full width is always the full closing cost, so the purchase alone is visibly shorter. */
const RECT: Record<Source, string> = { cash: 'srcCash', debt: 'srcDebt', stock: 'srcStock' }
const FILL = { cash: 'pale', debt: 'ice', stock: 'ground' } as const

function amounts(f: Facts, basis: 'full' | 'purchase') {
  const full = basis === 'full', value = full ? f.sources : f.purchase
  const sum = SOURCES.reduce((a, k) => a + value[k], 0)
  const total = full ? f.closing : f.price
  /* widths use the measured sum, so rounded shares that add past 100% still meet the edge */
  return {
    full, value, sum, total,
    part: (k: Source) => value[k] / sum,
    largest: SOURCES.toSorted((a, b) => value[b] - value[a])[0]!,
    text: (k: Source) => money(value[k]),
  }
}

function frame(c: Ctx): Frame {
  const out: Frame = new Map(), { f, m } = c, b = room(c, ['head', 'aside']), lab = label(c), a = amounts(f, c.s.basis)
  const scale = b.w / f.closing, wide = a.total * scale
  let h = c.stacked ? Math.max(24, Math.min(68, b.h * 0.11)) : Math.max(36, Math.min(66, c.H * 0.065))
  const ts = c.stacked ? Math.max(24, Math.min(34, b.w * 0.075)) : Math.max(34, Math.min(54, c.H * 0.05))
  const yP = b.y + ts * 0.8 + 12
  let yF = yP + h + Math.max(6, h * 0.16)

  /* the largest source hangs from the left edge of its own segment; the others stand beside or below */
  /* where each segment begins along the funding strip */
  const start = Object.fromEntries(SOURCES.map((k, i) => [k, m + SOURCES.slice(0, i).reduce((sum, j) => sum + a.part(j) * wide, 0)])) as Record<Source, number>
  const big = a.largest, others = SOURCES.filter((k) => k !== big), figure = a.text(big)
  let top = yF + h
  const bottom = b.y + b.h, sym = lab * 1.25
  const nameAt = (k: Source, left: number, base: number, size: number) => {
    out.set(SYMBOL_NAME[k], { ...symbol(k, left, base - size * 0.8, sym), win: [0.72, 0.94], out: [0, 0.1] })
    out.set(`srcName-${k}`, words(left + sym + 9, base, size, `${SOURCE_NAME[k]}, ${pct((a.value[k] / a.sum) * 100)}`, { wt: 650, win: [0.72, 0.94], out: [0, 0.1] }))
  }
  const nameW = (k: Source, size: number) => sym + 9 + tw(`${SOURCE_NAME[k]}, ${pct((a.value[k] / a.sum) * 100)}`, size, { wt: 650 })
  const s2 = c.stacked ? Math.max(24, Math.min(34, b.w * 0.078)) : Math.max(30, Math.min(62, c.H * 0.06, b.w * 0.045))
  const pairH = lab + 10 + s2 * 0.75
  const colW = Math.max(...others.map((k) => Math.max(nameW(k, lab), tw(a.text(k), s2, { f: 'd', wt: 760 }))))
  let nameBase = top + lab * 1.25 + (c.stacked ? 12 : 22)
  const unit = inkOf(figure, 1, { f: 'd' }).up
  const most = c.stacked ? 150 : 340, least = c.stacked ? 68 : 130
  const pad = c.stacked ? 10 : 18
  /* first try with the others in a column to the left, which needs the figure to hang far enough right */
  const sized = (beside: boolean) => {
    const below = beside ? 0 : pairH + (c.stacked ? 22 : 36)
    const tall = (bottom - nameBase - 16 - below) / unit
    let size = Math.max(40, Math.min(most, tall, fit(figure, m + b.w - start[big] - pad, 400, { f: 'd', wt: 760 })))
    let hung = true
    if (size < Math.min(least, tall)) { size = Math.min(most, tall, fit(figure, b.w * (c.stacked ? 1 : 0.6), 400, { f: 'd', wt: 760 })); hung = false }
    return { size, hung }
  }
  const roomy = start[big] - m >= colW + (c.stacked ? 14 : 44)
  const beside = roomy && sized(true).hung
  const { size, hung } = sized(beside)
  /* a narrow screen often has height to spare: it goes into the two strips */
  if (c.stacked) {
    const figureBase = nameBase + 16 + unit * size
    const low = (beside ? Math.max(figureBase, nameBase + others.length * (pairH + 12)) : figureBase + 22 + pairH + lab * 0.6) + 18
    const more = Math.max(0, Math.min((bottom - low) / 2, 124 - h))
    h += more
    yF = yP + h + Math.max(6, h * 0.16)
    top = yF + h
    nameBase = top + lab * 1.25 + 12
  }
  out.set('field', { ...field(c, yP + h + (yF - yP - h) / 2), win: [0.1, 0.52] })
  /* the strip and its words travel together, and are at rest before the new words arrive */
  const move = { win: [0.1, 0.52] as [number, number] }
  out.set('totalName2', words(m, yP - 12, lab, a.full ? 'Planned closing cost' : 'Purchase only', { wt: 650, out: [0, 0.08], ...move }))
  out.set('total', words(m + wide, yP - 12, ts, money(a.total), { f: 'd', wt: 760, a: 'end', ...move }))
  const pw = f.uses.price * scale, rw = a.full ? f.uses.redemption * scale : 0, fw = a.full ? f.uses.fees * scale : 0
  out.set('purchase', { k: 'rect', x: m, y: yP, w: pw, h, fill: 'white', ...move })
  if (f.uses.redemption > 0) out.set('repaid', { k: 'rect', x: m + pw, y: yP, w: rw, h, fill: 'rest', stroke: rw ? 'deep' : 'none', sw: 1, ...move })
  out.set('fees', { k: 'rect', x: m + pw + rw, y: yP, w: fw, h, fill: 'fees', ...move })
  inside(c, out, yP, h, pw, c.stacked ? 20 : 30, move.win, move.win)
  if (!a.full) out.set('ghost', { k: 'rect', x: m + pw, y: yP + 0.75, w: b.w - pw - 0.75, h: yF + h - yP - 1.5, fill: 'none', stroke: 'line', sw: 1.5, dash: '4 4' })

  /* the funding strip, uncovered downwards from the payment strip */
  let x = m
  for (const k of SOURCES) {
    const w = a.part(k) * wide
    out.set(RECT[k], { k: 'rect', x, y: yF, w, h, fill: FILL[k], stroke: w > 0 ? (k === 'stock' ? 'ice' : 'deep') : 'none', sw: k === 'stock' ? 3 : 1, from: { y: yP, h: 0 }, win: [0.56, 0.82] })
    x += w
  }

  const base = nameBase + 16 + unit * size
  const fx = hung ? start[big] + pad : m + b.w - tw(figure, size, { f: 'd', wt: 760 })
  /* the name sits on the figure's edge, pulled in when the segment is near the right */
  const nx = Math.min(fx, m + b.w - nameW(big, lab * 1.15))
  nameAt(big, nx, nameBase, lab * 1.15)
  out.set(`srcFig-${big}`, words(fx, base, size, figure, { f: 'd', wt: 760, win: [0.74, 0.97], out: [0, 0.1] }))
  if (hung) out.set('hang', { k: 'line', x1: start[big] + 1, y1: top, x2: start[big] + 1, y2: base, stroke: 'white', sw: 2, from: { y2: top }, win: [0.72, 0.94] })

  others.forEach((k, i) => {
    const left = beside ? m : m + (i * b.w) / 2
    const row = beside ? nameBase + i * (pairH + (c.stacked ? 12 : 26)) : base + (c.stacked ? 22 : 36) + lab * 0.6
    nameAt(k, left, row, lab)
    out.set(`srcFig-${k}`, words(left, row + 10 + s2 * 0.74, s2, a.text(k), { f: 'd', wt: 760, win: [0.76, 0.98], out: [0, 0.1] }))
  })
  return out
}

const NOUN: Record<Source, (v: string) => string> = { cash: (v) => `${v} in cash`, debt: (v) => `${v} of borrowing`, stock: (v) => `${v} in new shares` }
function answer(f: Facts, basis: 'full' | 'purchase') {
  const a = amounts(f, basis), { value } = a
  const used = SOURCES.filter((k) => value[k] > 0.05).toSorted((x, y) => value[y] - value[x])
  if (!a.full) {
    const how = used.map((k) => `about ${said(Number(value[k].toFixed(1)))} ${k === 'debt' ? 'of borrowing' : k === 'stock' ? 'in new shares' : 'in cash'} (${pct(f.d.mix[SOURCES.indexOf(k)]!)})`)
    return used.length === 1 ? `For the price alone, the plan used only ${used[0] === 'stock' ? 'new shares' : used[0] === 'debt' ? 'borrowing' : 'cash'}.` : `For the price alone, the plan used ${list(how)}.`
  }
  if (value.stock >= f.price - 0.05 && value.debt < 0.05)
    return `${f.buyer} planned to pay in new shares worth ${said(value.stock)}, with ${said(value.cash)} in cash for fees.`
  if (value.stock < 0.05 && Math.abs(value.cash - f.uses.fees) < 0.05 && value.debt >= f.price - 0.05)
    return `The split between borrowing and cash was not disclosed. The estimate assumes borrowing of ${said(value.debt)}, the full price, and ${said(value.cash)} in cash for fees.`
  if (used.length === 2 && used[0] === 'debt' && used[1] === 'cash') return `${f.buyer} planned to borrow up to ${said(value.debt)} and to pay the remaining ${said(value.cash)} in cash.`
  return `${f.buyer} planned to use ${NOUN[used[0]!](said(value[used[0]!]))}, ${NOUN[used[1]!](said(value[used[1]!]))} and ${NOUN[used[2]!](said(value[used[2]!]))}.`
}
const rounding = (f: Facts) => {
  const sum = f.d.mix.reduce((a, v) => a + v, 0)
  return Math.abs(sum - 100) > 0.05 ? ` The rounded proportions add to ${pct(sum)}.` : ''
}

export const scene: Scene = {
  id: 'sources', chapter: 'Financing',
  beats: () => [{ id: 'sources', travel: 1, hold: 0.55, frame, ratio: 1 }],
  question: () => 'Where would the money come from?',
  place: (v) => {
    const y = v.top + Math.max(16, v.H * 0.026)
    return { head: { x: v.m, y, w: v.W * 0.6 }, aside: { x: v.W - v.m - v.W * 0.31, y: y + 62, w: v.W * 0.31, right: true }, foot: { x: v.W - v.m - v.W * 0.3, y: y + 6, w: v.W * 0.3, right: true } }
  },
  pieces: ({ f, s }) => [
    { slot: 'head', node: <p aria-live="polite">{answer(f, s.basis)}</p> },
    ...(f.sources.stock > 0.05 ? [{ slot: 'aside', node: <p className="a-note">New shares give the sellers part ownership. As planned, {poss(f.buyer)} original shareholders would keep {pct(f.det.ownership)}.</p> }] : []),
    ...(s.basis === 'full' ? [{ slot: 'aside', node: <p className="a-note">{REPORTED[f.d.id]?.short}</p> }] : []),
    {
      slot: 'foot', controls: true,
      node: (
        <>
          <span className="pair" role="group" aria-label="Costs to include">
            {(['full', 'purchase'] as const).map((b) => <button key={b} type="button" className="act" aria-pressed={s.basis === b} onClick={() => store.set({ basis: b })}>{b === 'full' ? 'Planned closing cost' : 'Purchase only'}</button>)}
          </span>
        </>
      ),
    },
    ...(s.basis === 'purchase' ? [{ slot: 'aside', node: <p className="a-note">Calculated from published, rounded proportions.{rounding(f)}</p> }] : []),
  ],
  describe: ({ f, s }) => {
    const a = amounts(f, s.basis)
    return `Two strips of equal scale. ${a.full ? 'Planned closing cost' : 'Purchase only'}, ${moneyLong(a.total)}. ${SOURCES.map((k) => `${SOURCE_NAME[k]} ${a.text(k)}`).join(', ')}.`
  },
}
