/* Geometry shared by scenes that hand marks to one another. */
import type { Mix } from '../types'
import { fit, inkOf, tw } from './engine'
import { type Facts, money, nil0 } from './facts'
import type { Box, Ctx, View } from './types'

/* ---------- opening and ending: one composition ---------- */
export function opening(c: Ctx) {
  const { f, m, W } = c, figure = `$${f.price.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
  if (c.stacked) {
    const box = c.free, unit = 'million'
    const stripH = Math.max(18, Math.min(34, box.h * 0.09)), size = Math.min(fit(figure, box.w, 124, { f: 'd' }), Math.max(44, (box.h - stripH - 64) * 0.56))
    const base = box.y + 30 + inkOf(figure, size, { f: 'd' }).up, unitSize = Math.max(22, size * 0.4)
    const unitBase = base + unitSize * 1.12
    /* on tall phones the strip takes up the room the amount cannot use */
    const stripY = unitBase + Math.max(16, unitSize * 0.5), tall = c.still ? stripH : Math.max(stripH, Math.min(96, box.y + box.h - stripY - 110))
    return { figure, unit, size, unitSize, x: m, base, unitX: m, unitBase, label: { x: m, y: box.y + 14 }, strip: { x: m, y: stripY, w: box.w, h: tall } }
  }
  const head = c.slot('head'), foot = c.slot('foot'), wide = W - 2 * m, unit = 'million'
  const y0 = head.y + head.h, y1 = foot.h ? foot.y : c.bottom - 120
  const ratio = 0.78, gap = 0.14
  const one = tw(figure, 1, { f: 'd' }) + gap + tw(unit, ratio, { f: 'd' })
  const size = Math.min(230, wide / one, (y1 - y0 - 130) / 0.98)
  const stripH = Math.max(26, Math.min(46, c.H * 0.048))
  const base = y0 + (y1 - y0 - stripH - 22) * 0.5 + size * 0.42
  return {
    figure, unit, size, unitSize: size * ratio, x: m, base, unitX: m + tw(figure, size, { f: 'd' }) + gap * size, unitBase: base,
    label: { x: m, y: base - inkOf(figure, size, { f: 'd' }).up - 16 },
    strip: { x: m, y: base + inkOf(figure, size, { f: 'd' }).down + 22, w: wide, h: stripH },
  }
}

/* ---------- triangle of 66 ways to pay ---------- */
export interface Tri { /** hexagon radius, drawn slightly smaller than its pitch */ r: number; pitch: number; cx: number; top: number; at: (mix: Mix) => { x: number; y: number }; corners: { stock: [number, number]; cash: [number, number]; debt: [number, number] }; box: Box }
/** Largest triangle inside a box. Pointed-top hexagons, eleven along the base, all new shares at the top. */
export function triangle(box: Box): Tri {
  const R = Math.min(box.w / (11 * Math.sqrt(3)), box.h / (10 * 1.5 + 2)), pitch = R * Math.sqrt(3)
  const w = 11 * pitch, h = R * 17, cx = box.x + box.w / 2, top = box.y + (box.h - h) / 2 + R
  /* weight the three corners by the three fractions of the split */
  const stock: [number, number] = [cx, top], cash: [number, number] = [cx - 5 * pitch, top + 15 * R], debt: [number, number] = [cx + 5 * pitch, top + 15 * R]
  return {
    r: R * 0.93, pitch, cx, top, corners: { stock, cash, debt }, box: { x: cx - w / 2, y: top - R, w, h },
    at: (m) => ({ x: (cash[0] * m[0] + debt[0] * m[1] + stock[0] * m[2]) / 100, y: (cash[1] * m[0] + debt[1] * m[1] + stock[1] * m[2]) / 100 }),
  }
}
/** Where the triangle of scenes 10 and 11 sits. One function, so the cells never move between the two. */
export function triangleBox(c: View & { free: Box }): Box {
  if (c.stacked) return { x: c.free.x + 8, y: c.free.y + 30, w: c.free.w - 16, h: Math.max(80, c.free.h - 76) }
  const x = c.m + (c.W - 2 * c.m) * 0.46
  return { x, y: c.top + 44, w: c.W - c.m - x, h: c.bottom - c.top - 44 - 72 }
}

/* ---------- one horizontal domain for scenes 07 to 09 ---------- */
export interface Plot { x: (v: number) => number; zero: number; left: number; right: number; top: number; bottom: number; row: number; lo: number; hi: number }
/** Holds zero, the plan, the limit for the worst group and all twenty group averages. */
export function outcomePlot(f: Facts, box: Box, pad = { left: 74, right: 74 }): Plot {
  const all = [0, f.plan, -10, ...f.groups], lo = Math.min(...all), hi = Math.max(...all)
  const left = box.x + pad.left, right = box.x + box.w - pad.right, x = (v: number) => left + ((v - lo) / (hi - lo)) * (right - left)
  return { x, zero: x(0), left, right, top: box.y, bottom: box.y + box.h, row: box.h / 20, lo, hi }
}
export const sizeLabel = (v: number) => (nil0(v) ? '$0m' : money(v))
