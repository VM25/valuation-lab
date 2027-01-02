/* Helpers shared by scenes 03 to 06. */
import { type Frame, type Rect, type Text, fit, tw } from '../engine'
import { money, moneyLong } from '../facts'
import type { Box, Ctx } from '../types'

const whole = (n: number) => Math.abs(n - Math.round(n)) < 0.05
/** $800 million, $227.8 million */
export const said = (n: number) => moneyLong(n, whole(n) ? 0 : 1)
/** $247.8m, $18m, $16,229m */
export const brief = (n: number) => money(Math.abs(n), Math.abs(n) >= 1000 || whole(n) ? 0 : 1)

/** label size: 15 to 20 on wide screens, 13 to 16 stacked */
export const label = (c: Ctx) => (c.stacked ? Math.max(13, Math.min(16, c.W * 0.036)) : Math.max(15, Math.min(20, c.W * 0.0135)))

/** the box the drawing may use: below the words */
export function room(c: Ctx, slots: string[] = ['head']): Box {
  if (c.stacked) return c.free
  const y = Math.max(c.top, ...slots.map((n) => { const s = c.slot(n); return s.h ? s.y + s.h : c.top + 150 })) + 18
  return { x: c.m, y, w: c.W - 2 * c.m, h: Math.max(160, c.bottom - 20 - y) }
}
export const field = (c: Ctx, y: number): Rect => ({ k: 'rect', x: 0, y, w: c.W, h: c.H - y + 2, fill: 'deep', z: 0 })
export const words = (x: number, y: number, s: number, t: string, more: Partial<Text> = {}): Text => ({ k: 'text', x, y, s, t, ...more })

/** The price inside its own strip: the opening figure, its unit and what it is. */
export function inside(c: Ctx, out: Frame, y: number, h: number, pw: number, max: number, win: [number, number] = [0.08, 0.5], late: [number, number] = [0.72, 0.95]) {
  const { f, m } = c, figure = `$${f.price.toLocaleString('en-US', { minimumFractionDigits: 1 })}`
  const all = `${figure}m purchase`, s = Math.max(13, Math.min(max, h * 0.56, fit(all, pw - 24, 400, { f: 'd' })))
  const x = m + Math.min(16, pw * 0.02) + 2, base = y + h / 2 + s * 0.35
  const fw = tw(figure, s, { f: 'd', wt: 760 }), mw = tw('m', s, { f: 'd', wt: 760 })
  out.set('priceFigure', words(x, base, s, figure, { f: 'd', wt: 760, on: 'purchase', win }))
  out.set('priceM', words(x + fw, base, s, 'm', { f: 'd', wt: 760, on: 'purchase', win }))
  out.set('purchaseWord', words(x + fw + mw + s * 0.28, base, s, 'purchase', { f: 'd', wt: 560, on: 'purchase', win: late }))
}

/* ---------- five years: one set of positions for debt and savings ---------- */
export function years(c: Ctx) {
  const box = room(c), lab = label(c)
  const gutter = c.stacked ? lab * 4.5 : Math.max(126, c.W * 0.1), right = c.stacked ? lab * 3 : c.W * 0.03
  const col = (box.w - gutter - right) / 5
  return { box, lab, col, x: (i: number) => box.x + gutter + col * (i + 0.5), yearY: box.y + box.h - 2, floor: box.y + box.h - lab - 12 }
}
