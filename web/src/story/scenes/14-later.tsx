/* One expected figure and one reported figure on one scale, which folds into one square among the
   featured company's readings, which then take their place among all of the study's. */
import type { Later } from '../../types'
import { type Frame, fit, inkOf, tw } from '../engine'
import { cap, day, fiscalYear, laterOutcome, type LaterOutcome, MEASURE_NAME, MEASURES, readingText, word } from '../facts'
import type { Facts } from '../facts'
import type { Box, Ctx, Scene, Words } from '../types'
import { reading, READING_NAME, READING_PAINT, wrap } from './c-kit'
import './c.css'

const LOWER: Record<Later['measure'], string> = { revenue: 'Sales', margin: 'EBITDA margin', leverage: 'Net debt to EBITDA', coverage: 'EBITDA to interest' }
/** the reading to teach with: a margin where there is one, otherwise sales, from the first full year */
const example = (f: Facts) => {
  const full = f.later.filter((r) => r.expected !== null && r.reported !== null)
  return full.find((r) => r.measure === 'margin') ?? full.find((r) => r.measure === 'revenue') ?? full[0]
}
const key = (id: string, r: { measure: string; year: number }) => `rd-${id}-${r.measure}-${r.year}`
const colWidth = (W: number, m: number) => Math.min(470, Math.max(300, (W - 2 * m) * 0.31))
const plural = (n: number) => (n === 1 ? 'reading' : 'readings')

function one(c: Ctx): Frame {
  const out: Frame = new Map(), r = example(c.f), { m, W, stacked, f } = c
  const head = c.slot('head'), say = c.slot('say')
  const y0 = stacked ? c.free.y : head.y + head.h + 24, y1 = stacked ? c.free.y + c.free.h : (say.h ? say.y : c.bottom - 150) - 28
  const D: Box = { x: m, y: y0, w: W - 2 * m, h: y1 - y0 }
  if (!r) {
    out.set('none', { k: 'text', x: m, y: D.y + D.h / 2, s: stacked ? 17 : 22, t: 'No full year has both an expected and a reported figure.' })
    return out
  }
  const exp = r.expected!, rep = r.reported!
  const dom = Math.max(exp, rep, 0) * 1.02 || 1, X = (v: number) => m + (Math.max(0, v) / dom) * D.w
  const big = readingText(r.measure, rep), expected = `Expected ${readingText(r.measure, exp)}`
  const es = stacked ? Math.max(17, Math.min(24, D.h * 0.07)) : Math.max(22, Math.min(40, c.H * 0.04))
  const cs = stacked ? 13 : 19
  let bh = Math.max(26, Math.min(stacked ? 60 : 110, (stacked ? D.h : c.H) * (stacked ? 0.15 : 0.11)))
  const cap1 = `${cap(LOWER[r.measure])}, year ended ${day(r.end)}`
  const xr = X(rep), xe = X(exp), bw = Math.max(3, xr - m), unit = tw(big, 1, { f: 'd', wt: 760 })
  /* On wide screens the figure stands as large as it can: over the end of a long bar, beside the question,
     or on from the end of a short bar, short of the expected mark. */
  /* the expected figure's label may stand beside the words below, if it is clear of their column */
  const beside = !stacked && xe - tw(expected, es, { wt: 750 }) / 2 > m + colWidth(W, m) + 32
  const barMax = D.y + D.h - bh + (beside ? 4 : -es - 40)
  const tall = stacked ? 0 : Math.max(0, Math.min(320, (barMax - c.top - 56) / 0.76))
  const over = stacked ? 0 : Math.min(tall, (xr - (m + Math.max(colWidth(W, m), tw(cap1, cs, { wt: 650 })) + 40)) / unit)
  /* after a short bar the caption stands to the right of the figure, so the figure leaves room for both */
  const side = tw(cap1, cs, { wt: 650 }) + 64
  const after = stacked || xe <= xr ? 0 : Math.min(tall, (xe - xr - 90 - side) / unit)
  const place = Math.max(over, after) < 130 ? 'above' : over >= after ? 'over' : 'after'
  const low = stacked ? 0 : Math.max(D.y + 12, Math.min(barMax, Math.max(c.top + 56 + tall * 0.76, c.H * 0.56)))
  let size: number, barY: number, capY: number, numX: number, numY: number, anchor: 'start' | 'end'
  if (place === 'over') {
    size = over; barY = low; capY = barY - 14; numX = xr; numY = barY - 14; anchor = 'end'
  } else if (place === 'after') {
    size = after; barY = low; capY = barY - 14; size = Math.min(size, (barY + bh - head.y - head.h - 16) / 0.76); numX = xr + 90; numY = barY + bh; anchor = 'start'
  } else if (stacked) {
    /* phones: the caption, the word Reported, then the figure and its strip take all the height there is */
    size = Math.max(36, Math.min(fit(big, D.w, 400, { f: 'd', wt: 760 }) * 0.98, (D.h - cs - es * 2 - 30 - 34 - 40) / 0.76, 220))
    const up = inkOf(big, size, { f: 'd', wt: 760 }).up
    capY = D.y + cs
    numY = capY + es + 16 + up + 10; barY = numY + 12; numX = m; anchor = 'start'
    bh = Math.max(26, Math.min(170, D.y + D.h - barY - es - 34))
  } else {
    size = Math.max(36, Math.min(fit(big, D.w, 400, { f: 'd', wt: 760 }) * 0.7, (D.h - bh - cs * 2 - es * 2 - 50) / 0.76, 320))
    const up = inkOf(big, size, { f: 'd', wt: 760 }).up, total = cs * 2.4 + up + 18 + bh + es + 34
    const top = D.y + Math.max(0, (D.h - total) * 0.5)
    capY = top + cs
    barY = top + cs * 2.4 + up + 18
    const right = xr - m >= size * unit
    numX = right ? xr : m; numY = barY - 18; anchor = right ? 'end' : 'start'
  }
  const up = inkOf(big, size, { f: 'd', wt: 760 }).up
  out.set('field', { k: 'rect', x: 0, y: barY + bh / 2, w: W, h: c.H - barY - bh / 2 + 2, fill: 'deep', z: 0, win: [0.06, 0.46] })
  const alongside = place === 'after', textX = alongside ? numX + size * unit + 28 : m
  out.set('l-caption', { k: 'text', x: textX, y: alongside ? numY - 4 : capY, s: cs, t: cap1, fill: 'pale', wt: 650, win: [0.4, 0.58], out: [0, 0.2] })
  /* Reported is set as large and as heavy as Expected: the two words tell fact from forecast */
  const said = { k: 'text' as const, s: es, t: 'Reported', wt: 750, win: [0.85, 1] as [number, number], out: [0, 0.15] as [number, number] }
  if (alongside) out.set('l-reported', { ...said, x: textX, y: numY - cs - 16 })
  else out.set('l-reported', { ...said, x: numX, y: numY - up - 12, a: anchor })
  out.set('l-big', { k: 'text', f: 'd', x: numX, y: numY, s: size, t: big, a: anchor, wt: 760, win: [0.86, 1], out: [0, 0.2] })
  out.set(key(f.d.id, r), { k: 'poly', pts: reading('inside', m, barY, bw, bh), closed: true, fill: 'white', from: { pts: reading('inside', m, barY, 0, bh) as unknown as number }, win: [0.46, 0.88] })
  out.set('l-zero', { k: 'line', x1: m, y1: barY - 8, x2: m, y2: barY + bh + 8, stroke: 'pale', sw: 2, win: [0.32, 0.46], out: [0, 0.2] })
  out.set('l-track', { k: 'line', x1: m, y1: barY + bh + 8, x2: m + D.w, y2: barY + bh + 8, stroke: 'grid', sw: 1, from: { x2: m }, win: [0.3, 0.5], out: [0, 0.2] })
  /* the expected position: a cut across the reported bar where it passes it, and a mark below */
  if (xe < xr) out.set('l-cut', { k: 'line', x1: xe, y1: barY, x2: xe, y2: barY + bh, stroke: 'deep', sw: 4, win: [0.93, 1], out: [0, 0.1] })
  out.set('l-tick', { k: 'line', x1: xe, y1: xe < xr ? barY + bh : barY - 6, x2: xe, y2: barY + bh + 26, stroke: 'ice', sw: 4, win: [0.36, 0.5], out: [0, 0.2] })
  const ew = tw(expected, es, { wt: 700 }), a = xe + ew / 2 > W - m ? 'end' : xe - ew / 2 < m ? 'start' : 'middle'
  out.set('l-expected', { k: 'text', x: a === 'end' ? Math.min(W - m, xe + 2) : a === 'start' ? Math.max(m, xe - 2) : xe, y: barY + bh + 32 + es, s: es, t: expected, a, fill: 'ice', wt: 700, win: [0.38, 0.54], out: [0, 0.2] })
  return out
}

/** key of the four shapes, laid in one line or two columns */
function legend(out: Frame, c: Ctx, x: number, y: number, w: number) {
  const kinds: LaterOutcome[] = ['inside', 'higher', 'lower', ...(c.study.later.some((r) => r.reported === null || r.expected === null) ? ['missing' as const] : [])]
  const s = c.stacked ? 12.5 : 15, sq = s + 2, widths = kinds.map((k) => sq + 8 + tw(READING_NAME[k], s, { wt: 600 }))
  const oneLine = widths.reduce((a, b) => a + b + 22, -22) <= w
  let px = x
  kinds.forEach((k, i) => {
    const kx = oneLine ? px : x + (i % 2) * (w / 2), ky = oneLine ? y : y + Math.floor(i / 2) * (s + 10)
    px += widths[i]! + 22
    out.set(`key-${k}`, { k: 'poly', pts: reading(k, kx, ky - sq + 2, sq), closed: true, ...READING_PAINT[k], sw: 1.5, win: [0.66, 0.9] })
    out.set(`keyt-${k}`, { k: 'text', x: kx + sq + 8, y: ky, s, t: READING_NAME[k], wt: 600, fill: 'pale', win: [0.66, 0.9] })
  })
  return oneLine ? s + 6 : Math.ceil(kinds.length / 2) * (s + 10)
}

/** words on the left on wide screens: question above, sentence below, a large count between them */
function areas(c: Ctx) {
  const col = colWidth(c.W, c.m), head = c.slot('head'), say = c.slot('say')
  if (c.stacked) return { D: c.free, left: c.free, col: c.free.w }
  const x = c.m + col + 52
  const y0 = head.y + head.h + 20, y1 = (say.h ? say.y : c.bottom - 140) - 20
  return { D: { x, y: c.top + 24, w: c.W - c.m - x, h: c.bottom - c.top - 44 } as Box, left: { x: c.m, y: y0, w: col, h: y1 - y0 } as Box, col }
}

function count(out: Frame, name: string, t: string, x: number, y: number, width: number, height: number, max: number, win: [number, number]) {
  const s = Math.min(max, fit(t, width, 400, { f: 'd', wt: 770 }), height / 0.76)
  out.set(name, { k: 'text', f: 'd', x, y: y + inkOf(t, s, { f: 'd', wt: 770 }).up, s, t, wt: 770, win, out: [0, 0.2] })
  return s * 0.76
}

function two(c: Ctx): Frame {
  const out: Frame = new Map(), { f, stacked, m } = c, { D, left } = areas(c)
  const rows = f.later
  if (!rows.length) {
    out.set('none', { k: 'text', x: D.x, y: D.y + 40, s: stacked ? 17 : 22, t: 'No full-year readings are available.' })
    return out
  }
  const measures = MEASURES.filter((x) => rows.some((r) => r.measure === x)), years = [...new Set(rows.map((r) => r.year))].sort()
  const inside = `${f.laterInside} of ${rows.length}`
  let top = D.y
  if (stacked) top += count(out, 'l-six', inside, D.x, D.y + 2, D.w * 0.6, Math.min(76, D.h * 0.14), 100, [0.6, 0.86]) + 16
  else count(out, 'l-six', inside, m, left.y + Math.max(0, (left.h - 190) / 2), left.w, Math.min(190, left.h), 240, [0.6, 0.86])
  const keyH = stacked ? 40 : 34
  legend(out, c, D.x, D.y + D.h - (stacked ? keyH - 16 : 8), D.w)
  const bottom = D.y + D.h - keyH
  const labelW = stacked ? 0 : Math.max(...measures.map((x) => tw(MEASURE_NAME[x], 17, { wt: 700 }))) + 28
  const headH = stacked ? 22 : 40, colW = (D.w - labelW) / years.length
  const rowH = Math.min(stacked ? 128 : 176, (bottom - top - headH) / measures.length)
  const y0 = top + headH + Math.max(0, (bottom - top - headH - rowH * measures.length) / 2)
  /* short phones: no room for two lines under a measure's name, so reported and expected share one */
  const tight = stacked && years.length < 3 && rowH < 62
  const vs = tight ? 13 : stacked ? Math.max(12, Math.min(17, colW * 0.1)) : Math.max(17, Math.min(30, rowH * 0.22, colW * 0.085))
  const es = stacked ? 12 : Math.max(13, Math.min(17, vs * 0.62))
  const labelH = stacked ? 20 : 0
  const textW = Math.max(...rows.map((r) => Math.max(tw(readingText(r.measure, r.reported), vs, { wt: 750 }), tw(`expected ${readingText(r.measure, r.expected)}`, es))))
  /* three years on a phone: the figures go under their square, which can then be large */
  const under = stacked && years.length > 2
  const sq = tight ? Math.max(12, Math.min(20, rowH - labelH - 4)) : Math.max(14, under ? Math.min(46, rowH - labelH - vs - es - 20, colW - 12) : Math.min(stacked ? 56 : 104, rowH - labelH - 12, colW - textW - (stacked ? 10 : 30)))
  years.forEach((y, i) => {
    const end = rows.find((r) => r.year === y)!.end
    out.set(`yr-${y}`, { k: 'text', x: D.x + labelW + colW * i, y: y0 - (stacked ? 8 : 16), s: stacked ? 12.5 : 16, t: tight ? `${fiscalYear(end)}: reported / expected` : stacked || tw(`Year ended ${day(end)}`, 16, { wt: 650 }) > colW - 14 ? `Fiscal ${fiscalYear(end)}` : `Year ended ${day(end)}`, fill: 'pale', wt: 650, win: [0.66, 0.9], out: [0, 0.2] })
  })
  measures.forEach((mm, j) => {
    const ry = y0 + rowH * j
    out.set(`mn-${mm}`, { k: 'text', x: D.x, y: stacked ? ry + 14 : ry + rowH / 2 + 6, s: stacked ? 13 : 17, t: MEASURE_NAME[mm], wt: 700, win: [0.66, 0.9], out: [0, 0.2] })
    out.set(`ml-${j}`, { k: 'line', x1: D.x, y1: ry, x2: D.x + D.w, y2: ry, stroke: 'grid', sw: 1, win: [0.55, 0.75], out: [0, 0.2] })
    years.forEach((y, i) => {
      const r = rows.find((x) => x.measure === mm && x.year === y)
      if (!r) return
      const kind = laterOutcome(r), x = D.x + labelW + colW * i, sy = ry + labelH + (under ? 2 : (rowH - labelH - sq) / 2)
      const ex = r === example(f)
      out.set(key(f.d.id, r), { k: 'poly', pts: reading(kind, x, sy, sq), closed: true, ...READING_PAINT[kind], sw: 2, win: ex ? [0.08, 0.6] : [0.5 + (i + j) * 0.04, 0.8 + (i + j) * 0.04] })
      const tx = under ? x : x + sq + (stacked ? 8 : 16), mid = under ? sy + sq + vs + 7 : sy + sq / 2
      out.set(`rv-${mm}-${y}`, { k: 'text', x: tx, y: tight ? mid + vs * 0.36 : mid - 2, s: vs, t: readingText(mm, r.reported), wt: 750, tab: true, win: [0.72, 0.95], out: [0, 0.2] })
      const rw = tw(readingText(mm, r.reported), vs, { wt: 750 })
      out.set(`ev-${mm}-${y}`, { k: 'text', x: tight ? tx + rw + 5 : tx, y: tight ? mid + vs * 0.36 : mid + es + 3, s: es, t: tight ? `/ ${readingText(mm, r.expected).replace(' times', '')}` : `expected ${readingText(mm, r.expected)}`, fill: 'ice', tab: true, win: [0.72, 0.95], out: [0, 0.2] })
    })
  })
  return out
}

function all(c: Ctx): Frame {
  const out: Frame = new Map(), { study, f, stacked, m } = c, { D, left } = areas(c)
  if (!study.later.length) {
    wrap('The later results for all the deals have not loaded.', 18, D.w).forEach((t, i) => out.set(`wait-${i}`, { k: 'text', x: D.x, y: D.y + 40 + i * 26, s: 18, t }))
    return out
  }
  const total = study.later.length, hero = `${study.inside} of ${total}`, bs = stacked ? 12.5 : 16
  /* the benchmark: two lengths on one scale of all readings, never particular squares */
  const bench = (x: number, y: number, w: number, bh: number) => {
    const rows = [[`Fell inside: ${study.inside}`, study.inside, 'white'], [`Expected with ranges that reliable: about ${study.expectedInside}`, study.expectedInside, 'none']] as const
    rows.forEach(([t, n, fill], i) => {
      const ty = y + i * (bs + bh + 14)
      out.set(`bt-${i}`, { k: 'text', x, y: ty + bs, s: bs, t: tw(t, bs, { wt: 650 }) > w ? `Expected: about ${n}` : t, wt: 650, fill: i ? 'ice' : 'white', win: [0.72, 0.95], out: [0, 0.2] })
      out.set(`bb-${i}`, { k: 'rect', x, y: ty + bs + 6, w: (w * n) / total, h: bh, fill, stroke: i ? 'ice' : undefined, sw: 2, from: { w: 0 }, win: [0.7 + i * 0.08, 0.92 + i * 0.08], out: [0, 0.25] })
    })
    return 2 * (bs + bh + 14)
  }
  let top = D.y
  if (stacked) {
    const h = count(out, 'l-all', hero, D.x, D.y + 2, D.w * 0.62, Math.min(72, D.h * 0.13), 100, [0.62, 0.88])
    top += h + 14
    top += bench(D.x, top, D.w, Math.max(8, Math.min(14, D.h * 0.022)))
  } else {
    const need = 200, room = left.h - need, y = left.y + Math.min(28, left.h * 0.06)
    const h = count(out, 'l-all', hero, m, y, left.w, Math.max(60, room), 210, [0.62, 0.88])
    bench(m, y + h + Math.max(24, Math.min(56, (left.h - h - 140) / 2)), left.w, 20)
  }
  const keyH = stacked ? 40 : 34
  legend(out, c, D.x, D.y + D.h - (stacked ? keyH - 16 : 8), D.w)
  const bottom = D.y + D.h - keyH
  const deals = study.deals.filter((d) => study.later.some((r) => r.id === d.id))
  const per = deals.map((d) => { const rows = study.later.filter((r) => r.id === d.id); return { d, rows, measures: MEASURES.filter((x) => rows.some((r) => r.measure === x)), years: [...new Set(rows.map((r) => r.year))].sort() } })
  const cols = stacked || D.w / (bottom - top) < 1.7 ? 3 : 5, lines = Math.ceil(deals.length / cols)
  const sw = D.w / cols, sh = (bottom - top) / lines
  const short = stacked && sh < 84
  const ns = stacked ? 13 : 16, pad = stacked ? 4 : 14, headH = short ? 18 : stacked ? 37 : 48
  const cell = Math.max(8, Math.min(stacked ? 30 : 64, (sw - pad * 2) / 4.5, (sh - headH - 8) / 3.3))
  per.forEach(({ d, rows, measures, years }, n) => {
    const x = D.x + sw * (n % cols), y = top + sh * Math.floor(n / cols), me = d.id === f.d.id
    const win: [number, number] = me ? [0.08, 0.6] : [0.56 + n * 0.025, 0.78 + n * 0.025]
    if (me) out.set('group', { k: 'rect', x: x + 1, y: y + 1, w: sw - 4, h: Math.min(sh - 4, headH + years.length * cell * 1.1 + pad), fill: 'none', stroke: 'white', sw: 2, win: [0.5, 0.75] })
    const tally = `${rows.filter((r) => r.inside).length} of ${rows.length}`, spare = sw - pad * 2 - (short ? tw(tally, 12) + 7 : 0)
    const name = tw(d.target, ns, { wt: 750 }) > spare ? d.target.split(' ')[0]! : d.target
    out.set(`ln-${d.id}`, { k: 'text', x: x + pad, y: y + ns + (stacked ? 2 : 8), s: ns, t: name, wt: me ? 750 : 650, fill: me ? 'white' : 'pale', win: [0.6 + n * 0.02, 0.85 + n * 0.015], out: [0, 0.2] })
    out.set(`lc-${d.id}`, { k: 'text', x: short ? x + pad + tw(name, ns, { wt: me ? 750 : 650 }) + 7 : x + pad, y: short ? y + ns + 2 : y + ns * 2 + (stacked ? 3 : 11), s: stacked ? 12 : 14, t: tally, fill: me ? 'white' : 'pale', tab: true, win: [0.6 + n * 0.02, 0.85 + n * 0.015], out: [0, 0.2] })
    for (const r of rows) {
      const i = years.indexOf(r.year), j = measures.indexOf(r.measure), kind = laterOutcome(r)
      out.set(key(d.id, r), { k: 'poly', pts: reading(kind, x + pad + j * cell * 1.1, y + headH + i * cell * 1.1, cell * 0.92), closed: true, ...READING_PAINT[kind], sw: 1.5, win })
    }
  })
  return out
}

function sentences({ f, study }: Words) {
  const r = example(f), mine = `${f.laterInside} of ${f.later.length}`
  let first: [string, string, string] = ['The later reports do not give a full year with both figures.', '', '']
  if (r) {
    const up = r.reported! > r.expected!, above = up ? 'above' : 'below'
    const lead = r.measure === 'margin' ? `For every dollar of sales, ${f.buyer} ${up ? 'generated more' : 'generated less'} in operating earnings than expected.`
      : r.measure === 'revenue' ? `${f.buyer} reported ${up ? 'more' : 'less'} in sales than expected.` : `${f.buyer} reported ${LOWER[r.measure]} ${above} the expected figure.`
    const define = r.measure === 'margin' ? 'EBITDA is earnings before interest, taxes, depreciation and amortisation. ' : ''
    const where = r.inside ? 'The reported figure was inside the expected range.' : `The reported ${r.measure === 'margin' ? 'margin' : 'figure'} was ${above} the expected range.`
    first = [lead, define, `${where}${!r.inside && up && (r.measure === 'margin' || r.measure === 'revenue') ? ' A miss can be good news.' : ''}`]
  }
  return {
    first,
    second: f.later.length ? `For ${f.buyer}, ${word(f.laterInside)} of ${word(f.later.length)} full-year ${plural(f.later.length)} fell inside the expected ranges.` : `No full-year readings are available for ${f.buyer}.`,
    third: study.later.length ? `${study.inside} of ${study.later.length} readings fell inside ranges designed to cover 90% of outcomes. With ranges that reliable, we would expect about ${study.expectedInside}.` : 'The study\u2019s later results are still loading.',
    mine,
  }
}

export const scene: Scene = {
  id: 'later', chapter: 'Results', small: true,
  beats: () => [
    { id: 'later-1', travel: 1, hold: 0.55, frame: one, ratio: 0.9 },
    { id: 'later-2', travel: 1, hold: 0.5, frame: two, ratio: 1.3 },
    { id: 'later-3', travel: 1.2, hold: 0.7, frame: all, ratio: 1.5 },
  ],
  question: () => 'What actually happened after closing?',
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(18, v.H * 0.03), w: colWidth(v.W, v.m) },
    say: { x: v.m, y: v.bottom - Math.max(16, v.H * 0.025), w: colWidth(v.W, v.m), foot: true },
  }),
  pieces: (w) => {
    const t = sentences(w), inspect = <button type="button" className="more" onClick={() => w.open('later', w.f.d.id)}>Inspect reported results</button>
    return [
      { slot: 'say', group: 'say', beats: ['later-1'], node: <><p className="c-say">{t.first[0]}</p><p className="note">{/* phones: the same definition is one press away, under Inspect reported results */}<span className="wide-only">{t.first[1]}</span>{t.first[2]}</p></> },
      { slot: 'say', group: 'say', beats: ['later-2'], node: <p className="c-say">{t.second}</p> },
      { slot: 'say', group: 'say', beats: ['later-3'], node: <p className="c-say">{t.third}</p> },
      { slot: 'say', controls: true, node: inspect },
    ]
  },
  describe: (w) => {
    const r = example(w.f), t = sentences(w)
    return [
      r ? `${MEASURE_NAME[r.measure]} for the year ended ${day(r.end)}: expected ${readingText(r.measure, r.expected)}, reported ${readingText(r.measure, r.reported)}.` : '',
      w.f.later.map((x) => `${MEASURE_NAME[x.measure]}, fiscal ${fiscalYear(x.end)}: ${READING_NAME[laterOutcome(x)]}`).join('. '),
      t.third,
      w.study.deals.map((d) => { const x = w.study.later.filter((q) => q.id === d.id); return `${d.target}: ${x.filter((q) => q.inside).length} of ${x.length} inside` }).join('. '),
    ].filter(Boolean).join(' ')
  },
}
