import { type Frame, type Mark, fit, inkOf, tw } from '../engine'
import { type Facts, money, moneyLong, pct } from '../facts'
import type { Ctx, Scene } from '../types'
import { field, inside, label, room, said, words } from './a-lib'
import './a.css'

/* The price again at full length, now with what closing added at its right end. Then two fine
   lines open the two narrow pieces into a strip wide enough to read. */
function layout(c: Ctx) {
  const { f } = c, b = room(c), lab = label(c), total = money(f.closing)
  const scale = b.w / f.closing, pw = f.uses.price * scale, rw = f.uses.redemption * scale, fw = f.uses.fees * scale
  const noteLab = c.stacked ? lab * 1.12 : lab
  const notes = noteLab * 1.7 * (f.uses.redemption > 0 ? 2 : 1) + 12
  const ink = inkOf(total, 1, { f: 'd' })
  const thin = Math.max(40, Math.min(92, c.H * 0.1))
  const size = Math.max(44, Math.min(c.stacked ? 150 : 250, fit(total, b.w * (c.stacked ? 1 : 0.72), 400, { f: 'd' }), (b.h - (c.stacked ? 44 : thin) - notes - lab - 60) / (ink.up + ink.down)))
  const up = ink.up * size, down = ink.down * size
  /* the comma hangs below the baseline: the bracket starts under it */
  const drop = Math.max(20, down + 10)
  const rest = up + drop + 16 + notes
  const stripH = c.stacked ? Math.max(30, Math.min(260, b.h * 0.46, b.h - rest - lab * 1.6 - 12)) : thin
  const block = rest + stripH
  const top = b.y + Math.max(lab * 1.6, (b.h - block) * (c.stacked ? 0.6 : 0.45))
  const base = top + up
  return { b, lab, noteLab, total, pw, rw, fw, stripH, size, up, base, bracket: base + drop, y: base + drop + 16 }
}

function strip(c: Ctx, out: Frame, y: number, h: number, g: ReturnType<typeof layout>, more: Partial<Record<'purchase' | 'repaid' | 'fees', Partial<Mark>>> = {}) {
  const { m } = c
  out.set('purchase', { k: 'rect', x: m, y, w: g.pw, h, fill: 'white', ...more.purchase } as Mark)
  if (g.rw > 0) out.set('repaid', { k: 'rect', x: m + g.pw, y, w: g.rw, h, fill: 'rest', stroke: 'deep', sw: 1, ...more.repaid } as Mark)
  out.set('fees', { k: 'rect', x: m + g.pw + g.rw, y, w: g.fw, h, fill: 'fees', ...more.fees } as Mark)
}

function one(c: Ctx): Frame {
  const out: Frame = new Map(), { f, m } = c, g = layout(c), end = m + g.b.w, { y, stripH: h, lab, noteLab } = g
  out.set('field', field(c, y + h))
  strip(c, out, y, h, g, {
    purchase: { win: [0.08, 0.5] },
    repaid: { from: { x: m + g.pw, w: 0, y, h }, win: [0.5, 0.7] },
    fees: { from: { x: m + g.pw + g.rw, w: 0, y, h }, win: [0.66, 0.84] },
  })
  inside(c, out, y, h, g.pw, 46)
  out.set('total', words(end, g.base, g.size, g.total, { f: 'd', wt: 760, a: 'end', win: [0.66, 0.94] }))
  /* when the figure leaves no room beside it, the label goes above it */
  const roomLeft = g.b.w - tw(g.total, g.size, { f: 'd' }) > tw('Planned closing cost', lab, { wt: 650 }) + 24
  out.set('totalName', words(m, roomLeft ? g.bracket - 12 : g.base - g.up - 12, lab, 'Planned closing cost', { wt: 650, win: [0.7, 0.95], out: [0, 0.08] }))
  out.set('bracket', { k: 'line', x1: m, y1: g.bracket, x2: end, y2: g.bracket, stroke: 'white', sw: 2, from: { x2: m + g.pw }, win: [0.5, 0.84] })
  out.set('bracketL', { k: 'line', x1: m + 1, y1: g.bracket, x2: m + 1, y2: y - 4, stroke: 'white', sw: 2, win: [0.5, 0.7] })
  out.set('bracketR', { k: 'line', x1: end - 1, y1: g.bracket, x2: end - 1, y2: y - 4, stroke: 'white', sw: 2, from: { x1: m + g.pw, x2: m + g.pw }, win: [0.5, 0.84] })
  /* names of the two end pieces, each on its own line with its own short leader */
  const note = (name: string, cx: number, line: number, t: string) => {
    const base = y + h + 8 + noteLab * 1.7 * line - noteLab * 0.35, mid = base - noteLab * 0.35
    out.set(`${name}Lead`, { k: 'line', x1: cx, y1: y + h, x2: cx, y2: mid, stroke: 'pale', sw: 1.5, from: { y2: y + h }, win: [0.72, 0.86] })
    out.set(`${name}Foot`, { k: 'line', x1: cx - 8, y1: mid, x2: cx, y2: mid, stroke: 'pale', sw: 1.5, win: [0.82, 0.9] })
    out.set(`${name}Note`, words(cx - 14, base, noteLab, t, { a: 'end', wt: 650, win: [0.76, 0.97] }))
  }
  if (g.rw > 0) note('repaid', m + g.pw + g.rw / 2, 1, `${money(f.uses.redemption)} debt to repay`)
  note('fees', end - Math.max(1, g.fw / 2), g.rw > 0 ? 2 : 1, `${money(f.uses.fees)} estimated fees`)
  return out
}

function two(c: Ctx): Frame {
  const out: Frame = new Map(), { f, m, W, H } = c, g = layout(c), { lab, b } = g, end = m + b.w
  const size = c.stacked ? Math.max(34, g.size * 0.6) : Math.max(52, Math.min(g.size * 0.52, fit(g.total, (W - 2 * m) * 0.38, 400, { f: 'd' })))
  const up = inkOf(g.total, size, { f: 'd' }).up
  const h = c.stacked ? Math.max(22, Math.min(30, b.h * 0.07)) : Math.max(28, Math.min(40, H * 0.04))
  const base = c.stacked ? b.y + up + 2 : b.y + Math.max(22, up * 0.25)
  const y = base + Math.max(14, inkOf(g.total, size, { f: 'd' }).down + 9)
  const move = { win: [0.04, 0.5] as [number, number] }
  strip(c, out, y, h, g, { purchase: move, repaid: move, fees: move })
  inside(c, out, y, h, g.pw, 22, [0.04, 0.5], [0.04, 0.5])
  out.set('total', words(end, base, size, g.total, { f: 'd', wt: 760, a: 'end', ...move }))
  /* the label stays only where the figure leaves room for it */
  if (b.w - tw(g.total, size, { f: 'd' }) > tw('Planned closing cost', lab, { wt: 650 }) + 20) out.set('totalName2', words(m, y - 12, lab, 'Planned closing cost', { wt: 650, win: [0.66, 0.9], out: [0, 0.08] }))

  const amount = Math.max(28, Math.min(c.stacked ? 46 : 78, H * 0.075, b.w * 0.11))
  const notes = amount * 0.95 + lab * 1.7 + 8
  const gh = Math.max(44, Math.min(c.stacked ? 100 : 150, (b.y + b.h - y - h) * 0.27))
  const gy = b.y + b.h - notes - gh
  const rw = (f.uses.redemption / f.extra) * b.w, fw = b.w - rw
  out.set('field', { ...field(c, y + h), win: [0.04, 0.5] })
  const grow = (x: number, w: number) => ({ from: { x, y, w, h }, win: [0.44, 0.84] as [number, number], to: { x, y, w, h }, out: [0, 0.3] as [number, number] })
  if (rw > 0) out.set('bigRepaid', { k: 'rect', x: m, y: gy, w: rw, h: gh, fill: 'rest', ...grow(m + g.pw, g.rw) })
  out.set('bigFees', { k: 'rect', x: m + rw, y: gy, w: fw, h: gh, fill: 'fees', ...grow(m + g.pw + g.rw, g.fw) })
  /* the two lines of the glass */
  const lens = (name: string, x1: number, x2: number) => out.set(name, { k: 'line', x1, y1: y + h, x2, y2: gy, stroke: 'white', sw: 1.5, z: 5, from: { x2: x1, y2: y + h }, win: [0.44, 0.84], to: { x2: x1, y2: y + h }, out: [0, 0.3] })
  lens('lensL', m + g.pw, m + 0.75)
  lens('lensR', end - 0.75, end - 0.75)
  out.set('lensName', words(end - 16, gy - lab * 0.9, lab * (c.stacked ? 1 : 1.15), 'Extra costs, enlarged', { a: 'end', wt: 650, win: [0.8, 0.98] }))
  const under = gy + gh + 12 + amount * 0.74
  const pair = (name: string, x: number, a: 'start' | 'end', value: number, what: string) => {
    out.set(`${name}Amount`, words(x, under, amount, money(value), { f: 'd', wt: 760, a, win: [0.72, 0.96] }))
    out.set(`${name}What`, words(x, under + lab * 1.7, lab, what, { a, win: [0.76, 0.98] }))
  }
  if (rw > 0) {
    pair('repaid', m, 'start', f.uses.redemption, `${f.d.target} debt to repay`)
    pair('fees', end, 'end', f.uses.fees, 'Estimated fees')
  } else pair('fees', m, 'start', f.uses.fees, 'Estimated fees')
  return out
}

const allShares = (f: Facts) => f.sources.stock >= f.price - 0.05
const also = (f: Facts) => (f.uses.redemption > 0 ? `${f.d.target} debt and ` : '')
const first = (f: Facts) =>
  allShares(f)
    ? `Before closing, the deal was expected to take ${said(f.closing)}, mostly in new shares. The total includes ${also(f)}estimated fees.`
    : `Before closing, ${f.buyer} expected to need ${said(f.closing)}. The total includes ${also(f)}estimated fees.`
const second = (f: Facts) => {
  const over = pct((f.extra / f.price) * 100)
  return f.uses.redemption > 0
    ? `Debt to repay and estimated fees came to ${said(f.extra)}, ${over} on top of the price.`
    : `Estimated fees added ${said(f.extra)}, ${over} on top of the price. The estimates include no repayment of ${f.d.target} debt.`
}

export const scene: Scene = {
  id: 'closing', chapter: 'Purchase',
  beats: () => [
    { id: 'closing-1', travel: 1, hold: 0.45, frame: one, ratio: 0.72 },
    { id: 'closing-2', travel: 0.85, hold: 0.5, frame: two, ratio: 0.8 },
  ],
  question: () => 'Why did closing require more money?',
  place: (v) => ({ head: { x: v.m, y: v.top + Math.max(16, v.H * 0.026), w: v.W * 0.56 } }),
  pieces: ({ f, open }) => [
    { slot: 'head', group: 'say', beats: ['closing-1'], node: <p>{first(f)}</p> },
    { slot: 'head', group: 'say', beats: ['closing-2'], node: <p>{second(f)}</p> },
    { slot: 'head', controls: true, beats: ['closing-1', 'closing-2'], node: <button type="button" className="more" onClick={() => open('closing')}>See the closing figures</button> },
  ],
  describe: ({ f }) => `Planned closing cost ${moneyLong(f.closing)}: the purchase, ${money(f.price)}, ${f.uses.redemption > 0 ? `debt to repay, ${money(f.uses.redemption)}, ` : ''}and estimated fees, ${money(f.uses.fees)}. ${second(f)}`,
}
