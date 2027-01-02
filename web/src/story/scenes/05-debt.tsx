import { type Frame, inkOf, tw } from '../engine'
import { type Facts, cap, money, nil0, word } from '../facts'
import { store } from '../store'
import { SYMBOL_NAME, symbol } from '../symbols'
import type { Ctx, Scene } from '../types'
import { brief, field, words, years } from './a-lib'
import './a.css'

/* One zero surface. Debt stands on it, net cash hangs under it, and one line dives through. */
const sign = (v: number) => (nil0(v) ? 0 : v > 0 ? 1 : -1)
const held = (v: number) => (sign(v) === 0 ? 'no net debt' : `${brief(v)} ${v > 0 ? 'net debt' : 'net cash'}`)
const N = ['one', 'two', 'three', 'four', 'five']

/** What the line does, and the year that says it. */
export function story(f: Facts) {
  const v = f.netDebt, signs = v.map(sign)
  const first = signs.findIndex((s, i) => i > 0 && s !== signs[0] && s !== 0)
  if (first < 0) {
    return signs[0]! > 0
      ? { at: 4, big: 'Year 5', small: 'still more debt than cash', say: `The plan still showed more debt than cash in year five.` }
      : { at: 0, big: 'All five years', small: 'more cash than debt', say: `The plan showed more cash than debt in all five years.` }
  }
  const toCash = signs[first]! < 0
  const again = signs.findIndex((s, i) => i > first && s === signs[0])
  const what = toCash ? 'more cash than debt' : 'more debt than cash'
  return {
    at: first, big: `Year ${first + 1}`, small: what,
    say: again < 0 ? `The plan showed ${what} by year ${word(first + 1)}.` : `The plan showed ${what} in year ${word(first + 1)}, then changed again in year ${word(again + 1)}.`,
  }
}
const caveat = (f: Facts) =>
  f.sources.debt < 0.05 ? `The plan included no new borrowing. The debt and cash shown already existed.`
  : f.netDebt.some((v) => v < 0) ? 'Net cash does not mean every loan was repaid.' : ''

function geometry(c: Ctx) {
  const g = years(c), { f } = c, st = story(f), { lab, box } = g
  const all = c.s.alone ? [...f.netDebt, ...f.aloneDebt] : f.netDebt
  const top = box.y + lab * 2.4
  const bigW1 = tw(st.big, 1, { f: 'd', wt: 760 }), bigUp1 = inkOf(st.big, 1, { f: 'd' }).up
  const smallSize = c.stacked ? lab * 1.15 : Math.max(20, Math.min(34, c.H * 0.034))
  const big = Math.max(34, Math.min(c.stacked ? 62 : 180, c.H * 0.17, box.w * (c.stacked ? 0.6 : 0.42) / bigW1, (g.floor - top) * 0.3))
  const heroW = Math.max(big * bigW1, tw(st.small, smallSize, { wt: 650 }))
  const right = box.x + box.w
  const labelEnd = (i: number) => g.x(i) + 18 + tw(brief(f.netDebt[i]!), lab, { wt: 700 })
  /* start at the crossing post, clear of the figure on the post before it, and stay on the page */
  const clear = st.at > 0 && f.netDebt[st.at - 1]! > 0 ? Math.max(g.x(st.at), labelEnd(st.at - 1)) : g.x(st.at)
  const heroX = clear + heroW > right ? right - heroW : clear
  const heroH = big * bigUp1 + smallSize * 1.4 + 6
  const lift = Math.max(c.stacked ? lab * 1.4 : 24, lab + 10)
  /* anything in debt that reaches under the words sends them to the top of the drawing instead */
  const under = f.netDebt.flatMap((v, i) => {
    const out: number[] = []
    if (v > 0 && labelEnd(i) > heroX && g.x(i) < heroX + heroW) out.push(v)
    const next = f.netDebt[i + 1]
    if (next !== undefined && g.x(i) < heroX && g.x(i + 1) > heroX) {
      const t = (heroX - g.x(i)) / g.col, at = v + (next - v) * t
      if (at > 0) out.push(at)
    }
    return out
  })
  const high = under.length > 0
  const above = (k: number) => Math.max(lab * 2, ...all.map((v) => (v > 0 ? v * k + lab + 14 : 0)), high ? 0 : heroH + lift + 4, ...under.map((v) => v * k + lab + 20 + heroH))
  const below = (k: number) => Math.max(lab * 2.4, ...all.map((v) => (v < 0 ? -v * k + lab * (c.stacked ? 2.2 : 1) + 14 : 0)))
  let lo = 0, hi = 1e4
  for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2; if (above(k) + below(k) <= g.floor - top) lo = k; else hi = k }
  const zero = top + above(lo) + Math.max(0, g.floor - top - above(lo) - below(lo)) * 0.5
  const subY = high ? top + heroH - 4 : zero - lift
  return { ...g, st, big, smallSize, heroX, subY, zero, y: (v: number) => zero - v * lo }
}

function frame(c: Ctx): Frame {
  const out: Frame = new Map(), g = geometry(c), { f, m, W } = c, { lab, x, y, zero, st } = g
  out.set('field', { ...field(c, zero), win: [0.1, 0.45] })
  out.set('zero', { k: 'line', x1: 0, y1: zero, x2: W, y2: zero, stroke: 'white', sw: 2, z: 4, from: { x2: 0 }, win: [0.34, 0.6] })
  out.set('axisDebt', words(m, zero - 12, lab, 'Net debt', { wt: 700, win: [0.6, 0.85] }))
  out.set('axisCash', words(m, zero + lab + 10, lab, 'Net cash', { wt: 700, win: [0.6, 0.85] }))
  const pick = c.s.year
  f.netDebt.forEach((v, i) => {
    const px = x(i), py = y(v), on = pick === i
    out.set(`year${i + 1}`, { k: 'line', x1: px, y1: zero, x2: px, y2: py, stroke: on ? 'white' : 'pale', sw: on ? 6 : 2, from: { y2: zero }, win: [0.46 + i * 0.05, 0.66 + i * 0.05] })
    out.set(`yearL${i + 1}`, words(px, g.yearY, lab, `Year ${i + 1}`, { a: 'middle', wt: on ? 800 : 550, win: [0.58, 0.86] }))
    const up = v > 0, crossed = i === st.at && i > 0 && v < 0
    if (crossed && c.stacked) out.set('netCash', words(px - 8, py + lab * 2.2 + 6, lab, 'net cash', { a: 'end', wt: 700, win: [0.8, 0.96] }))
    out.set(`debtV${i + 1}`, words(px + (up ? 8 : -8), up ? py - 9 : py + lab + 6, lab * (on ? 1.15 : 1), /* the figure at the crossing says what it is; columns too narrow for decimals drop them */
      crossed && !c.stacked ? `${brief(v)} net cash` : g.col < 64 && Math.abs(v) >= 100 ? money(Math.abs(v), 0) : brief(v), { a: up ? 'start' : 'end', wt: 700, win: [0.74 + i * 0.03, 0.9 + i * 0.02] }))
    if (i) out.set(`path${i}`, { k: 'line', x1: x(i - 1), y1: y(f.netDebt[i - 1]!), x2: px, y2: py, stroke: 'white', sw: c.stacked ? 4 : 6, z: 6, from: { x2: x(i - 1), y2: y(f.netDebt[i - 1]!) }, win: [0.56 + i * 0.07, 0.65 + i * 0.07] })
  })
  if (pick !== null) out.set('pickRule', { k: 'line', x1: x(pick) - lab * 1.6, y1: g.yearY + 7, x2: x(pick) + lab * 1.6, y2: g.yearY + 7, stroke: 'white', sw: 3 })
  if (c.s.alone) {
    f.aloneDebt.forEach((v, i) => {
      if (i) out.set(`alone${i}`, { k: 'line', x1: x(i - 1), y1: y(f.aloneDebt[i - 1]!), x2: x(i), y2: y(v), stroke: 'pale', sw: 2, dash: '7 6', z: 4 })
    })
    /* wide screens name the path at its end, narrow ones in the words below */
    if (!c.stacked) {
      const ex = x(4) + 10, ey = y(f.aloneDebt[4]!)
      out.set('aloneName', words(ex, ey, lab, f.buyer, { wt: 600, fill: 'pale' }))
      out.set('aloneName2', words(ex, ey + lab * 1.15, lab, 'alone', { wt: 600, fill: 'pale' }))
    }
  }
  /* the crossing, said large, beside the post where it happens */
  const { subY } = g
  out.set('heroSmall', words(g.heroX, subY, g.smallSize, st.small, { wt: 650, win: [0.82, 0.98] }))
  out.set('heroBig', words(g.heroX, subY - g.smallSize * 1.25 - 2, g.big, st.big, { f: 'd', wt: 760, win: [0.8, 0.98] }))
  /* the borrowing carried in from the sources */
  const topY = g.box.y + lab
  if (f.sources.debt > 0.05) {
    const fig = money(f.sources.debt), s = lab * 1.35, sx = m + lab * 1.5
    out.set(SYMBOL_NAME.debt, { ...symbol('debt', m, topY - s * 0.72, lab * 1.1), win: [0.12, 0.5] })
    out.set('srcFig-debt', words(sx, topY, s, fig, { f: 'd', wt: 760, win: [0.12, 0.5] }))
    out.set('carryTail', words(sx + tw(fig, s, { f: 'd', wt: 760 }) + 7, topY, lab, 'planned borrowing', { wt: 550, win: [0.62, 0.9] }))
  }
  if (c.stacked) out.set('planTag', words(g.box.x + g.box.w, topY, lab, 'Five-year plan', { a: 'end', wt: 700, fill: 'pale', win: [0.6, 0.85] }))
  else {
    /* both belong to the row of years: what the years are, and that they can be pressed */
    out.set('planTag', words(m, g.yearY - lab * 1.35, lab, 'Five-year plan', { wt: 700, fill: 'pale', win: [0.6, 0.85] }))
    out.set('pickHint', words(m, g.yearY, lab, 'Select a year', { wt: 700, win: [0.7, 0.92] }))
  }
  return out
}

const reading = (f: Facts, i: number) => `Year ${i + 1}: combined business, ${held(f.netDebt[i]!)}. ${f.buyer} alone, ${held(f.aloneDebt[i]!)}.`

export const scene: Scene = {
  id: 'debt', chapter: 'Financing',
  beats: () => [{ id: 'debt', travel: 1.1, hold: 0.7, frame, ratio: 0.95 }],
  question: () => 'How would the buyer’s debt change?',
  place: (v) => {
    const y = v.top + Math.max(16, v.H * 0.026)
    return { head: { x: v.m, y, w: v.W * 0.54 }, foot: { x: v.W - v.m - v.W * 0.34, y: y + 6, w: v.W * 0.34, right: true } }
  },
  pieces: ({ f, s, open }) => [
    { slot: 'head', node: <p>{story(f).say} Net debt is debt minus cash.</p> },
    ...(caveat(f) ? [{ slot: 'head', node: <p className="a-note">{caveat(f)}</p> }] : []),
    {
      slot: 'foot', controls: true,
      node: (
        <div className="a-tools">
          <span className="acts">
            <button type="button" className="act" aria-pressed={s.alone} onClick={() => store.set({ alone: !s.alone })}>Compare {f.buyer} alone</button>
            <button type="button" className="more" onClick={() => open('plan5')}>Five-year figures</button>
          </span>
          <p className="a-note a-reading" aria-live="polite">{s.alone ? `Dashed line: ${f.buyer} alone. ` : ''}{s.year === null ? <span className="a-hint">Select a year.</span> : reading(f, s.year)}</p>
        </div>
      ),
    },
  ],
  overlay: (c) => {
    const g = geometry(c)
    return (
      <div className="a-years" role="group" aria-label="Years">
        {N.map((n, i) => (
          <button key={n} type="button" aria-pressed={c.s.year === i} aria-label={`${cap(`year ${n}`)}. ${reading(c.f, i)}`}
            style={{ left: g.x(i) - g.col / 2, top: g.box.y, width: g.col, height: g.box.h }}
            onClick={() => store.set({ year: c.s.year === i ? null : i })} />
        ))}
      </div>
    )
  },
  describe: ({ f }) => `Five-year plan for the combined business, year by year: ${f.netDebt.map((v, i) => `year ${i + 1}, ${held(v)}`).join('; ')}.`,
}
