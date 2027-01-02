import { type Frame, fit, inkOf, tw } from '../engine'
import { nil0, pct, poss, signed } from '../facts'
import { outcomePlot } from '../geometry'
import type { Box, Ctx, Scene } from '../types'
import './b.css'

/* Scenes 07, 08 and the first reading of 09 share one drawing space. It is the same for all three, so zero and the plan stay on the same pixel through all three. */
export function planBox(c: Ctx): Box {
  if (c.still) return { x: c.m, y: c.free.y + 34, w: c.W - 2 * c.m, h: c.free.h - 40 }
  const span = c.bottom - c.top
  if (c.stacked) {
    /* phones: right under the longer of the two scenes' words, the same pixel for both */
    const words = c.low(['plan', 'outcomes']), y = words ? Math.max(c.top + span * 0.2, words + 10) : c.top + span * 0.34
    return { x: c.m, y, w: c.W - 2 * c.m, h: c.bottom - 56 - y }
  }
  /* short windows: the words need the same lines in less height, so the drawing starts lower */
  const head = c.H < 820 ? 0.465 : 0.4
  return { x: c.m, y: c.top + span * head, w: c.W - 2 * c.m, h: span * (1 - head) - 16 }
}
export function plan07(c: Ctx) {
  const box = planBox(c), side = c.stacked ? 54 : Math.max(74, c.W * 0.06)
  const plot = outcomePlot(c.f, box, { left: side, right: side })
  const gain = c.f.plan >= 0, px = plot.x(c.f.plan)
  /* stacked: a lane above the lines holds the large number of each scene, so no line crosses a digit */
  const lane = c.stacked ? box.h * 0.23 : 0
  const seamTop = c.stacked ? box.y + lane : box.y - 26, seamEnd = c.stacked ? box.y + box.h : c.bottom
  return { box, plot, gain, px, seamTop, seamEnd, lane }
}
/** the worse side of zero is the deep plane, the seam is its edge */
export function seamMarks(c: Ctx, out: Frame) {
  const g = plan07(c), z = g.plot.zero
  out.set('field', { k: 'rect', x: 0, y: g.seamTop, w: z, h: c.H - g.seamTop + 2, fill: 'deep', z: 0, win: [0.1, 0.7] })
  out.set('seam', { k: 'line', x1: z, y1: g.seamTop, x2: z, y2: g.seamEnd, stroke: 'pale', sw: 2, z: 5, from: { y2: g.seamTop }, win: [0.34, 0.62] })
}

function frame(c: Ctx): Frame {
  const out: Frame = new Map(), g = plan07(c), { box, plot, gain, px } = g, z = plot.zero, dir = gain ? 1 : -1
  const text = signed(c.f.plan), face = { f: 'd' as const, wt: 770 }, up = inkOf(text, 1, face).up
  const label = c.stacked ? 14 : 19
  seamMarks(c, out)

  let size: number, bandTop: number, bandH: number, nx: number, ny: number
  if (c.stacked) {
    size = Math.min(fit(text, c.W - 2 * c.m, 150, face), (g.lane - 18) / up)
    const w = tw(text, size, face)
    /* the number ends as near the end of the band as the margins allow */
    nx = Math.max(c.m, Math.min(c.W - c.m - w, gain ? px - w : px))
    ny = g.seamTop - 14
    bandH = Math.max(70, Math.min(190, box.h * 0.36))
    bandTop = g.seamTop + Math.max(44, (box.h - g.lane - bandH - 74) * 0.5)
  } else {
    const room = (gain ? c.W - c.m - px : px - c.m) - 30
    size = Math.min(fit(text, room, 380, face), (box.h * 0.55) / up)
    bandH = Math.max(110, up * size)
    bandTop = box.y + Math.max(44, (box.h - bandH - 70) * 0.5)
    nx = gain ? px + 26 : px - 26 - tw(text, size, face)
    ny = bandTop + bandH / 2 + (up * size) / 2
  }
  const foot = bandTop + bandH
  out.set('band', { k: 'rect', x: Math.min(z, px), y: bandTop, w: Math.abs(px - z), h: bandH, fill: gain ? 'ice' : 'loss', from: { x: z, w: 0 }, win: [0.42, 0.8], z: 3 })
  out.set('planLine', { k: 'line', x1: px, y1: bandTop - 34, x2: px, y2: foot + 22, stroke: 'white', sw: 4, win: [0.55, 0.85] })
  /* open bracket: the distance between the two worlds, readable even when it is small */
  out.set('planBracket', { k: 'poly', pts: [z, foot + 8, z, foot + 22, px, foot + 22, px, foot + 8], fill: 'none', stroke: 'pale', sw: 1.5, z: 5, win: [0.62, 0.9], out: [0, 0.2] })
  out.set('planFigure', { k: 'text', x: nx, y: ny, t: text, s: size, ...face, win: [0.62, 0.95], out: [0, 0.22] })
  const onPlan = 'With the deal, on plan', without = 'Without the deal'
  const fits = (t: string, x: number, d: number) => (d > 0 ? x + tw(t, label, { wt: 650 }) <= c.W - c.m : x - tw(t, label, { wt: 650 }) >= c.m)
  const planDir = fits(onPlan, px + dir * 12, dir) ? dir : -dir
  out.set('planName', { k: 'text', x: planDir > 0 ? Math.min(px + 12, c.W - c.m - tw(onPlan, label, { wt: 650 }) - 1) : Math.max(px - 12, c.m + tw(onPlan, label, { wt: 650 }) + 1), y: bandTop - 16, t: onPlan, s: label, wt: 650, a: planDir > 0 ? 'start' : 'end', out: [0.3, 0.5] })
  const zeroDir = fits(without, z + dir * 10, dir) ? dir : -dir
  out.set('zeroName', { k: 'text', x: z + zeroDir * 10, y: foot + 30 + label, t: without, s: label, wt: 650, fill: 'pale', a: zeroDir > 0 ? 'start' : 'end', out: [0, 0.14] })
  return out
}

export const planSentence = (f: Ctx['f']) =>
  nil0(f.plan)
    ? `Even if the forecasts came true, ${poss(f.buyer)} original shareholders would be no better and no worse off than if ${f.buyer} had stayed independent.`
    : `${f.plan > 0 ? 'If' : 'Even if'} the forecasts came true, ${poss(f.buyer)} original shareholders would be ${pct(Math.abs(f.plan))} ${f.plan > 0 ? 'better' : 'worse'} off than if ${f.buyer} had stayed independent.`

export const scene: Scene = {
  id: 'plan', chapter: 'Risk',
  beats: () => [{ id: 'plan', travel: 0.9, hold: 0.55, frame, ratio: 0.9 }],
  question: () => 'How much value was expected?',
  place: (v) => ({ head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: Math.min(900, v.W * 0.62) } }),
  pieces: ({ f, open }) => [
    { slot: 'head', node: <p>{planSentence(f)}</p> },
    { slot: 'foot', controls: true, node: <button type="button" className="more" onClick={() => open('better')}>What does {f.plan < 0 ? 'worse' : 'better'} off mean?</button> },
  ],
  describe: ({ f }) => `A line for what ${f.buyer} would be worth to its original shareholders without the deal. With the deal, and with the forecasts achieved, the change is ${signed(f.plan)}.`,
}
