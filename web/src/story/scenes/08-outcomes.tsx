import { type Frame, fit, inkOf, tw } from '../engine'
import { type Facts, nil0, pct, poss, signed } from '../facts'
import { store } from '../store'
import type { Ctx, Scene } from '../types'
import { plan07, seamMarks } from './07-plan'

/* Twenty tracks from the same zero as the plan, worst at the top. The seam and the plan line keep the
   x they had in scene 07: both come from plan07, which reads the window and the deal only. */
export function rowBox(c: Ctx) {
  const g = plan07(c)
  const top = g.seamTop + (c.stacked ? 26 : 62), bottom = g.box.y + g.box.h - (c.stacked ? 24 : 30)
  return { ...g, top, bottom, h: (bottom - top) / 20 }
}
const paintOf = (v: number) => (v < 0 && !nil0(v) ? 'loss' : 'pale')

function frame(c: Ctx): Frame {
  const out: Frame = new Map(), g = rowBox(c), { plot, px, top, bottom, h, gain } = g, z = plot.zero, groups = c.f.groups
  const dir = gain ? 1 : -1, label = c.stacked ? 13 : 17, thick = Math.max(6, h * (c.stacked ? 0.66 : 0.64))
  seamMarks(c, out)
  out.set('planLine', { k: 'line', x1: px, y1: top - 8, x2: px, y2: bottom + 2, stroke: 'white', sw: c.stacked ? 2.5 : 3, z: 5 })
  out.set('band', { k: 'rect', x: px - 2, y: top - 8, w: 4, h: bottom - top + 10, fill: 'white', z: 2, win: [0.05, 0.6] })

  const chosen = c.s.outcome
  groups.forEach((v, i) => {
    const y = top + i * h + (h - thick) / 2, end = plot.x(v), w = Math.max(2, Math.abs(end - z))
    const x = v < 0 ? z - w : z, a = 0.1 + i * 0.022
    out.set(`row${i + 1}`, { k: 'rect', x, y, w, h: thick, fill: paintOf(v), from: { x: z, w: 0 }, win: [a, a + 0.38], out: [0, 0.35], o: chosen && chosen !== i ? 0.5 : 1, hit: `row-${i}`, stroke: chosen === i ? 'white' : undefined, sw: chosen === i ? 2 : undefined })
    out.set(`track${i + 1}`, { k: 'rect', x: plot.left, y: y + thick / 2 - 0.5, w: plot.right - plot.left, h: 1, fill: 'grid', z: 1, o: 0.55, win: [a, a + 0.3], hit: `row-${i}` })
  })
  /* the two ends of the field are read directly, and so is a row the visitor has chosen */
  const value = (i: number, name: string) => {
    const v = groups[i]!, y = top + i * h + h / 2 + label * 0.36, end = plot.x(v)
    out.set(name, { k: 'text', x: v < 0 ? end - 7 : end + 7, y, t: signed(v), s: label, wt: 750, a: v < 0 ? 'end' : 'start', tab: true, win: [0.72, 0.96] })
  }
  value(0, 'worstValue'); value(19, 'bestValue')
  if (chosen && chosen !== 19) value(chosen, 'chosenValue')
  /* beside its own row where it fits, otherwise past the plan line */
  const worstEnd = Math.max(z, plot.x(groups[0]!)), worstFits = px < worstEnd || (groups[1]! < 0 && worstEnd + 20 + tw('Worst 5%', label, { wt: 600 }) < px)
  out.set('worstName', { k: 'text', x: (worstFits ? worstEnd : Math.max(worstEnd, px)) + 10, y: top + h / 2 + label * 0.36, t: 'Worst 5%', s: label, wt: 600, fill: 'pale', win: [0.72, 0.96] })
  out.set('bestName', { k: 'text', x: Math.min(z, px, plot.x(groups[19]!)) - 10, y: top + 19 * h + h / 2 + label * 0.36, t: 'Best 5%', s: label, wt: 600, fill: 'pale', a: 'end', win: [0.72, 0.96] })

  const onPlan = `On plan ${signed(c.f.plan)}`
  const planDir = (dir > 0 ? px + 10 + tw(onPlan, label, { wt: 700 }) <= c.W - c.m : px - 10 - tw(onPlan, label, { wt: 700 }) >= c.m) ? dir : -dir
  out.set('planName', { k: 'text', x: px + planDir * 10, y: top - 10, t: onPlan, s: label, wt: 700, a: planDir > 0 ? 'start' : 'end', win: [0.5, 0.7] })
  const without = 'Without the deal', zw = tw(without, label, { wt: 650 })
  const zd = (gain ? z + 8 + zw <= c.W - c.m : z - 8 - zw >= c.m) ? dir : -dir
  /* a name of its own: sliding the earlier label down would take it behind the rows */
  out.set('zeroFoot', { k: 'text', x: z + zd * 8, y: bottom + label + 5, t: without, s: label, wt: 650, fill: 'pale', a: zd > 0 ? 'start' : 'end', win: [0.66, 0.92] })

  /* the probability is read from the record, never counted from the bars */
  const chance = pct(c.f.loss), face = { f: 'd' as const, wt: 770 }, up = inkOf(chance, 1, face).up, name = 'Chance of losing value'
  if (c.stacked) {
    const ns = 15, two = tw('losing value', ns, { wt: 700 })
    const size = Math.min((g.lane - 18) / up, fit(chance, c.W - 2 * c.m - two - 14, 130, face))
    const total = tw(chance, size, face) + 14 + two, x = c.W - c.m - total, base = g.seamTop - 14
    out.set('chance', { k: 'text', fill: 'rose', x, y: base, t: chance, s: size, ...face, win: [0.66, 0.95] })
    out.set('chanceName1', { k: 'text', x: x + total - two, y: base - ns * 1.25, t: 'Chance of', s: ns, wt: 700, win: [0.66, 0.95] })
    out.set('chanceName2', { k: 'text', x: x + total - two, y: base, t: 'losing value', s: ns, wt: 700, win: [0.66, 0.95] })
  } else {
    const head = c.slot('head'), room = c.W - c.m - (head.x + head.w) - 30
    const ns = Math.max(18, Math.min(26, c.W * 0.017)), base = g.seamTop - 20 - ns * 1.6
    const size = Math.min(fit(chance, room, 250, face), (base - c.top - 22) / up)
    out.set('chance', { k: 'text', fill: 'rose', x: c.W - c.m, y: base, t: chance, s: size, a: 'end', ...face, win: [0.66, 0.95] })
    out.set('chanceName1', { k: 'text', x: c.W - c.m, y: base + ns * 1.55, t: name, s: ns, wt: 700, a: 'end', win: [0.66, 0.95] })
  }
  return out
}

export function groupSentence(f: Facts, i: number) {
  const v = f.groups[i]!, which = i === 0 ? 'In the worst 5% of outcomes' : i === 19 ? 'In the best 5% of outcomes' : `In group ${i + 1} of 20, counted from the worst`
  if (nil0(v)) return `${which}, shareholders would neither gain nor lose on average.`
  return `${which}, shareholders would ${v > 0 ? 'gain' : 'lose'} ${pct(Math.abs(v))} on average.`
}
export const chanceSentence = (f: Facts) =>
  f.plan > 0 && !nil0(f.plan)
    ? `${f.buyer} could gain on plan and still face a ${pct(f.loss)} chance of losing value.`
    : `On plan the deal already lost value for ${poss(f.buyer)} shareholders. The chance of losing value was ${pct(f.loss)}.`

export const scene: Scene = {
  id: 'outcomes', chapter: 'Risk',
  beats: () => [{ id: 'outcomes', travel: 1.05, hold: 0.6, frame, ratio: 1 }],
  question: () => 'How could the deal go wrong?',
  place: (v) => ({ head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: v.W * 0.54 } }),
  pieces: ({ f, s, open }) => [
    { slot: 'head', node: <p>{chanceSentence(f)}</p> },
    { slot: 'head', node: <p className="note">Each bar averages 5% of possible outcomes, worst at the top. {groupSentence(f, s.outcome)}</p> },
    { slot: 'foot', controls: true, node: <button type="button" className="more" onClick={() => open('outcomes', String(s.outcome))}>See all outcomes</button> },
  ],
  onHit: (value) => { const i = Number(value.replace('row-', '')); if (value.startsWith('row-')) store.set({ outcome: i }, { ms: 240 }) },
  describe: ({ f }) => `Twenty horizontal bars, each the average change in shareholder value for one twentieth of the possible outcomes, from ${signed(f.groups[0]!)} to ${signed(f.groups[19]!)}. The plan was ${signed(f.plan)}. Chance of losing value ${pct(f.loss)}.`,
}
