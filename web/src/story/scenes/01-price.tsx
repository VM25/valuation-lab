import type { Study } from '../facts'
import { type Frame, tw } from '../engine'
import { cap, day, money, moneyLong, month, word } from '../facts'
import { opening } from '../geometry'
import type { Ctx, Scene } from '../types'

function price(c: Ctx): Frame {
  const g = opening(c), out: Frame = new Map(), s = g.strip
  /* lower field: room for the reason to keep reading */
  const field = c.stacked ? s.y + s.h / 2 : s.y + s.h / 2
  out.set('field', { k: 'rect', x: 0, y: field, w: c.W, h: c.H - field + 2, fill: 'deep', z: 0 })
  out.set('priceLabel', { k: 'text', x: g.label.x, y: g.label.y, s: c.stacked ? 17 : 22, t: 'Price paid', wt: 650, out: [0, 0.2] })
  out.set('priceFigure', { k: 'text', f: 'd', x: g.x, y: g.base, s: g.size, t: g.figure, wt: 760, on: 'purchase' })
  out.set('priceUnit', { k: 'text', f: 'd', x: g.unitX, y: g.unitBase, s: g.unitSize, t: g.unit, wt: 740, out: [0, 0.22] })
  out.set('purchase', { k: 'rect', x: s.x, y: s.y, w: s.w, h: s.h, fill: 'white' })
  return out
}

/** Also measured, unseen, by the last scene so that the ending lands exactly on the opening. */
export const Finding = ({ study }: { study: Study }) => <p className="finding">{cap(word(study.gains))} of the {word(study.deals.length)} buyers stood to gain if their plans worked out. Yet {study.crossed === study.deals.length ? `all ${word(study.crossed)}` : word(study.crossed)} deals exceeded at least one risk limit the study set for shareholders.</p>

export const scene: Scene = {
  id: 'price', chapter: 'Purchase',
  beats: () => [{ id: 'price', travel: 0, hold: 0.3, frame: price, ratio: 0.6 }],
  question: ({ f }) => f.question,
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: v.W * 0.62 },
    who: { x: v.W - v.m - v.W * 0.26, y: v.top + Math.max(24, v.H * 0.036), w: v.W * 0.26, right: true },
    foot: { x: v.m, y: v.bottom - Math.max(14, v.H * 0.025), w: Math.min(980, v.W - 2 * v.m), foot: true },
  }),
  pieces: ({ f, study, open }) => [
    { slot: 'who', node: <p className="who">{f.d.acquirer} <span>buys</span> {f.d.target}<br /><span>Announced {day(f.d.announced)}</span></p> },
    { slot: 'foot', node: <Finding study={study} /> },
    { slot: 'foot', controls: true, node: <button type="button" className="more" onClick={() => open('risk')}>How was risk judged?</button> },
  ],
  describe: ({ f }) => `${f.d.acquirer} paid ${moneyLong(f.price)} for ${f.d.target} in a purchase announced in ${month(f.d.announced)}. A strip stands for the whole price.`,
}
export const stripLabel = (c: Ctx, size: number) => ({ text: money(c.f.price), width: tw(money(c.f.price), size, { f: 'd' }) })
