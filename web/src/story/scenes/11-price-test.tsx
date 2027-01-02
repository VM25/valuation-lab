import { type KeyboardEvent, useRef } from 'react'
import { Link } from 'react-router'
import type { Mix } from '../../types'
import type { Frame } from '../engine'
import { CELLS, type Facts, type Outcome, OUTCOME, PAID, type Row, TEST, cap, list, mixKey, mixWords, money, pct, word } from '../facts'
import { store } from '../store'
import type { Ctx, Scene, Words } from '../types'
import { FINER, cellMark, corners, exampleOf, keyMarks, ringMark, tagMark, tri } from './10-mixes'

const selected = (f: Facts, mix: Mix | null) => mix ?? exampleOf(f)
/** whole millions for a tested price, the exact figure for the price paid */
const priceText = (f: Facts, row: Row) => (row.multiple === 1 ? money(f.price) : `about ${money(row.price, 0)}`)
const against = (multiple: number) => {
  const d = Math.round((multiple - 1) * 100)
  return d === 0 ? 'the price paid' : `${Math.abs(d)}% ${d < 0 ? 'below' : 'above'} the price paid`
}

/* the shared triangle leaves room under it for the lesson's notes; in the still version this beat has none */
const whole = (c: Ctx): Ctx => (c.still ? { ...c, free: { ...c.free, h: c.free.h + 84 } } : c)

function frame(given: Ctx): Frame {
  const c = whole(given)
  const out: Frame = new Map(), t = tri(c), row = c.rows?.[c.s.price]
  corners(c, out, t)
  for (const cell of CELLS) {
    const p = t.at(cell.mix), o = row?.cells.get(cell.key)?.outcome ?? null
    cellMark(out, cell.key, p.x, p.y, t.r, o)
    if (o) tagMark(out, cell.key, p.x, p.y, t.r, o)
  }
  if (row) {
    ringMark(out, t, selected(c.f, c.s.mix))
    keyMarks(c, out, t, row)
  }
  return out
}

/* ---------- words ---------- */
function headline(f: Facts, row: Row) {
  const { met, funded } = row.counts
  if (!funded) return { big: 'None', rest: `of the 66 ways shown could be funded at ${priceText(f, row)}.` }
  return { big: `${met} of ${funded}`, rest: `ways that could be funded met every limit.` }
}
function lowerSentence(rows: Row[]) {
  const now = rows[PAID]!.counts, low = rows[PAID - 2]!.counts
  if (!low.funded) return 'Even at a price 20% lower, none of the ways shown could be funded.'
  if (!low.met) return `Even at a price 20% lower, none of the ways to pay would meet every limit.`
  const ways = `${low.met === 1 ? 'one way' : `${low.met < 13 ? word(low.met) : low.met} different ways`} to pay would meet the limits`
  if (low.met > now.met) return `At a price 20% lower, ${ways}${now.met ? `, up from ${now.met} at the price paid` : ''}.`
  return `At a price 20% lower, ${ways}, no more than at the price paid.`
}
/** just above the estimate is still above it */
const nearWords = (f: Facts, row: Row) =>
  f.verdict === 'above' && f.maximum !== null && row.multiple < 1 && row.price > f.maximum && row.price < f.maximum * 1.05
    ? `${cap(priceText(f, row))} is still slightly above the estimated maximum of about ${money(f.maximum, 0)}.` : ''
/** nothing shown passes at the price paid, yet the estimate sits above it */
const finer = (f: Facts, row: Row) => (row.multiple === 1 && f.verdict === 'within' && row.counts.funded && !row.counts.met ? FINER : '')
function chosenSentence(f: Facts, rows: Row[], i: number) {
  const row = rows[i]!, { crossed, close, unfunded } = row.counts
  const parts = [crossed && `${crossed} crossed a limit`, close && `${close} ${close === 1 ? 'was' : 'were'} too close to call`, unfunded && `${unfunded} could not be funded`].filter(Boolean) as string[]
  const lead = `At ${priceText(f, row)}, ${against(row.multiple)}`
  return `${lead}${parts.length ? `, ${list(parts)}` : ', every way shown met the limits'}. ${nearWords(f, row) || finer(f, row)}`
}
function cellReading(row: Row, mix: Mix) {
  const held = row.cells.get(mixKey(mix))!
  if (held.point.unfunded) {
    const why = held.point.unfunded.map((x) => (x === 'cash' ? 'it needs more cash than was available' : x === 'issuance' ? 'it needs more new shares than the limit allows' : x === 'debt' ? 'it needs more borrowing than the limit allows' : x))
    return `Could not be funded: ${list(why)}.`
  }
  const j = held.point.tolerance.reference
  if (held.outcome === 'met') return 'Met every limit.'
  if (held.outcome === 'close') return `Too close to call${j.open.length ? ` on ${list(j.open.map((x) => TEST[x].short))}` : ''}.`
  return `Crossed a limit: ${list(j.broken.map((x) => TEST[x].short))}.`
}
const short = (m: Mix) => `Cash ${m[0]}, borrowing ${m[1]}, shares ${m[2]}`
/* a phone shows the whole of the chosen line */
const narrow = (m: Mix) => `Cash ${m[0]}, borrowing ${m[1]}, shares ${m[2]}`
const NARROW: Record<Outcome, string> = { met: 'met all', crossed: 'crossed', close: 'too close', unfunded: 'no funds' }

function Result({ f, rows, s }: Words) {
  if (!rows) return <p>The figures for other prices are not loaded yet. The story continues below.</p>
  const row = rows[s.price]!, h = headline(f, row)
  return (
    <div className="result" role="status">
      <p className="tested">{row.multiple === 1 ? <><b>{money(f.price)}</b><span>, the price paid</span></> : <><span>about </span><b>{money(row.price, 0)}</b><span>, {pct(row.multiple * 100, 0)} of the price paid</span></>}</p>
      <p className="count"><b>{h.big}</b> <span>{h.rest}</span></p>
      <p className="say">
        {s.tested ? <><span className="wide-only">{chosenSentence(f, rows, s.price)}</span><span className="narrow-only">{nearWords(f, row) || finer(f, row) || `${cap(priceText(f, row))} is ${against(row.multiple)}.`}</span></> : finer(f, row) || lowerSentence(rows)}
        {f.estimatedQuote ? ' Shares are valued at an estimated price.' : ''}
      </p>
    </div>
  )
}

const at = (p: number) => ({ left: `calc(7px + (100% - 14px) * ${p})` })
const press = (patch: { price?: number; mix?: Mix }, ms: number, wave?: Mix) => store.set({ ...patch, tested: true, peek: null }, { ms, wave: wave ? mixKey(wave) : undefined })

function Ruler({ f, rows, s }: Words) {
  const dragging = useRef(false)
  if (!rows) return null
  const row = rows[s.price]!, mix = selected(f, s.mix), estimate = f.maximum === null ? null : f.maximum / f.price
  const max = estimate !== null && estimate >= 0.5 && estimate <= 1.5 ? estimate - 0.5 : null
  return (
    <div className="ruler">
      <div className="lane">
        {max !== null && <span className="est-label" style={{ ...at(max), transform: `translateX(-${max * 100}%)` }}><span className="wide-only">Estimated maximum</span><span className="narrow-only">Maximum</span> about {money(f.maximum!, 0)}</span>}
      </div>
      <div className="track">
        <i className="paidline" style={at(0.5)} />
        {max !== null && <i className="estline" style={at(max)} />}
        <input type="range" min={0} max={10} step={1} value={s.price} aria-label="Price tested"
          aria-valuetext={`${priceText(f, row)}, ${against(row.multiple)}. ${row.counts.funded ? `${row.counts.met} of ${row.counts.funded} met every limit` : 'None could be funded'}`}
          onPointerDown={() => { dragging.current = true }} onPointerUp={() => { dragging.current = false }} onPointerCancel={() => { dragging.current = false }}
          onKeyDown={(e) => { dragging.current = e.repeat }}
          onChange={(e) => press({ price: Number(e.target.value) }, dragging.current ? 0 : 450, dragging.current ? undefined : mix)} />
      </div>
      <div className="lane low"><span>50%</span><span className="paid" style={at(0.5)}>Paid {money(f.price, 0)}</span><span>150%</span></div>
    </div>
  )
}
function Choices(w: Words) {
  const { f, rows, s, open } = w
  if (!rows) return null
  const row = rows[s.price]!, mix = selected(f, s.mix), shown = s.peek ? (s.peek.split('-').map(Number) as Mix) : mix
  return (
    <div className="choices">
      <div className="pair">
        {([['Price paid', PAID], ['10% lower', PAID - 1], ['20% lower', PAID - 2]] as const).map(([name, i]) => (
          <button key={i} type="button" className="act" aria-pressed={s.price === i} onClick={() => press({ price: i }, 520, mix)}>{name}</button>
        ))}
      </div>
      {([['wide-only', short, OUTCOME], ['narrow-only', narrow, NARROW]] as const).map(([only, words, outcome]) => (
        <select key={only} className={only} aria-label="Choose one of the 66 ways to pay" value={mixKey(mix)} onChange={(e) => press({ mix: e.target.value.split('-').map(Number) as Mix }, 240)}>
          {CELLS.map((cell) => <option key={cell.key} value={cell.key}>{words(cell.mix)}: {outcome[row.cells.get(cell.key)!.outcome]}</option>)}
        </select>
      ))}
      <p className="reading wide-only"><b>{cap(mixWords(shown))}</b> at {priceText(f, row)}. {cellReading(row, shown)}</p>
      <div className="acts">
        <button type="button" className="more" onClick={() => open('why', mixKey(mix))}><span className="wide-only">Why this result?</span><span className="narrow-only">Why?</span></button>
        <Link className="more" to={`/lab?deal=${f.d.id}&conditions=expected&limits=reference&price=${row.multiple}&mix=${mixKey(mix)}`}><span className="wide-only">Explore in the lab</span><span className="narrow-only">Lab</span></Link>
      </div>
    </div>
  )
}

/* ---------- the triangle by keyboard and touch ---------- */
const index = (row: number, col: number) => (row * (row + 1)) / 2 + col
function Cells({ c, w }: { c: Ctx; w: Words }) {
  const host = useRef<HTMLDivElement>(null)
  const { rows, s, f } = w
  if (!rows) return null
  const t = tri(whole(c)), row = rows[s.price]!, mine = mixKey(selected(f, s.mix))
  const go = (e: KeyboardEvent, i: number) => {
    const cell = CELLS[i]!
    let r = cell.row, k = cell.col
    if (e.key === 'ArrowLeft') k = Math.max(0, k - 1)
    else if (e.key === 'ArrowRight') k = Math.min(r, k + 1)
    /* rows are offset by half a cell: of the two equally near neighbours, always the left one */
    else if (e.key === 'ArrowUp' && r > 0) { r -= 1; k = Math.max(0, Math.min(r, k - 1)) }
    else if (e.key === 'ArrowDown' && r < 10) { r += 1 }
    else if (e.key === 'Home') k = 0
    else if (e.key === 'End') k = r
    else return
    e.preventDefault()
    const to = index(r, k)
    press({ mix: CELLS[to]!.mix }, e.repeat ? 0 : 200)
    host.current?.querySelectorAll('button')[to]?.focus({ preventScroll: true })
  }
  const W = t.pitch, H = (t.r / 0.93) * 1.5
  return (
    <div className="cells" ref={host} role="group" aria-label="The 66 ways to pay. Arrow keys move between them.">
      {CELLS.map((cell, i) => {
        const p = t.at(cell.mix)
        return (
          <button key={cell.key} type="button" tabIndex={cell.key === mine ? 0 : -1} aria-pressed={cell.key === mine}
            aria-label={`${mixWords(cell.mix)}. ${OUTCOME[row.cells.get(cell.key)!.outcome as Outcome]}`}
            style={{ left: p.x - W / 2, top: p.y - H / 2, width: W, height: H }}
            onClick={() => press({ mix: cell.mix }, 200)} onKeyDown={(e) => go(e, i)}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') store.set({ peek: cell.key }, { ms: 0 }) }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') store.set({ peek: null }, { ms: 0 }) }} />
        )
      })}
    </div>
  )
}

export const scene: Scene = {
  id: 'price-test', chapter: 'Price', small: true,
  beats: () => [{ id: 'price-test', travel: 0.8, hold: 0.9, frame, ratio: 1.15 }],
  question: () => 'What would a lower price change?',
  place: (v) => ({
    head: { x: v.m, y: v.top + Math.max(14, v.H * 0.025), w: (v.W - 2 * v.m) * 0.42 },
    foot: { x: v.m, y: v.bottom - Math.max(10, v.H * 0.018), w: (v.W - 2 * v.m) * 0.42, foot: true },
  }),
  pieces: (w) => [
    { slot: 'head', node: <Result {...w} /> },
    { slot: 'foot', controls: true, node: <Ruler {...w} /> },
    { slot: 'foot', controls: true, node: <Choices {...w} /> },
  ],
  overlay: (c, w) => <Cells c={c} w={w} />,
  describe: ({ f, rows, s }) => {
    if (!rows) return 'The figures for other prices are not loaded yet.'
    const row = rows[s.price]!, k = row.counts
    return `The triangle of 66 ways to pay at ${priceText(f, row)}, ${against(row.multiple)}. ${k.met} met every limit, ${k.crossed} crossed a limit, ${k.close} too close to call, ${k.unfunded} could not be funded.`
  },
}
