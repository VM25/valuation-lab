import type { Mix } from '../../types'
import { type Rect, type Frame, fit, inkOf, tw } from '../engine'
import { CELLS, type Facts, type Outcome, PAID, type Row, SOURCES, SOURCE_NAME, type Source, mixKey, money, pct, poss, word, cap } from '../facts'
import { type Tri, triangle, triangleBox } from '../geometry'
import { symbol, SYMBOL_NAME, SYMBOL_RISE } from '../symbols'
import type { Beat, Box, Ctx, Scene } from '../types'

/* ---------- the triangle, shared with the price test ---------- */
/** On narrow screens the box comes from the window alone, so the cells sit on the same pixels in both scenes. */
export function tbox(c: Ctx): Box {
  if (c.still) return { x: c.free.x + 8, y: c.free.y + 30, w: c.free.w - 16, h: c.free.h - 180 }
  if (!c.stacked) return triangleBox(c)
  const span = c.bottom - c.top, y = c.top + span * 0.3, end = c.bottom - span * 0.32
  return { x: c.m + 8, y, w: c.W - 2 * c.m - 16, h: Math.max(80, end - y) }
}
export const tri = (c: Ctx): Tri => triangle(tbox(c))

const FILL: Record<Outcome, { fill: 'pale' | 'loss' | 'ice' | 'none'; stroke?: 'line'; dash?: string; sw?: number }> = {
  met: { fill: 'pale' }, crossed: { fill: 'loss' }, close: { fill: 'ice' }, unfunded: { fill: 'none', stroke: 'line', dash: '4 3', sw: 1.5 },
}
/** one cell and the mark inside it: a dot for met, a dash for too close to call, a broken hollow outline for unfunded */
export function cellMark(out: Frame, name: string, x: number, y: number, r: number, o: Outcome | null, extra: Partial<{ win: [number, number]; from: Record<string, number> }> = {}) {
  const look = o ? FILL[o] : { fill: 'grid' as const }
  out.set(`cell-${name}`, { k: 'hex', cx: x, cy: y, r, ...look, ...extra })
}
export function tagMark(out: Frame, name: string, x: number, y: number, r: number, o: Outcome, win?: [number, number]) {
  if (o === 'met') out.set(`tag-${name}`, { k: 'hex', cx: x, cy: y, r: r * 0.24, fill: 'on', z: 4, win })
  if (o === 'close') out.set(`tag-${name}`, { k: 'line', x1: x - r * 0.42, y1: y, x2: x + r * 0.42, y2: y, stroke: 'on', sw: Math.max(2.5, r * 0.16), z: 5, win })
}

export const cornerNames: Record<Source, string> = { cash: 'All cash', debt: 'All borrowing', stock: 'All new shares' }
/** the three corners, each named and signed with its open angle */
export function corners(c: Ctx, out: Frame, t: Tri, win?: [number, number]) {
  const s = c.stacked ? 13 : 18, sym = c.stacked ? 13 : 20, R = t.r / 0.93, h = sym * SYMBOL_RISE
  const put = (src: Source, x: number, y: number, anchor: 'start' | 'end') => {
    const w = tw(cornerNames[src], s, { wt: 700 })
    const left = anchor === 'start' ? x : x - w - sym - 8
    out.set(SYMBOL_NAME[src], { ...symbol(src, left, y - h + 1, sym), win })
    out.set(`corner-${src}`, { k: 'text', x: left + sym + 8, y, t: cornerNames[src], s, wt: 700, win })
  }
  const low = t.corners.cash[1] + R + s + 4
  put('cash', Math.max(c.m, t.corners.cash[0] - R), low, 'start')
  put('debt', Math.min(c.W - c.m, t.corners.debt[0] + R), low, 'end')
  const w = tw(cornerNames.stock, s, { wt: 700 }) + sym + 8
  put('stock', t.corners.stock[0] - w / 2, t.corners.stock[1] - R - 8, 'start')
}

export const KEY_NAME: Record<Outcome, string> = { met: 'Met every limit', crossed: 'Crossed a limit', close: 'Too close to call', unfunded: 'Could not be funded' }
/** key with counts, each entry drawn exactly as its cells are */
export function keyMarks(c: Ctx, out: Frame, t: Tri, row: Row, win?: [number, number]) {
  const order: Outcome[] = ['met', 'crossed', 'close', 'unfunded']
  /* short windows keep the line under the triangle clear: the key goes where phones have it */
  const wedge = c.stacked || c.H < 820, s = c.stacked ? 12.5 : wedge ? 15 : 17, r = c.stacked ? 8 : wedge ? 10 : 11
  const mark = (o: Outcome, cx: number, cy: number) => {
    out.set(`key-${o}`, { k: 'hex', cx, cy, r, ...FILL[o], win })
    if (o === 'met') out.set('keyDot', { k: 'hex', cx, cy, r: r * 0.26, fill: 'on', z: 4, win })
    if (o === 'close') out.set('keyDash', { k: 'line', x1: cx - r * 0.45, y1: cy, x2: cx + r * 0.45, y2: cy, stroke: 'on', sw: 2.5, win })
  }
  if (wedge) {
    /* two entries stand in each empty wedge beside the top of the triangle, each count over its name */
    const names: Record<Outcome, string> = { met: 'Met every limit', crossed: 'Crossed a limit', close: 'Too close to call', unfunded: 'Not fundable' }
    const R = t.r / 0.93, top = t.corners.stock[1] - R
    order.forEach((o, i) => {
      const right = i > 1, x = right ? c.W - c.m : c.stacked ? c.m : t.box.x, y = top + (i % 2) * Math.max(44, R * 3.1) + 14, cx = right ? x - r : x + r
      mark(o, cx, y - 7)
      out.set(`keyCount-${o}`, { k: 'text', x: right ? x - r * 2 - 6 : x + r * 2 + 6, y, t: String(row.counts[o]), s: c.stacked ? 19 : 24, wt: 780, f: 'd', a: right ? 'end' : 'start', tab: true, win })
      out.set(`keyName-${o}`, { k: 'text', x, y: y + s * 1.36, t: names[o], s, wt: 600, a: right ? 'end' : 'start', win })
    })
    return
  }
  const text = (o: Outcome) => `${KEY_NAME[o]} ${row.counts[o]}`
  const widths = order.map((o) => r * 2 + 8 + tw(text(o), s, { wt: 650 }))
  const low = t.corners.cash[1] + t.r / 0.93 + 22
  const gap = 30, total = widths.reduce((a, b) => a + b, 0) + gap * 3, mid = t.box.x + t.box.w / 2
  order.forEach((o, i) => {
    const x = Math.max(c.m, Math.min(c.W - c.m - total, mid - total / 2)) + widths.slice(0, i).reduce((a, b) => a + b, 0) + gap * i
    const y = Math.min(c.bottom - 10, low + 36)
    mark(o, x + r, y - s * 0.34)
    out.set(`keyName-${o}`, { k: 'text', x: x + r * 2 + 8, y, t: text(o), s, wt: 650, tab: true, win })
  })
}
export const ringMark = (out: Frame, t: Tri, mix: Mix, win?: [number, number]) => {
  const p = t.at(mix)
  out.set('ring', { k: 'hex', cx: p.x, cy: p.y, r: t.r * 1.14, fill: 'none', stroke: 'white', sw: 4, z: 6, win })
}
export const exampleOf = (f: Facts): Mix => f.example?.mix ?? [30, 30, 40]

/* ---------- a hexagon cut into the three sources, by area, left to right as on the strip ---------- */
const halfAt = (x: number) => 1 - Math.abs(x) / Math.sqrt(3) /* half height of a unit pointed hexagon */
const HW = Math.sqrt(3) / 2
function areaTo(x: number) {
  const part = (a: number, b: number) => ((halfAt(a) + halfAt(b)) * (b - a)) * 1
  return x <= 0 ? part(-HW, x) : part(-HW, 0) + part(0, x)
}
function xAt(share: number) {
  const want = share * areaTo(HW)
  let lo = -HW, hi = HW
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (areaTo(mid) < want) lo = mid; else hi = mid }
  return (lo + hi) / 2
}
export function slices(cx: number, cy: number, r: number, mix: Mix) {
  const total = mix[0] + mix[1] + mix[2]
  let from = 0
  return mix.map((share) => {
    const a = from <= 0 ? -HW : xAt(from), b = from + share / total >= 0.9999 ? HW : xAt(from + share / total)
    from += share / total
    const m = Math.max(a, Math.min(b, 0))
    const pts = [a, -halfAt(a), m, -halfAt(m), b, -halfAt(b), b, halfAt(b), m, halfAt(m), a, halfAt(a)]
    return { pts: pts.map((v, i) => (i % 2 ? cy + v * r : cx + v * r)), mid: cx + ((a + b) / 2) * r, width: (b - a) * r }
  })
}

const LOOK: Record<Source, { fill: 'pale' | 'ice' | 'ground'; stroke?: 'ice'; ink: 'deep' | 'white' }> = {
  cash: { fill: 'pale', ink: 'deep' }, debt: { fill: 'ice', ink: 'deep' }, stock: { fill: 'ground', stroke: 'ice', ink: 'white' },
}
const STRIP: Record<Source, string> = { cash: 'mixCash', debt: 'mixDebt', stock: 'mixStock' }

/** the purchase-only strip with its three parts, true to each other */
function strip(_c: Ctx, out: Frame, b: Box, mix: Mix, win: [number, number] = [0.05, 0.45]) {
  const total = mix[0] + mix[1] + mix[2]
  out.set('purchase', { k: 'rect', x: b.x, y: b.y, w: b.w, h: b.h, fill: 'white', z: 2, win })
  let x = b.x + 3
  return SOURCES.map((src, i) => {
    const w = ((b.w - 6) * mix[i]!) / total, look = LOOK[src]
    out.set(STRIP[src], { k: 'rect', x, y: b.y + 3, w, h: b.h - 6, fill: look.fill, stroke: look.stroke && w > 3 ? look.stroke : undefined, sw: look.stroke && w > 3 ? 2 : undefined, win })
    const mid = x + w / 2
    x += w
    return mid
  })
}
/** labels as near their segment as they can stand without touching */
function spread(wants: number[], widths: number[], lo: number, hi: number, gap: number) {
  const x = wants.map((w, i) => Math.min(hi - widths[i]!, Math.max(lo, w - widths[i]! / 2)))
  for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i]!, x[i - 1]! + widths[i - 1]! + gap)
  for (let i = x.length - 1; i >= 0; i--) x[i] = Math.min(x[i]!, i === x.length - 1 ? hi - widths[i]! : x[i + 1]! - widths[i]! - gap)
  return x
}
/** symbol, name and share of the three sources, each kept with its segment */
function sourceLabels(c: Ctx, out: Frame, mids: number[], y: number, lo: number, hi: number, mix: Mix, digits: number, big: number, win: { mark: [number, number]; share: [number, number] } = { mark: [0.05, 0.45], share: [0.32, 0.55] }) {
  const ns = c.stacked ? 14 : 18, sym = c.stacked ? 18 : 28
  const share = mix.map((v) => pct(v, v ? digits : 0))
  const widths = SOURCES.map((s, i) => Math.max(tw(SOURCE_NAME[s], ns, { wt: 650 }), tw(share[i]!, big, { f: 'd' }), sym))
  const x = spread(mids, widths, lo, hi, c.stacked ? 14 : 36)
  SOURCES.forEach((s, i) => {
    out.set(SYMBOL_NAME[s], { ...symbol(s, x[i]!, y, sym), win: win.mark })
    out.set(`name-${s}`, { k: 'text', x: x[i]!, y: y + sym * SYMBOL_RISE + ns + 10, t: SOURCE_NAME[s], s: ns, wt: 650, win: win.mark })
    out.set(`share-${s}`, { k: 'text', x: x[i]!, y: y + sym * SYMBOL_RISE + ns + 14 + big, t: share[i]!, s: big, f: 'd', wt: 760, win: win.share })
  })
}
const whole = (mix: Mix) => mix.every((v) => Math.abs(v - Math.round(v)) < 0.05)

function stripTitle(c: Ctx, out: Frame, x: number, y: number, text: string) {
  out.set('stripTitle', { k: 'text', x, y, t: text, s: c.stacked ? 15 : 20, wt: 700 })
}

/* ---------- beat 1: the original split ---------- */
function recall(c: Ctx): Frame {
  const out: Frame = new Map(), { f, m, W } = c, mix = f.d.mix as Mix, span = c.bottom - c.top, digits = whole(mix) ? 0 : 1
  const b = c.stacked
    ? { x: m, y: c.free.y + 34, w: W - 2 * m, h: Math.min(150, c.free.h * 0.26) }
    : { x: m, y: c.top + span * 0.48, w: W - 2 * m, h: Math.min(150, span * 0.18) }
  const mids = strip(c, out, b, mix, [0.3, 0.75])
  /* the purchase comes back whole, then divides into what paid for it */
  out.set('purchase', { ...(out.get('purchase') as Rect), from: { w: 0 }, win: [0.14, 0.5] })
  SOURCES.forEach((src, i) => out.set(STRIP[src], { ...(out.get(STRIP[src]) as Rect), from: { w: 0 }, win: [0.38 + i * 0.05, 0.66 + i * 0.05] }))
  stripTitle(c, out, b.x, b.y - 16, `Purchase only, ${money(f.price)}`)
  if (!c.stacked) {
    sourceLabels(c, out, mids, b.y + b.h + 30, m, W - m, mix, digits, Math.min(96, span * 0.11), { mark: [0.5, 0.88], share: [0.62, 0.92] })
    return out
  }
  /* narrow: the three sources as three full rows that take the rest of the height */
  const top = b.y + b.h + 14, row = Math.min(110, (c.free.y + c.free.h - top) / 3), big = Math.min(56, row * 0.62, (W - 2 * m) * 0.17)
  SOURCES.forEach((s, i) => {
    const y = top + i * row, mid = y + row / 2
    out.set(`rule-${s}`, { k: 'line', x1: m, y1: y, x2: W - m, y2: y, stroke: 'grid', sw: 1.5, win: [0.5, 0.8] })
    out.set(SYMBOL_NAME[s], { ...symbol(s, m, mid - 11, 26), win: [0.5, 0.88] })
    out.set(`name-${s}`, { k: 'text', x: m + 40, y: mid + 6, t: SOURCE_NAME[s], s: 17, wt: 650, win: [0.5, 0.88] })
    out.set(`share-${s}`, { k: 'text', x: W - m, y: mid + big * 0.35, t: pct(mix[i]!, mix[i] ? digits : 0), s: big, f: 'd', wt: 760, a: 'end', win: [0.62, 0.92] })
  })
  return out
}

/* ---------- beats 2 to 4: one example ---------- */
/** where the strip, its labels and the large hexagon stand while the example is taught */
function lesson(c: Ctx) {
  const { m, W } = c, span = c.bottom - c.top, t = tri(c)
  if (c.stacked) {
    const box = c.free, h = Math.min(58, box.h * 0.11), y = box.y + 26, labels = y + h + 14
    const labelEnd = labels + 16 + 14 + 14 + 34
    const r = Math.max(50, Math.min((box.y + box.h - labelEnd - 8) / 2, (W - 2 * m) * 0.5))
    return { t, strip: { x: m, y, w: W - 2 * m, h }, labels, lo: m, hi: W - m, hex: { x: W / 2, y: labelEnd + r + 4, r }, big: 30 }
  }
  const left = W * 0.38, h = Math.min(90, span * 0.11), y = c.top + span * 0.5
  const r = Math.min(span * 0.43, (W - m - (m + left) - 40) / 1.8)
  return { t, strip: { x: m, y, w: left, h }, labels: y + h + 28, lo: m, hi: m + left, hex: { x: W - m - (W - 2 * m - left) / 2 + 20, y: c.top + span * 0.52, r }, big: Math.min(64, span * 0.075) }
}
function bigHex(_c: Ctx, out: Frame, mix: Mix, at: { x: number; y: number; r: number }, names: boolean, win: [number, number], tag = '') {
  const key = mixKey(mix), parts = slices(at.x, at.y, at.r * 0.9, mix)
  out.set(`cell-${key}`, { k: 'hex', cx: at.x, cy: at.y, r: at.r, fill: 'none', stroke: 'white', sw: Math.max(3, at.r * 0.02), from: { cx: at.x, cy: at.y, r: at.r * 0.92 }, win, z: 5 })
  SOURCES.forEach((src, i) => {
    const p = parts[i]!, look = LOOK[src]
    if (mix[i]! <= 0) return
    out.set(`slice-${src}`, { k: 'poly', pts: p.pts, closed: true, fill: look.fill, stroke: look.stroke, sw: look.stroke ? 2 : undefined, win })
    const share = pct(mix[i]!, 0), ss = Math.min(at.r * 0.17, fit(share, p.width - 10, 80, { f: 'd' }))
    if (ss >= 13) out.set(`sliceShare${tag}-${src}`, { k: 'text', x: p.mid, y: at.y + (names ? 0 : ss * 0.35), t: share, s: ss, f: 'd', a: 'middle', fill: look.ink, wt: 760, win: [0.75, 0.98], out: [0, 0.14] })
    const name = src === 'stock' ? ['New', 'shares'] : [SOURCE_NAME[src]], ns = Math.min(at.r * 0.075, 20)
    if (names && ns >= 13 && tw(SOURCE_NAME[src === 'stock' ? 'cash' : src], ns, { wt: 700 }) < p.width - 8)
      name.forEach((line, n) => out.set(`sliceName${tag}${n}-${src}`, { k: 'text', x: p.mid, y: at.y + ns * 1.7 + n * ns * 1.15, t: line, s: ns, wt: 700, a: 'middle', fill: look.ink, win: [0.75, 0.98], out: [0, 0.14] }))
  })
}
function alternative(c: Ctx): Frame {
  const out: Frame = new Map(), g = lesson(c), mix = exampleOf(c.f)
  const mids = strip(c, out, g.strip, mix)
  stripTitle(c, out, g.strip.x, g.strip.y - 16, `One alternative, ${money(c.f.price)}`)
  sourceLabels(c, out, mids, g.labels, g.lo, g.hi, mix, 0, g.big)
  bigHex(c, out, mix, g.hex, !c.stacked, [0.5, 0.88])
  return out
}

/** the light outline of the triangle, just outside where the cells will sit */
function outline(_c: Ctx, out: Frame, t: Tri, win?: [number, number]) {
  const R = t.r / 0.93, { cash, debt, stock } = t.corners
  out.set('outline', { k: 'poly', pts: [stock[0], stock[1] - R * 1.05, debt[0] + R * 0.95, debt[1] + R * 0.55, cash[0] - R * 0.95, cash[1] + R * 0.55], closed: true, fill: 'none', stroke: 'grid', sw: 2, z: 1, win })
}
const ORDINAL = ['on the base', 'one step above the base', 'two steps above the base', 'three steps above the base', 'four steps above the base', 'five steps above the base', 'six steps above the base', 'seven steps above the base', 'eight steps above the base', 'nine steps above the base', 'at the top']
export function placeWords(mix: Mix) {
  const [cash, debt, stock] = mix, steps = Math.round(stock / 10)
  const row = steps === 10 ? 'All new shares puts this example at the very top.' : steps === 0 ? 'It uses no new shares, so it sits on the base.' : `The ${pct(stock, 0)} new shares row sits ${ORDINAL[steps]}.`
  if (steps === 10) return row
  const where = cash === debt ? 'Equal cash and borrowing put this example in the middle of that row.'
    : cash === 0 ? 'With no cash, it sits at the right end of that row, on the borrowing side.'
    : debt === 0 ? 'With no borrowing, it sits at the left end of that row, on the cash side.'
    : `It is nearer the ${cash > debt ? 'cash' : 'borrowing'} end of that row.`
  return `${row} ${where}`
}
/** temporary lines that find the place: the row of equal new shares, and the ray of equal cash to borrowing */
function guides(c: Ctx, out: Frame, mix: Mix) {
  const t = tri(c), p = t.at(mix), R = t.r / 0.93, [cash, debt, stock] = mix, s = c.stacked ? 12.5 : 16
  if (stock < 100) {
    const half = ((10 - stock / 10) / 2) * t.pitch + t.pitch * 0.5
    out.set('guideRow', { k: 'line', x1: t.cx - half, y1: p.y, x2: t.cx + half, y2: p.y, stroke: 'pale', sw: 2, dash: '2 5', win: [0.55, 0.85], out: [0, 0.3], z: 4 })
    const text = `${pct(stock, 0)} new shares`, w = tw(text, s, { wt: 700 }), right = t.cx + half + 8
    const inside = right + w > c.W - c.m, short = `${pct(stock, 0)} new`
    /* phones: two short lines at the end of the row, so no word crosses the side of the triangle */
    if (inside && right + Math.max(tw(short, s, { wt: 700 }), tw('shares', s, { wt: 700 })) <= c.W - c.m) [short, 'shares'].forEach((line, i) => out.set(i ? 'guideRowName2' : 'guideRowName', { k: 'text', x: right, y: p.y - s * 0.25 + i * s * 1.2, t: line, s, wt: 700, fill: 'pale', win: [0.7, 0.95], out: [0, 0.14] }))
    else out.set('guideRowName', { k: 'text', x: inside ? c.W - c.m : right, y: inside ? p.y - 10 : p.y + s * 0.35, t: text, s, wt: 700, a: inside ? 'end' : 'start', fill: 'pale', win: [0.7, 0.95], out: [0, 0.14] })
    const foot = t.at([(cash / (cash + debt)) * 100, (debt / (cash + debt)) * 100, 0])
    out.set('guideRay', { k: 'line', x1: t.corners.stock[0], y1: t.corners.stock[1], x2: foot.x, y2: foot.y + R * 0.6, stroke: 'pale', sw: 2, dash: '2 5', win: [0.62, 0.9], out: [0, 0.3], z: 4 })
    const ray = cash === debt ? 'Equal cash and borrowing' : `${pct(cash, 0)} cash to ${pct(debt, 0)} borrowing`
    const rw = tw(ray, s, { wt: 700 }), room = t.corners.debt[0] - t.corners.cash[0] - 2 * (tw('All borrowing', c.stacked ? 13 : 18, { wt: 700 }) + 40)
    if (rw < room) out.set('guideRayName', { k: 'text', x: Math.max(t.cx - room / 2 + rw / 2, Math.min(t.cx + room / 2 - rw / 2, foot.x)), y: t.corners.cash[1] + R + (c.stacked ? 13 : 18) + 4, t: ray, s, wt: 700, a: 'middle', fill: 'pale', win: [0.7, 0.95], out: [0, 0.14] })
  }
}
function locate(c: Ctx): Frame {
  const out: Frame = new Map(), g = lesson(c), t = g.t, mix = exampleOf(c.f), span = c.bottom - c.top
  outline(c, out, t, [0.62, 0.92])
  corners(c, out, t, [0.62, 0.92])
  guides(c, out, mix)
  const p = t.at(mix)
  out.set('spot', { k: 'hex', cx: p.x, cy: p.y, r: t.r, fill: 'none', stroke: 'white', sw: 2.5, dash: '5 4', z: 6, win: [0.75, 0.98], out: [0, 0.3] })
  if (c.stacked) {
    /* the large hexagon waits in the empty wedge above the left side */
    const R = t.r / 0.93, r = R * 3.1
    bigHex(c, out, mix, { x: c.m + r * HW + 2, y: t.corners.stock[1] + r * 0.72, r }, false, [0.2, 0.75], 'S')
    strip(c, out, { x: c.m, y: t.corners.cash[1] + R + 38, w: c.W - 2 * c.m, h: c.still ? 30 : Math.max(30, Math.min(84, c.free.y + c.free.h - t.corners.cash[1] - R - 62)) }, mix, [0.15, 0.55])
  } else {
    const r = Math.min(span * 0.18, 150)
    const h = 40, y = c.top + span * 0.42
    strip(c, out, { x: c.m, y, w: c.W * 0.3, h }, mix, [0.04, 0.34])
    stripTitle(c, out, c.m, y - 14, `One alternative, ${money(c.f.price)}`)
    bigHex(c, out, mix, { x: c.m + c.W * 0.15, y: Math.min(c.bottom - r - 16, y + h + r + 40), r }, false, [0.18, 0.72], 'S')
  }
  return out
}
/** the three shares of a split in large type, each under its symbol and name */
function reading(c: Ctx, out: Frame, mix: Mix, x: number, y: number, w: number, big: number) {
  const ns = c.stacked ? 14 : 18, col = w / 3
  SOURCES.forEach((s, i) => {
    const at = x + i * col
    out.set(`landSym-${s}`, { ...symbol(s, at, y, c.stacked ? 18 : 26), win: [0.55, 0.9] })
    out.set(`landName-${s}`, { k: 'text', x: at, y: y + (c.stacked ? 34 : 48), t: SOURCE_NAME[s], s: ns, wt: 650, win: [0.62, 0.92] })
    out.set(`landShare-${s}`, { k: 'text', x: at, y: y + (c.stacked ? 40 : 58) + big * 0.76, t: pct(mix[i]!, 0), s: big, f: 'd', wt: 770, win: [0.62, 0.92] })
  })
}
/** where the large hexagon stood in the beat before */
function waiting(c: Ctx) {
  const t = tri(c), span = c.bottom - c.top
  if (c.stacked) {
    const r = (t.r / 0.93) * 3.1
    return { x: c.m + r * HW + 2, y: t.corners.stock[1] + r * 0.72, r }
  }
  const r = Math.min(span * 0.18, 150), y = c.top + span * 0.42
  return { x: c.m + c.W * 0.15, y: Math.min(c.bottom - r - 16, y + 40 + r + 40), r }
}
function place(c: Ctx): Frame {
  const out: Frame = new Map(), t = tri(c), mix = exampleOf(c.f), p = t.at(mix), span = c.bottom - c.top
  outline(c, out, t)
  corners(c, out, t)
  out.set(`cell-${mixKey(mix)}`, { k: 'hex', cx: p.x, cy: p.y, r: t.r, fill: 'grid', stroke: 'white', sw: 3, z: 5 })
  /* the place it left stays empty, and a line runs from there to where it landed */
  const was = waiting(c), dx = p.x - was.x, dy = p.y - was.y, d = Math.hypot(dx, dy)
  out.set('ghost', { k: 'hex', cx: was.x, cy: was.y, r: was.r, fill: 'none', stroke: 'pale', sw: 2, dash: '7 6', win: [0.08, 0.3], out: [0, 0.25] })
  const x1 = was.x + (dx / d) * was.r * 0.95, y1 = was.y + (dy / d) * was.r * 0.95, x2 = p.x - (dx / d) * t.r * 1.5, y2 = p.y - (dy / d) * t.r * 1.5
  out.set('flight', { k: 'line', x1, y1, x2, y2, stroke: 'white', sw: 2.5, dash: '3 7', z: 4, from: { x2: x1, y2: y1 }, win: [0.55, 0.92], out: [0, 0.25] })
  const ux = dx / d, uy = dy / d, n = c.stacked ? 8 : 12
  out.set('flightHead', { k: 'poly', pts: [x2 - ux * n - uy * n * 0.7, y2 - uy * n + ux * n * 0.7, x2, y2, x2 - ux * n + uy * n * 0.7, y2 - uy * n - ux * n * 0.7], fill: 'none', stroke: 'white', sw: 2.5, z: 4, win: [0.85, 0.97], out: [0, 0.2] })
  if (c.stacked) {
    const top = t.corners.cash[1] + t.r / 0.93 + 34, room = c.free.y + c.free.h - top
    reading(c, out, mix, c.m, top, c.W - 2 * c.m, Math.min((c.W - 2 * c.m) * 0.13, Math.max(30, (room - 44) / 0.8)))
  } else reading(c, out, mix, c.m, c.top + span * 0.3, Math.min(520, c.W * 0.36), Math.min(72, span * 0.09, c.W * 0.05))
  return out
}
/** slices are told where to go when they leave */
function withExit(frame: (c: Ctx) => Frame) {
  return (c: Ctx): Frame => {
    const out = frame(c), t = tri(c), mix = exampleOf(c.f), p = t.at(mix), small = slices(p.x, p.y, t.r * 0.9, mix)
    SOURCES.forEach((src, i) => { const m = out.get(`slice-${src}`); if (m) out.set(`slice-${src}`, { ...m, to: { pts: small[i]!.pts } as never, out: [0.08, 0.92] }) })
    return out
  }
}

/* ---------- beat 5: the field ---------- */
function field(c: Ctx): Frame {
  const out: Frame = new Map(), t = tri(c), mix = exampleOf(c.f), mine = mixKey(mix)
  corners(c, out, t)
  const here = CELLS.find((x) => x.key === mine)!
  for (const cell of CELLS) {
    const p = t.at(cell.mix)
    const near = Math.max(...cell.mix.map((v, i) => Math.abs(v - mix[i]!))) <= 10
    const start = near ? 0.08 : 0.3 + Math.abs(cell.row - here.row) * 0.045 + Math.abs(cell.col - here.col) * 0.008
    cellMark(out, cell.key, p.x, p.y, t.r, null, cell.key === mine ? {} : { win: [start, Math.min(1, start + 0.22)], from: { r: t.r * 0.6 } })
    if (cell.key === mine) out.set(`cell-${mine}`, { k: 'hex', cx: p.x, cy: p.y, r: t.r, fill: 'grid', stroke: 'white', sw: 3, z: 5 })
  }
  step(c, out, mix)
  return out
}
/** one step between neighbours: the same two hexagons, drawn large, and what changes between them */
export function neighbour(mix: Mix): { to: Mix; from: Source; into: Source } {
  const [cash, debt, stock] = mix
  if (cash >= 10) return { to: [cash - 10, debt + 10, stock], from: 'cash', into: 'debt' }
  if (debt >= 10) return { to: [cash + 10, debt - 10, stock], from: 'debt', into: 'cash' }
  return { to: [cash + 10, debt, stock - 10], from: 'stock', into: 'cash' }
}
const PLAIN: Record<Source, string> = { cash: 'cash', debt: 'borrowing', stock: 'new shares' }
function step(c: Ctx, out: Frame, mix: Mix) {
  const t = tri(c), n = neighbour(mix), span = c.bottom - c.top, q = t.at(n.to)
  const here = t.at(mix), ease: [number, number] = [0.6, 0.94]
  /* the marker moves one cell, and the large hexagon beside it moves ten points: one action, drawn twice */
  out.set('stepCell', { k: 'hex', cx: q.x, cy: q.y, r: t.r, fill: 'none', stroke: 'white', sw: 2.5, dash: '5 4', z: 6, from: { cx: here.x, cy: here.y }, win: ease })
  let r: number, cx: [number, number], cy: number
  if (c.stacked) {
    const top = t.corners.cash[1] + t.r / 0.93 + 26, room = c.free.y + c.free.h - top
    r = Math.max(22, Math.min(52, (room - 44) / 2))
    cy = top + r
    cx = [c.W / 2 - Math.min(110, c.W * 0.27), c.W / 2 + Math.min(110, c.W * 0.27)]
  } else {
    r = Math.min(104, span * 0.13, c.W * 0.07)
    cy = c.top + span * 0.5
    cx = [c.m + r, c.m + r * HW * 2 + Math.max(130, c.W * 0.13) + r]
  }
  const ls = c.stacked ? 14 : 22, first = slices(cx[0], cy, r * 0.88, mix)
  ;([mix, n.to] as Mix[]).forEach((m, i) => {
    const parts = slices(cx[i]!, cy, r * 0.88, m), win: [number, number] = i ? ease : [0.5, 0.64]
    out.set(`stepRim${i}`, { k: 'hex', cx: cx[i]!, cy, r, fill: 'none', stroke: 'white', sw: i ? 2.5 : 3, dash: i ? '6 5' : undefined, from: { cx: cx[0] }, win })
    SOURCES.forEach((src, j) => {
      if (m[j]! <= 0) return
      const look = LOOK[src]
      out.set(`step${i}-${src}`, { k: 'poly', pts: parts[j]!.pts, closed: true, fill: look.fill, stroke: look.stroke, sw: look.stroke ? 2 : undefined, from: { pts: first[j]!.pts as unknown as number }, win })
    })
    /* only the two sources that change are named */
    SOURCES.filter((src) => src === n.from || src === n.into).forEach((src, k) => out.set(`stepShare${i}-${src}`, { k: 'text', x: cx[i]!, y: cy + r + ls * (1.25 + k * 1.25), t: `${SOURCE_NAME[src]} ${pct(m[SOURCES.indexOf(src)]!, 0)}`, s: ls, wt: 700, a: 'middle', win: i ? [0.8, 0.98] : [0.56, 0.74] }))
  })
  const a = cx[0] + r * HW + 10, b = cx[1] - r * HW - 10
  out.set('stepArrow', { k: 'line', x1: a, y1: cy, x2: b, y2: cy, stroke: 'white', sw: 2.5, from: { x2: a }, win: [0.78, 0.96] })
  out.set('stepHead', { k: 'poly', pts: [b - 10, cy - 7, b, cy, b - 10, cy + 7], fill: 'none', stroke: 'white', sw: 2.5, win: [0.9, 0.99] })
  out.set('stepTen', { k: 'text', x: (a + b) / 2, y: cy - (c.stacked ? 10 : 14), t: '10 points', s: c.stacked ? 13 : 18, wt: 700, a: 'middle', win: [0.78, 0.96] })
}

/* ---------- beat 6: what worked ---------- */
function verdict(c: Ctx): Frame {
  const out: Frame = new Map(), t = tri(c), mix = exampleOf(c.f), row = c.rows?.[PAID], span = c.bottom - c.top
  corners(c, out, t)
  for (const cell of CELLS) {
    const p = t.at(cell.mix), o = row?.cells.get(cell.key)?.outcome ?? null
    const win: [number, number] = o === 'unfunded' ? [0.06, 0.4] : [0.46, 0.86]
    cellMark(out, cell.key, p.x, p.y, t.r, o, { win })
    if (o) tagMark(out, cell.key, p.x, p.y, t.r, o, [0.72, 0.95])
  }
  if (row) {
    ringMark(out, t, mix, [0.75, 0.98])
    keyMarks(c, out, t, row, [0.6, 0.9])
  }
  const paid = money(c.f.price)
  if (!c.stacked) {
    const y = c.bottom - Math.max(56, span * 0.11), size = Math.min(fit(paid, c.W * 0.31, 150, { f: 'd' }), (y - c.top - span * 0.46) / 0.74)
    out.set('paidFigure', { k: 'text', x: c.m, y, t: paid, s: size, f: 'd', wt: 770, win: [0.6, 0.92] })
    out.set('paidName', { k: 'text', x: c.m, y: y - inkOf(paid, size, { f: 'd' }).up - 18, t: 'Price paid', s: 22, wt: 650, win: [0.6, 0.92] })
  } else {
    const low = t.corners.cash[1] + t.r / 0.93 + 17, top = low + 22, room = c.free.y + c.free.h - top
    const size = Math.min(96, fit(paid, c.W - 2 * c.m, 96, { f: 'd' }), (room - 34) / 0.74)
    if (size >= 24) {
      out.set('paidName', { k: 'text', x: c.m, y: top + 16, t: 'Price paid', s: 15, wt: 650, win: [0.6, 0.92] })
      out.set('paidFigure', { k: 'text', x: c.m, y: top + 24 + size * 0.74, t: paid, s: size, f: 'd', wt: 770, win: [0.6, 0.92] })
    }
  }
  return out
}

/** the triangle shows steps of ten. The estimate comes from a finer search. */
export const FINER = 'A finer search found one between the displayed 10% steps.'
export function verdictWords(f: Facts, rows: Row[] | null): string {
  if (!rows) return 'The figures for the other splits are not loaded yet.'
  const row = rows[PAID]!, { funded, met, close } = row.counts
  const first = funded === 0 ? `None of the 66 ways shown could fund the purchase at ${money(f.price)}.`
    : `${f.buyer} could fund the purchase in ${word(funded)} of the 66 ways shown.`
  if (funded === 0) return first
  if (met > 0) return `${first} ${cap(word(met))} of those ${word(funded)} met every risk limit.${f.estimatedQuote ? ` ${poss(f.buyer)} share price before the announcement had to be estimated.` : ''}`
  const none = close ? `None of those ${word(funded)} clearly met every risk limit.` : `None of those ${word(funded)} met every risk limit.`
  return `${first} ${none}${f.verdict === 'within' ? ` ${FINER}` : ''}`
}
const original = (f: Facts) => {
  const m = f.d.mix as Mix, d = whole(m) ? 0 : 1
  const round = m.reduce((a, v) => a + Number(v.toFixed(1)), 0)
  return `${poss(f.buyer)} original split was ${pct(m[0], d)} cash, ${pct(m[1], d)} borrowing and ${pct(m[2], m[2] ? d : 0)} new shares. Now the study changes the mix and holds the price at ${money(f.price)}.${Math.abs(round - 100) > 0.05 ? ' Rounded shares can add to slightly more or less than 100%.' : ''}`
}
const example = (f: Facts) => {
  const m = exampleOf(f)
  const why = f.example && !f.example.funded ? ' No split shown could be funded at this price, so this one only teaches the drawing.'
    : mixKey(m) === '30-30-40' ? '' : ' This is the nearest split to an even three-way mix that could be funded.'
  return `One alternative: ${pct(m[0], 0)} cash, ${pct(m[1], 0)} borrowing and ${pct(m[2], 0)} new shares. One hexagon stands for that one split of the same price.${why}`
}

const BEATS: [number, number, (c: Ctx) => Frame, number][] = [
  [0.85, 0.3, recall, 0.9], [0.5, 0.45, withExit(alternative), 1.25], [0.5, 0.45, withExit(locate), 1.1], [0.45, 0.15, place, 1.05], [0.55, 0.15, field, 1.05], [0.55, 0.55, verdict, 1.15],
]

export const scene: Scene = {
  id: 'mixes', chapter: 'Price', small: true,
  beats: (): Beat[] => BEATS.map(([travel, hold, frame, ratio], i) => ({ id: `mixes-${i + 1}`, travel, hold, frame, ratio })),
  question: () => 'Could the acquisition be financed differently?',
  place: (v) => ({ head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: v.W * 0.4 } }),
  pieces: ({ f, rows, go }) => {
    const say = (i: number, text: string) => ({ slot: 'head', group: 'say', beats: [`mixes-${i}`], node: <p>{text}</p> })
    return [
      say(1, original(f)),
      say(2, example(f)),
      say(3, `Closer to a corner means more of that source. ${placeWords(exampleOf(f))}`),
      say(4, 'The large hexagon has landed in its place: one hexagon, one split of the price. Its size never stands for dollars.'),
      say(5, `Each hexagon is one of 66 splits. Moving to the next one transfers ten percentage points from one source to another: here, from ${PLAIN[neighbour(exampleOf(f)).from]} to ${PLAIN[neighbour(exampleOf(f)).into]}.`),
      say(6, verdictWords(f, rows)),
      { slot: 'foot', controls: true, beats: ['mixes-6'], node: <button type="button" className="more" onClick={() => go('price-test')}>Inspect a combination</button> },
    ]
  },
  describe: ({ f, rows }) => `A triangle of 66 hexagons, one for each way to split the purchase between cash, borrowing and new shares in steps of ten percentage points. All cash is the lower left corner, all borrowing the lower right, all new shares the top. ${verdictWords(f, rows)}`,
}
