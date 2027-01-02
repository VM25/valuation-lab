import { type Frame, fit, inkOf, tw } from '../engine'
import { money, moneyLong, pct, pctShort } from '../facts'
import type { Ctx, Scene } from '../types'

/* One outline for the buyer, one solid length for the price, same left edge, same scale. */
function size(c: Ctx): Frame {
  const out: Frame = new Map(), { f, m, W } = c, full = W - 2 * m, part = (full * f.share) / 100
  const head = c.slot('head'), b = c.stacked ? c.free : { x: m, y: head.y + head.h + 40, w: full, h: c.bottom - head.y - head.h - 60 }
  let h = Math.min(c.stacked ? 260 : 190, b.h * (c.stacked ? (c.still ? 0.34 : 0.46) : 0.3)), y = b.y + (c.stacked ? 34 : Math.max(40, b.h * 0.14))
  const share = pctShort(f.share), edge = m + part
  /* a long purchase puts the share over the words in the lower right: it must end above them */
  const words = c.slot('side'), over = !c.stacked && words.h > 0 && (part > full / 2 || part > 380 ? edge - 22 : edge + 22 + tw(share, Math.min(250, fit(share, full - part - 22, 400, { f: 'd' })), { f: 'd' })) > words.x - 24
  /* the share stands beside the edge it measures, on the side with more space */
  const left = part > full / 2 || (!c.stacked && part > 380), side = (left ? part : full - part) - 22
  let s = Math.min(c.stacked ? 150 : 250, (b.y + b.h - y - h) * 0.74, fit(share, side, 400, { f: 'd' }))
  let drop = 34
  if (over && y + h + inkOf(share, s, { f: 'd' }).up + drop > words.y - 14) {
    h = Math.min(h, b.h * 0.22)
    y = b.y + 30
    drop = 24
    s = Math.min(s, (words.y - 14 - y - h - drop) / inkOf(share, 1, { f: 'd' }).up)
  }
  const up = inkOf(share, s, { f: 'd' }).up
  out.set('field', { k: 'rect', x: 0, y: y + h, w: W, h: c.H - y - h + 2, fill: 'deep', z: 0 })
  out.set('buyerOutline', { k: 'rect', x: m, y, w: full, h, stroke: 'pale', sw: 2, fill: 'none', from: { w: part }, win: [0.15, 0.85], out: [0, 0.35] })
  const label = `${f.buyer} on its own`, amount = moneyLong(f.buyerValue, 0)
  out.set('buyerName', { k: 'text', x: m, y: y - 14, s: c.stacked ? 15 : 20, t: label, wt: 600 })
  out.set('buyerValue', { k: 'text', x: W - m, y: y - 14, s: c.stacked ? 15 : 20, t: amount, wt: 600, a: 'end' })
  out.set('purchase', { k: 'rect', x: m, y, w: part, h, fill: 'white' })
  /* the opening amount contracts into its own strip, or beside it when the strip is short */
  const figure = `$${f.price.toLocaleString('en-US', { minimumFractionDigits: 1 })}`, fs = Math.min(c.stacked ? 30 : 60, h * 0.42), fw = tw(`${figure}m`, fs, { f: 'd' })
  const inside = fw + 36 < part, fx = inside ? m + 18 : edge + 18, fy = y + h / 2 + fs * 0.35
  out.set('priceFigure', { k: 'text', f: 'd', x: fx, y: fy, s: fs, t: figure, wt: 760, on: 'purchase' })
  out.set('priceM', { k: 'text', f: 'd', x: fx + tw(figure, fs, { f: 'd', wt: 760 }), y: fy, s: fs, t: 'm', wt: 760, on: 'purchase', win: [0.86, 1], out: [0, 0.1] })
  out.set('edge', { k: 'line', x1: edge, y1: y + h, x2: edge, y2: y + h + up + drop + 10, stroke: 'white', sw: 3, from: { y2: y + h }, win: [0.55, 0.9] })
  out.set('share', { k: 'text', f: 'd', x: left ? edge - 22 : edge + 22, y: y + h + up + drop, s, t: share, a: left ? 'end' : 'start', wt: 760 })
  return out
}

export const scene: Scene = {
  id: 'size', chapter: 'Purchase',
  beats: () => [{ id: 'size', travel: 0.95, hold: 0.5, frame: size, ratio: 0.8 }],
  question: () => 'How large was the acquisition?',
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: v.W * 0.72 },
    side: { x: v.W - v.m - v.W * 0.34, y: v.bottom - v.H * 0.04, w: v.W * 0.34, foot: true },
  }),
  pieces: ({ f, open }) => [
    { slot: 'side', node: <p>{f.d.target} cost <b>{pctShort(f.share)}</b> of what {f.buyer} was estimated to be worth on its own.</p> },
    { slot: 'side', controls: true, node: <button type="button" className="more" onClick={() => open('value')}>How was {f.buyer} valued?</button> },
  ],
  describe: ({ f }) => `Two lengths from the same starting edge. ${f.buyer} on its own, ${money(f.buyerValue, 0)}. The purchase of ${f.d.target}, ${money(f.price)}, which is ${pct(f.share)} of the longer length.`,
}
