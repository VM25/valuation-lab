import { type Frame, fit, inkOf, tw } from '../engine'
import { type Facts, money, moneyLong, pct, poss, usedMix } from '../facts'
import { opening } from '../geometry'
import { store, useStory } from '../store'
import type { Ctx, Scene, Words } from '../types'

/* The opening strip comes back. What happens to it depends on what the study could say. */
export type Case = 'above' | 'within' | 'uncertain'
export const caseOf = (f: Facts): Case => (f.verdict === 'undetermined' || f.maximum === null ? 'uncertain' : f.verdict)

/** the returning strip: the opening's left edge, width and height, lowered into this composition */
function stripOf(c: Ctx) {
  const o = opening(c).strip
  /* an estimate above the price needs room to its right: then the whole scale is a little shorter */
  const g = caseOf(c.f) === 'within' ? { ...o, w: Math.min(o.w, (c.W - c.m - 2 - o.x) / (c.f.maximum! / c.f.price)) } : o
  if (c.still) return { x: g.x, w: g.w, h: Math.min(56, g.h * 1.6), y: c.free.y + 230 }
  const head = c.slot('head'), span = c.bottom - c.top
  /* the height the opening strip has on screen, moved down only if the words reach it */
  const y = c.stacked ? Math.max(head.y + head.h + 44, c.top + span * 0.47) : Math.max(head.y + head.h + 150, c.top + span * 0.62)
  /* phones: the strip is as deep as the words under it allow, twice over, because its end drops below it */
  const foot = c.slot('foot'), h = c.stacked && foot.h ? Math.max(Math.min(g.h, 34), Math.min(72, (foot.y - y - 70) / 2.3)) : g.h
  return { x: g.x, w: g.w, h, y }
}

/** geometry of the cut, and of the piece once it has come away */
function cutOf(c: Ctx) {
  const s = stripOf(c), ratio = c.f.maximum! / c.f.price, k = c.W / 1440
  const end = s.x + s.w * ratio
  const dx = c.stacked ? 0 : 40 * k, dy = c.stacked ? s.h + 8 : Math.max(s.h * 0.5, 22 * k)
  return { s, cut: end, dx, dy }
}

function intact(out: Frame, s: { x: number; y: number; w: number; h: number }, split: number | null) {
  const at = split ?? s.x + s.w
  out.set('purchase', { k: 'rect', x: s.x, y: s.y, w: Math.min(s.w, at - s.x), h: s.h, fill: 'white', win: [0.12, 0.42], from: { y: s.y - 30 } })
  if (split !== null) out.set('tip', { k: 'rect', x: split - 0.6, y: s.y, w: s.x + s.w - split + 0.6, h: s.h, fill: 'white', win: [0.12, 0.42], from: { y: s.y - 30 } })
}
/** the opening amount, at the opening's scale, standing on the returning strip */
function amount(c: Ctx, out: Frame, s: { x: number; y: number }) {
  const head = c.slot('head'), above = head.h ? head.y + head.h : c.free.y
  /* the opening's own size comes from the width, so its words do not shrink it here */
  const g = opening({ ...c, slot: () => ({ x: 0, y: c.top, w: 0, h: 0 }) })
  const up = inkOf(g.figure, 1, { f: 'd' }).up, below = c.stacked ? g.unitSize * 1.5 : 22
  const label = c.stacked ? 17 : 22
  const size = Math.min(g.size, (s.y - above - below - label * 2.6) / (up + 0.04)), k = size / g.size
  const unitSize = c.stacked ? Math.max(22, size * 0.4) : g.unitSize * k
  const unitBase = s.y - (c.stacked ? 18 : 22 + inkOf(g.figure, size, { f: 'd' }).down)
  const base = c.stacked ? unitBase - unitSize * 1.12 : unitBase
  out.set('paidLabel', { k: 'text', x: s.x, y: base - up * size - 18, t: 'Price actually paid', s: label, wt: 700, win: [0.5, 0.85] })
  out.set('priceFigure', { k: 'text', f: 'd', x: s.x, y: base, s: size, t: g.figure, wt: 760, win: [0.55, 0.92] })
  out.set('priceUnit', { k: 'text', f: 'd', x: c.stacked ? s.x : s.x + tw(g.figure, size, { f: 'd', wt: 760 }) + 0.14 * size, y: unitBase, s: unitSize, t: g.unit, wt: 740, win: [0.55, 0.92], out: [0, 0.07] })
}
/** and the same amount drawn down into one line above the strip */
function paidLine(c: Ctx, out: Frame, s: { x: number; y: number }) {
  const size = c.stacked ? 15 : 21, y = s.y - 14, name = 'Price actually paid', figure = opening(c).figure
  const fx = s.x + tw(name, size, { wt: 700 }) + tw(' \u00b7 ', size, { wt: 700 }), face = { f: 'd' as const, wt: 760 }
  out.set('paidLabel', { k: 'text', x: s.x, y, t: name, s: size, wt: 700, win: [0.36, 0.52] })
  out.set('paidDot', { k: 'text', x: fx - tw('\u00b7 ', size, { wt: 700 }), y, t: '\u00b7', s: size, wt: 700, win: [0.52, 0.62] })
  out.set('priceFigure', { k: 'text', x: fx, y, s: size * 1.08, t: figure, ...face, win: [0.08, 0.34] })
  out.set('priceShort', { k: 'text', x: fx + tw(figure, size * 1.08, face), y, s: size * 1.08, t: 'm', ...face, win: [0.36, 0.52] })
}
function ground(c: Ctx, out: Frame, y: number) {
  out.set('field', { k: 'rect', x: 0, y, w: c.W, h: c.H - y + 2, fill: 'deep', z: 0, win: [0.15, 0.6] })
}

/* the strip as it was paid, before anything happens to it */
function restored(c: Ctx): Frame {
  const out: Frame = new Map(), at = stripOf(c), above = caseOf(c.f) === 'above'
  const s = c.stacked && !c.still ? { ...at, h: Math.max(at.h, Math.min(200, (c.bottom - at.y) * 0.5)) } : at
  ground(c, out, s.y + s.h / 2)
  intact(out, s, above ? cutOf(c).cut : null)
  amount(c, out, s)
  return out
}

function cutFrame(c: Ctx): Frame {
  const out: Frame = new Map(), kind = caseOf(c.f), s = stripOf(c)
  const label = c.stacked ? 14 : 20, face = { f: 'd' as const, wt: 775 }
  ground(c, out, s.y + s.h / 2)
  paidLine(c, out, s)
  const head = c.slot('head'), above = head.h ? head.y + head.h : c.free.y

  if (kind === 'uncertain') {
    intact(out, s, null)
    const text = 'Uncertain'
    /* the large word stands above the strip at every size: the words below take the room under it */
    const size = Math.max(30, Math.min(fit(text, c.stacked ? c.W - 2 * c.m : c.W * 0.55, c.stacked ? 110 : 280, face), (s.y - above - (c.stacked ? 46 : 60)) / 1.02))
    out.set('uncertain', { k: 'text', x: s.x + s.w, y: s.y - (c.stacked ? 36 : 50), t: text, s: size, ...face, a: 'end', win: [0.55, 0.9], out: [0, 0.3] })
    return out
  }

  const end = s.x + s.w
  if (kind === 'within') {
    const to = s.x + (s.w * c.f.maximum!) / c.f.price, gapText = money(-c.f.gap!, 0)
    intact(out, s, null)
    /* the room above the price, drawn as an outline that the strip does not fill */
    out.set('extension', { k: 'rect', x: end, y: s.y, w: Math.max(3, to - end), h: s.h, fill: 'none', stroke: 'ice', sw: 3, from: { w: 0 }, win: [0.25, 0.6] })
    const right = Math.min(c.W - c.m, to), by = s.y - 22
    out.set('bracket', { k: 'poly', pts: [end, by + 10, end, by, to, by, to, by + 10], fill: 'none', stroke: 'white', sw: 2, win: [0.5, 0.75] })
    const room = (by - above - (c.stacked ? 20 : 40) - label * 2.4) / 0.8
    const size = Math.max(30, Math.min(c.stacked ? 110 : 270, fit(gapText, c.W * 0.46, 300, face), room))
    out.set('gapFigure', { k: 'text', x: right, y: by - label * 2.1, t: gapText, s: size, a: 'end', ...face, win: [0.62, 0.92], out: [0, 0.3] })
    out.set('gapName', { k: 'text', x: right, y: by - 14, t: 'more, within the limits', s: label, wt: 700, a: 'end', win: [0.66, 0.94] })
    out.set('maxName', { k: 'text', x: right, y: s.y + s.h + label + 14, t: `Estimated maximum about ${money(c.f.maximum!, 0)}`, s: label, wt: 700, a: 'end', fill: 'ice', win: [0.55, 0.85] })
    return out
  }

  const g = cutOf(c), cut = g.cut, gapText = money(c.f.gap!, 0)
  out.set('purchase', { k: 'rect', x: s.x, y: s.y, w: cut - s.x, h: s.h, fill: 'white' })
  /* the end comes away: right and down on wide screens, straight down on a phone */
  out.set('tip', { k: 'rect', x: cut + g.dx, y: s.y + g.dy, w: end - cut, h: s.h, fill: 'loss', win: [0.46, 0.76], linear: true })
  const maxText = `Estimated maximum about ${money(c.f.maximum!, 0)}`
  /* the difference stands over the place it was cut from, at every size */
  const by = s.y - (c.stacked ? 22 : 24)
  out.set('cut', { k: 'line', x1: cut, y1: by - 6, x2: cut, y2: s.y + s.h + label + 16, stroke: 'white', sw: 3, from: { y2: by - 6 }, win: [0.08, 0.42] })
  /* the bracket spans the two edges that matter: the cut and the original end */
  out.set('bracket', { k: 'poly', pts: [cut, by + 10, cut, by, end, by, end, by + 10], fill: 'none', stroke: 'white', sw: 2, win: [0.66, 0.84] })
  const mw = tw(maxText, label, { wt: 700 })
  out.set('maxName', { k: 'text', x: Math.max(c.m + mw, cut - 12), y: s.y + s.h + label + 10, t: maxText, s: label, wt: 700, a: 'end', win: [0.36, 0.56] })
  const room = (by - above - (c.stacked ? 30 : 44)) / (inkOf(gapText, 1, face).up + 0.04)
  const size = Math.max(30, Math.min(fit(gapText, c.stacked ? c.W - 2 * c.m : c.W * 0.54, c.stacked ? 150 : 340, face), room))
  out.set('gapFigure', { k: 'text', fill: 'rose', x: end, y: by - (c.stacked ? 14 : 20), t: gapText, s: size, a: 'end', ...face, win: [0.74, 0.96], out: [0, 0.3] })
  return out
}

/* ---------- words ---------- */
/** false where the original split reaches the same figure, to the whole million */
const mixMatters = (f: Facts) => f.ownMaximum === null || money(f.ownMaximum, 0) !== money(f.maximum!, 0)
export function answerWords(f: Facts) {
  const kind = caseOf(f)
  if (kind === 'uncertain')
    return f.estimatedQuote
      ? `The study could not say how ${money(f.price)} compares with the most ${f.buyer} could afford under its limits.`
      : `The study could not settle a maximum price for this purchase under its limits.`
  const how = mixMatters(f) ? ' with a different financing mix' : ''
  return `Under the study\u2019s limits, ${f.buyer} could have paid about ${moneyLong(f.maximum!, 0)}${how}.`
}
export const setupWords = (f: Facts) =>
  `This is what ${f.buyer} paid for ${f.d.target}. Next, the study\u2019s estimate of the most it could afford to pay under its risk limits.`
export function afterWords(f: Facts) {
  const kind = caseOf(f)
  if (kind === 'above') return `${f.buyer} paid about ${moneyLong(f.gap!, 0)} more than that estimate. The ${money(f.gap!, 0)} is the difference between two prices. It does not measure money lost.`
  if (kind === 'within') return `${f.buyer} paid about ${moneyLong(-f.gap!, 0)} less than that estimate. The outline shows the difference. It is not a price the seller was offered.`
  return f.estimatedQuote
    ? `Some of the price could be paid in new shares, and ${poss(f.buyer)} share price before the announcement had to be estimated. A different estimate could change the answer, so no cut is drawn.`
    : 'The estimate sits too close to the price paid to call.'
}
function More({ f, open, go }: Words) {
  const s = useStory()
  const kind = caseOf(f)
  const mix = f.maximumMix
  const tested = s.tested && f.rows ? f.rows[s.price]! : null
  return (
    <>
      {kind !== 'uncertain' && mix && (
        <p className="note">The estimate uses {usedMix(mix)}.{f.ownMaximum === null ? '' : mixMatters(f) ? ` With the original mix it is about ${money(f.ownMaximum, 0)}.` : ' The original mix gives about the same figure.'}</p>
      )}
      <div className="acts">
        <button type="button" className="more" onClick={() => open('maximum')}>{kind === 'uncertain' ? 'Why is it uncertain?' : `How was ${money(f.maximum!, 0)} found?`}</button>
        {tested && <button type="button" className="more" onClick={() => { store.set({ peek: null }, { ms: 0 }); go('price-test') }}>Return to my test at {money(tested.price, tested.multiple === 1 ? 1 : 0)}</button>}
      </div>
    </>
  )
}

export const scene: Scene = {
  id: 'maximum', chapter: 'Price',
  beats: () => [
    { id: 'maximum-1', travel: 0.9, hold: 0.25, frame: restored, ratio: 0.8 },
    { id: 'maximum-2', travel: 1, hold: 0.7, frame: cutFrame, ratio: 1.05 },
  ],
  question: () => 'What was the estimated maximum price?',
  small: true,
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: Math.min(820, v.W * 0.6) },
    foot: { x: v.m, y: v.bottom - Math.max(16, v.H * 0.03), w: Math.min(520, v.W * 0.38), foot: true },
  }),
  pieces: (w) => [
    { slot: 'head', beats: ['maximum-1'], group: 'say', node: <p>{setupWords(w.f)}</p> },
    { slot: 'head', beats: ['maximum-2'], group: 'say', node: <p>{answerWords(w.f)}</p> },
    { slot: 'foot', beats: ['maximum-2'], node: <p className="after-cut">{afterWords(w.f)}</p> },
    { slot: 'foot', beats: ['maximum-2'], controls: true, node: <More {...w} /> },
  ],
  describe: ({ f }) => {
    const kind = caseOf(f)
    if (kind === 'uncertain') return `A strip stands for the price paid, ${money(f.price)}. It is left whole: the estimate is uncertain.`
    if (kind === 'within') return `A strip stands for the price paid, ${money(f.price)}. An outline extends it to the estimated maximum of about ${money(f.maximum!, 0)}.`
    return `A strip stands for the price paid, ${money(f.price)}. It is cut at the estimated maximum of about ${money(f.maximum!, 0)} and the end, ${pct((f.gap! / f.price) * 100)} of the price, comes away.`
  },
}
