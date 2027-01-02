/* Marks are plain values. A frame is a set of named marks. Every picture on the stage is a
   function of two frames and a position between them, so scrolling back gives exactly the same
   picture as scrolling forward. */

export type Paint =
  | 'white' | 'pale' | 'ice' | 'rose' | 'ground' | 'deep' | 'line' | 'grid' | 'none'
  | 'loss' | 'fees' | 'unsure' | 'on' | 'rest'

interface Common {
  /** opacity, 1 when absent */
  o?: number
  /** stacking layer, 0 to 9. Defaults: fields 0, shapes 3, lines 5, text 7 */
  z?: number
  /** geometry to arrive from, when absent from the frame before */
  from?: Record<string, number>
  /** geometry to leave towards, when absent from the frame after */
  to?: Record<string, number>
  /** part of the passage used to reach this frame, such as [0.2, 0.7] */
  win?: [number, number]
  /** part of the passage used to leave this frame, when absent from the frame after */
  out?: [number, number]
  /** straight travel, for marks that must track the scroll one to one */
  linear?: boolean
  /** data-hit value, for pointer selection */
  hit?: string
}
export interface Rect extends Common { k: 'rect'; x: number; y: number; w: number; h: number; fill?: Paint; stroke?: Paint; sw?: number; dash?: string }
export interface Line extends Common { k: 'line'; x1: number; y1: number; x2: number; y2: number; stroke?: Paint; sw?: number; dash?: string }
export interface Hex extends Common { k: 'hex'; cx: number; cy: number; r: number; fill?: Paint; stroke?: Paint; sw?: number; dash?: string }
/** pts is x,y pairs. The same name must keep the same count. */
export interface Poly extends Common { k: 'poly'; pts: number[]; closed?: boolean; fill?: Paint; stroke?: Paint; sw?: number; dash?: string }
export interface Text extends Common { k: 'text'; x: number; y: number; s: number; t: string; a?: 'start' | 'middle' | 'end'; wt?: number; f?: 'd' | 's'; fill?: Paint; ls?: number; tab?: boolean; /** name of a light rect: letters turn deep exactly where they lie over it */ on?: string }
export type Mark = Rect | Line | Hex | Poly | Text
export type Frame = Map<string, Mark>

const NUM = ['x', 'y', 'w', 'h', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 's', 'sw'] as const
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const span = (u: number, a: number, b: number) => (b <= a ? (u >= b ? 1 : 0) : clamp((u - a) / (b - a)))
/** gentle start and finish, symmetrical so a reversed passage looks the same */
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const settle = (t: number) => 1 - (1 - t) ** 4

type Bag = Record<string, unknown>
function between(a: Mark, b: Mark, t: number, o: number): Mark {
  if (t >= 1) return { ...b, o }
  if (t <= 0) return { ...b, ...pick(a), fill: (a as Rect).fill, stroke: (a as Rect).stroke, o } as Mark
  const out = { ...b, o } as Mark & Bag
  for (const n of NUM) {
    const from = (a as unknown as Bag)[n], to = (b as unknown as Bag)[n]
    if (typeof from === 'number' && typeof to === 'number') out[n] = from + (to - from) * t
  }
  if (a.k === 'poly' && b.k === 'poly' && a.pts.length === b.pts.length)
    (out as Poly).pts = b.pts.map((v, i) => a.pts[i]! + (v - a.pts[i]!) * t)
  const fa = (a as Rect).fill, fb = (b as Rect).fill
  if (fa && fb && fa !== fb) (out as Bag).blend = [fa, fb, t]
  return out
}
function pick(m: Mark): Bag {
  const out: Bag = {}
  for (const n of NUM) if (n in m) out[n] = (m as unknown as Bag)[n]
  if (m.k === 'poly') out.pts = m.pts
  return out
}

/** Changed words never morph. Old words leave, new words arrive. */
const keyed = (f: Frame) => {
  const out = new Map<string, Mark>()
  for (const [n, m] of f) out.set(m.k === 'text' ? `${n}|${m.t}` : `${n}|${m.k}`, m)
  return out
}

export interface Passage {
  /** default windows for marks that move, arrive and leave */
  move?: [number, number]
  arrive?: [number, number]
  leave?: [number, number]
  /** ignore the windows, entries and exits written on marks. Used when a choice changes the picture in place. */
  plain?: boolean
  /** window for one mark, used for a wave across cells */
  at?: (name: string) => [number, number] | undefined
}
/** The picture at position u, from 0 (frame a) to 1 (frame b). */
export function mix(a: Frame, b: Frame, u: number, p: Passage = {}): Map<string, Mark> {
  const A = keyed(a), B = keyed(b)
  if (u <= 0) return A
  if (u >= 1) return B
  const out = new Map<string, Mark>()
  for (const [key, m] of A) {
    const next = B.get(key)
    if (next) {
      const w = p.at?.(key) ?? (p.plain ? undefined : next.win) ?? p.move ?? [0.08, 0.92]
      const t = next.linear ? span(u, ...w) : smooth(span(u, ...w))
      out.set(key, between(m, next, t, (m.o ?? 1) + ((next.o ?? 1) - (m.o ?? 1)) * t))
      continue
    }
    const w = (p.plain ? undefined : m.out) ?? p.leave ?? [0, 0.3]
    const t = span(u, ...w)
    if (t >= 1) continue
    out.set(key, m.to && !p.plain ? between(m, { ...m, ...m.to } as Mark, smooth(t), (m.o ?? 1) * (1 - span(t, 0.6, 1))) : { ...m, o: (m.o ?? 1) * (1 - t) })
  }
  for (const [key, m] of B) {
    if (A.has(key)) continue
    const w = p.at?.(key) ?? (p.plain ? undefined : m.win) ?? p.arrive ?? [0.62, 0.96]
    const t = span(u, ...w)
    if (t <= 0) continue
    out.set(key, m.from && !p.plain ? between({ ...m, ...m.from } as Mark, m, smooth(t), (m.o ?? 1) * span(t, 0, 0.3)) : { ...m, o: (m.o ?? 1) * t })
  }
  return out
}

/* ---------- painting ---------- */
const SVG = 'http://www.w3.org/2000/svg'
const Z = { rect: 3, hex: 3, poly: 4, line: 5, text: 7 }
const PATTERN = new Set<Paint>(['loss', 'fees', 'unsure'])
/* One paint name, three jobs: words, fills and strokes each take their own colour from the light in force. */
type Job = 'text' | 'fill' | 'stroke'
const ROLE: Record<Job, Partial<Record<Paint, string>>> = {
  text: { white: 'ink', pale: 'soft', ice: 'soft', deep: 'on', rose: 'flag' },
  fill: { white: 'strip', pale: 'cash', ice: 'debt', deep: 'veil', rose: 'loss' },
  stroke: { white: 'ink', pale: 'soft', ice: 'rim', deep: 'field', rose: 'loss' },
}
const colour = (p: Paint, job: Job) => `var(--${ROLE[job][p] ?? p})`
const ink = (p: Paint | undefined, prefix: string, job: Job) =>
  !p || p === 'none' ? 'none' : PATTERN.has(p) || (job === 'fill' && p === 'white') ? `url(#${prefix}${p})` : colour(p, job)
/** figures this large carry the light themselves */
const BIG = 64
const n2 = (v: number) => (Math.round(v * 100) / 100).toString()

export const hexPoints = (cx: number, cy: number, r: number) => {
  let d = ''
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 90)
    d += `${i ? 'L' : 'M'}${n2(cx + r * Math.cos(a))} ${n2(cy + r * Math.sin(a))}`
  }
  return `${d}Z`
}

interface Drawn { el: SVGElement; z: number; last: Map<string, string>; twin?: { text: SVGElement; clip: SVGElement; rect: SVGElement } }
let serial = 0
const TAG = { rect: 'rect', line: 'line', hex: 'path', poly: 'path', text: 'text' }

export class Painter {
  private layers: SVGGElement[] = []
  private drawn = new Map<string, Drawn>()
  constructor(svg: SVGSVGElement, private prefix: string) {
    for (let i = 0; i < 10; i++) {
      const g = document.createElementNS(SVG, 'g')
      svg.appendChild(g)
      this.layers.push(g)
    }
  }
  paint(marks: Map<string, Mark>) {
    for (const [key, d] of this.drawn) if (!marks.has(key)) { d.el.remove(); d.twin?.text.remove(); d.twin?.clip.remove(); this.drawn.delete(key) }
    for (const [key, m] of marks) {
      const z = m.z ?? Z[m.k]
      let d = this.drawn.get(key)
      if (!d) {
        const el = document.createElementNS(SVG, TAG[m.k]) as SVGElement
        el.dataset.mark = key.slice(0, key.indexOf('|'))
        if (m.k === 'text') el.textContent = m.t
        d = { el, z, last: new Map() }
        this.layers[z]!.appendChild(el)
        this.drawn.set(key, d)
        if (m.k === 'text' && m.on) {
          const text = el.cloneNode(true) as SVGElement, clip = document.createElementNS(SVG, 'clipPath') as SVGElement, rect = document.createElementNS(SVG, 'rect') as SVGElement
          clip.id = `${this.prefix}t${serial++}`
          clip.appendChild(rect); this.layers[z]!.append(clip, text)
          text.setAttribute('clip-path', `url(#${clip.id})`); text.removeAttribute('data-mark')
          d.twin = { text, clip, rect }
        }
      } else if (d.z !== z) { this.layers[z]!.appendChild(d.el); d.z = z }
      this.attributes(d, m)
      if (d.twin && m.k === 'text' && m.on) {
        const under = marks.get(`${m.on}|rect`) as Rect | undefined
        for (const a of ['x', 'y', 'text-anchor', 'class', 'style', 'opacity']) { const v = d.el.getAttribute(a) ?? ''; if (d.twin.text.getAttribute(a) !== v) d.twin.text.setAttribute(a, v) }
        d.twin.text.style.fill = 'var(--on)'
        /* clear of the light strip, the twin is taken away: WebKit paints it whole when its clip misses every letter */
        const up = m.y - m.s, down = m.y + m.s * 0.3
        d.twin.text.style.display = under && under.y < down && under.y + under.h > up ? '' : 'none'
        for (const [a, v] of [['x', under?.x ?? 0], ['y', under?.y ?? 0], ['width', Math.max(0, under?.w ?? 0)], ['height', Math.max(0, under?.h ?? 0)]] as const) d.twin.rect.setAttribute(a, n2(v))
      }
    }
  }
  private attributes(d: Drawn, m: Mark) {
    const set = (name: string, value: string) => {
      if (d.last.get(name) === value) return
      d.last.set(name, value)
      d.el.setAttribute(name, value)
    }
    const o = m.o ?? 1
    set('opacity', o >= 0.999 ? '1' : o.toFixed(3))
    if (m.hit) set('data-hit', m.hit)
    const blend = (m as unknown as { blend?: [Paint, Paint, number] }).blend
    const style = (name: 'fill' | 'stroke', p: Paint | undefined) => {
      const job: Job = m.k === 'text' ? 'text' : name
      let v = ink(p, this.prefix, job)
      if (m.k === 'text' && m.f === 'd' && m.s >= BIG && (p === 'white' || p === 'rose')) v = `url(#${this.prefix}${p === 'rose' ? 'alarm' : 'figure'})`
      else if (name === 'fill' && blend) {
        const [a, b, t] = blend
        v = PATTERN.has(a) || PATTERN.has(b) || a === 'none' || b === 'none'
          ? ink(t < 0.5 ? a : b, this.prefix, job)
          : `color-mix(in oklab, ${colour(b, job)} ${(t * 100).toFixed(1)}%, ${colour(a, job)})`
      }
      if (d.last.get(name) === v) return
      d.last.set(name, v)
      d.el.style.setProperty(name, v)
    }
    if (m.k === 'text') {
      set('x', n2(m.x)); set('y', n2(m.y)); set('text-anchor', m.a ?? 'start')
      set('class', `${m.f === 'd' ? 'd' : 's'}${m.tab ? ' tab' : ''}`)
      const look = `font-size:${n2(m.s)}px;font-weight:${m.wt ?? (m.f === 'd' ? 750 : 500)};letter-spacing:${m.ls ?? (m.f === 'd' ? -0.022 : 0)}em`
      if (d.last.get('style') !== look) { set('style', look); d.last.delete('fill') }
      style('fill', m.fill ?? 'white')
      return
    }
    if (m.k === 'rect') { set('x', n2(m.x)); set('y', n2(m.y)); set('width', n2(Math.max(0, m.w))); set('height', n2(Math.max(0, m.h))) }
    else if (m.k === 'line') { set('x1', n2(m.x1)); set('y1', n2(m.y1)); set('x2', n2(m.x2)); set('y2', n2(m.y2)) }
    else if (m.k === 'hex') set('d', hexPoints(m.cx, m.cy, Math.max(0, m.r)))
    else set('d', m.pts.reduce((s, v, i) => s + (i % 2 ? ` ${n2(v)}` : `${i ? 'L' : 'M'}${n2(v)}`), '') + (m.closed ? 'Z' : ''))
    if (m.k !== 'line') style('fill', m.fill ?? 'none')
    style('stroke', m.stroke ?? (m.k === 'line' ? 'white' : undefined))
    set('stroke-width', n2(m.sw ?? (m.stroke || m.k === 'line' ? 2 : 0)))
    set('stroke-dasharray', m.dash ?? 'none')
  }
  clear() { for (const d of this.drawn.values()) { d.el.remove(); d.twin?.text.remove(); d.twin?.clip.remove() } this.drawn.clear() }
}

/* ---------- measuring ---------- */
let pen: CanvasRenderingContext2D | null = null
const widths = new Map<string, TextMetrics>()
const FAMILY = { d: '"Funnel Display", "Funnel Sans"', s: '"Funnel Sans", "Funnel Display"' }
function metrics(t: string, f: 'd' | 's', wt: number) {
  const key = `${f}${wt}|${t}`
  let m = widths.get(key)
  if (!m) {
    pen ??= document.createElement('canvas').getContext('2d')!
    pen.font = `${wt} 100px ${FAMILY[f]}`
    m = pen.measureText(t)
    widths.set(key, m)
  }
  return m
}
/** width in px */
export const tw = (t: string, s: number, o: { f?: 'd' | 's'; wt?: number; ls?: number } = {}) => {
  const f = o.f ?? 's', ls = o.ls ?? (f === 'd' ? -0.022 : 0)
  return (metrics(t, f, o.wt ?? (f === 'd' ? 750 : 500)).width / 100 + ls * t.length) * s
}
/** how far the ink rises above and falls below the baseline, in px */
export const inkOf = (t: string, s: number, o: { f?: 'd' | 's'; wt?: number } = {}) => {
  const f = o.f ?? 's', m = metrics(t, f, o.wt ?? (f === 'd' ? 750 : 500))
  return { up: (m.actualBoundingBoxAscent / 100) * s, down: (Math.max(0, m.actualBoundingBoxDescent) / 100) * s }
}
/** largest size, up to max, at which the words fit the width */
export const fit = (t: string, width: number, max: number, o: { f?: 'd' | 's'; wt?: number; ls?: number } = {}) => Math.min(max, width / tw(t, 1, o))
export const forgetMeasures = () => widths.clear()
