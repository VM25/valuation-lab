import { use, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { CellKey, Cells, type View } from '../charts/Cells'
import { Groups } from '../charts/Groups'
import { limitShort, readingWords } from '../charts/Limits'
import { PartsStrip } from '../charts/Strips'
import { Years } from '../charts/Years'
import { grid, library } from '../data'
import { about, floorMultiple } from '../format'
import { CELLS, OUTCOME, PAID, TEST, TESTS, cap, list, mixKey, mixWords, money, moneyLong, outcomeOf, pct, rowsOf, signed, word } from '../story/facts'
import type { Deal, Figures, Grid, Mix, Point, Tolerance } from '../types'
import { Horizon, LimitPick, Loading, Mark, MarkKey, Pick, StoryLink, Table, useTitle } from '../ui'
import { CASH_SHORTAGE, CLOSING, SCENARIOS, TOLERANCE, TOLERANCES, TOLERANCE_NOTE, between } from '../words'

const MULTIPLES = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5]
const EXAMPLE: Mix = [30, 30, 40]
const VIEWS = [['limits', 'Limits met'], ['average', 'Average change'], ['loss', 'Chance of loss']] as const

/** Every part of a link is checked against the export. Anything else falls back, and says so. */
function read(params: URLSearchParams, deals: Deal[]) {
  const notes: string[] = []
  const id = params.get('deal')
  let deal = deals.find((d) => d.id === id)
  if (!deal) {
    deal = deals.find((d) => d.id === 'mksi-newp')!
    if (id !== null) notes.push(`No deal is recorded as \u201c${id}\u201d. Showing ${deal.acquirer} and ${deal.target}.`)
  }
  const wanted = params.get('conditions')
  let conditions = 'expected'
  if (wanted !== null) {
    if (wanted === 'share-price' && !deal.market) notes.push(`Market share prices are not available for ${deal.acquirer} and ${deal.target}. Showing expected conditions.`)
    else if (SCENARIOS.some(([s]) => s === wanted)) conditions = wanted
    else notes.push(`\u201c${wanted}\u201d is not an available condition. Showing expected conditions.`)
  }
  const asked = params.get('limits')
  const limits: Tolerance = TOLERANCES.find((t) => t === asked) ?? 'reference'
  if (asked !== null && asked !== limits) notes.push(`\u201c${asked}\u201d is not an available set of limits. Showing the Reference set.`)
  const priced = params.get('price')
  let level = PAID
  if (priced !== null) {
    const found = MULTIPLES.findIndex((m) => priced.trim() !== '' && Math.abs(Number(priced) - m) < 1e-9)
    if (found >= 0) level = found
    else notes.push(`A price of \u201c${priced}\u201d times the agreed price is not available. Prices run from 0.5 to 1.5 in steps of 0.1. Showing the agreed price.`)
  }
  const split = params.get('mix')
  let mix = EXAMPLE
  if (split !== null) {
    const found = CELLS.find((c) => c.key === split)
    if (found) mix = found.mix
    else notes.push(`\u201c${split}\u201d is not among the 66 available mixes: cash, borrowing and new shares in steps of ten that add to 100. Showing the example, 30-30-40.`)
  }
  return { deal, conditions, limits, level, mix, notes, named: split !== null }
}

/** One grid per deal and condition. An answer that arrives after the choice has moved on is ignored. */
function useGrid(id: string, conditions: string) {
  const key = `${id}/${conditions}`
  const [held, setHeld] = useState<{ key: string; grid: Grid | null } | null>(null)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let live = true
    grid(id, conditions).then(
      (g) => live && setHeld({ key, grid: g }),
      () => live && setHeld({ key, grid: null }),
    )
    return () => { live = false }
  }, [id, conditions, key, turn])
  const mine = held?.key === key ? held : null
  return { grid: mine?.grid ?? null, failed: mine !== null && mine.grid === null, retry: () => { setHeld(null); setTurn((t) => t + 1) } }
}

/** The stored split closest to the funding actually used, for the mark only. Never selected by itself. */
const nearestTo = (mix: Mix) => CELLS.toSorted((a, b) => a.mix.reduce((s, v, i) => s + (v - mix[i]!) ** 2, 0) - b.mix.reduce((s, v, i) => s + (v - mix[i]!) ** 2, 0))[0]!.mix

const closingWords = (codes: string[]) => list(codes.map((c) => CLOSING[c] ?? c))

function verdictOf(point: Point, limits: Tolerance) {
  if (point.unfunded) return `could not be funded: ${closingWords(point.unfunded)}`
  const t = point.tolerance[limits]
  if (t.state === 'within') return 'met every limit'
  const names = (a: typeof t.broken) => list(a.map((c) => TEST[c].short))
  if (t.state === 'unclear') return `is too close to call${t.open.length ? ` on ${names(t.open)}` : ''}`
  if (t.broken.length) return `crossed ${word(t.broken.length)} ${t.broken.length === 1 ? 'limit' : 'limits'}: ${names(t.broken)}`
  return `was outside the limits: ${point.closing.length ? closingWords(point.closing) : 'funding rules'}`
}

const figure = (c: (typeof TESTS)[number], f: Figures | null) => (f ? readingWords(c, c === 'downside' ? f.worst : f[c]) : 'Not funded')

export function Lab() {
  useTitle('Price and payment')
  const { deals, limits: sets } = use(library())
  const [params, setParams] = useSearchParams()
  const { deal, conditions, limits, level, mix, notes, named } = read(params, deals)
  const held = useGrid(deal.id, conditions)
  const [view, setView] = useState<View>('limits')
  const sliding = useRef(false)
  const [moved, setMoved] = useState<string | null>(null)

  const set = (change: Partial<{ deal: string; conditions: string; limits: string; level: number; mix: Mix }>, replace = false) => {
    const next = { deal: deal.id, conditions, limits, level, mix, ...change }
    const target = deals.find((d) => d.id === next.deal)!
    const lost = next.conditions === 'share-price' && !target.market
    setMoved(lost ? target.id : null)
    setParams(
      { deal: next.deal, conditions: lost ? 'expected' : next.conditions, limits: next.limits, price: String(MULTIPLES[next.level]), mix: mixKey(next.mix) },
      { replace, preventScrollReset: true },
    )
  }

  const price = MULTIPLES[level]! * deal.price
  const figures = held.grid
  const point = figures?.points[level]?.find((p) => mixKey(p.mix) === mixKey(mix)) ?? null
  const funded = point && !point.unfunded ? point : null
  const actual = figures?.actual ?? null
  const counts = figures ? rowsOf(figures, deal.price, limits)[level]!.counts : null
  const scenario = SCENARIOS.find(([s]) => s === conditions)![1]

  /* the estimated maximum exists only for expected conditions and for market share prices */
  const outlook = conditions === 'expected' ? deal.base : conditions === 'share-price' ? deal.market : null
  const multiple = outlook?.limit[limits].multiple ?? null
  const settled = !(conditions === 'expected' && deal.paid[limits] === 'undetermined')
  const maximum = outlook && settled && multiple !== null ? multiple * deal.price : null
  const maximumWords = !outlook
    ? `No estimated maximum is available for ${scenario.toLowerCase()}. The search covers expected conditions${deal.market ? ' and market share prices' : ''}.`
    : !settled
      ? `The estimated maximum is not settled for this deal${deal.standInQuote ? ', because the buyer\u2019s share price was estimated' : ''}.`
      : multiple === null
        ? 'No price in the range considered met the limits.'
        : `Estimated maximum for ${scenario.toLowerCase()}, ${TOLERANCE[limits]} limits: ${about(multiple * deal.price)}, ${floorMultiple(multiple)} times the agreed price, with ${mixWords(outlook.limit[limits].mix!)}.`

  const parts = (total: number, m: Mix) => (['Cash', 'Borrowing', 'New shares'] as const).map((name, i) => ({ name, value: (total * m[i]!) / 100, paint: (['cash', 'debt', 'stock'] as const)[i]! }))
  const ratioFormat = (v: number) => `${v.toFixed(1)}\u00d7`

  const over = maximum !== null && price > maximum
  const inBetween = level === PAID && maximum !== null && !over && counts !== null && counts.funded > 0 && counts.met === 0
  const switched = moved === deal.id && conditions === 'expected'

  return (
    <>
      <div className="vd-sky vd-lab-sky">
        {notes.length > 0 && (
          <div className="vd-note-box" role="alert">
            <p><b>Part of this link could not be used.</b></p>
            {notes.map((n) => <p key={n}>{n}</p>)}
          </div>
        )}
        {switched && (
          <div className="vd-note-box" role="alert">
            <p><b>Conditions changed.</b></p>
            <p>Market share prices are not available for {deal.acquirer} and {deal.target}. Showing expected conditions.</p>
          </div>
        )}
        <div className="vd-ask">
          <h1>How would a different price or payment change the result?</h1>
          <div className="vd-answer" aria-live="polite">
            {point ? (
              <p>{cap(moneyLong(price))} for {deal.target}, with {mixWords(mix)}, {verdictOf(point, limits)}.</p>
            ) : (
              <p>{held.failed ? 'The figures for this choice could not be loaded.' : 'Loading the figures for this choice.'}</p>
            )}
          </div>
        </div>
        <div className="vd-lab-top">
          <label className="vd-field">
            <span>Deal</span>
            <select aria-label="Deal" value={deal.id} onChange={(e) => set({ deal: e.target.value, level: PAID, mix: EXAMPLE })}>
              <optgroup label="Nine compared deals">
                {deals.filter((d) => d.counted).map((d) => <option key={d.id} value={d.id}>{d.target}, bought by {d.acquirer}</option>)}
              </optgroup>
              <optgroup label="Other deals, outside every total">
                {deals.filter((d) => !d.counted).map((d) => <option key={d.id} value={d.id}>{d.target}, bought by {d.acquirer}</option>)}
              </optgroup>
            </select>
          </label>
          <label className="vd-field">
            <span>Conditions</span>
            <select aria-label="Conditions" value={conditions} onChange={(e) => set({ conditions: e.target.value })}>
              {SCENARIOS.filter(([s]) => s !== 'share-price' || deal.market).map(([s, label]) => <option key={s} value={s}>{label}</option>)}
            </select>
          </label>
          <LimitPick name="lab-limits" value={limits} onChange={(t) => set({ limits: t })} />
        </div>
      </div>
      <Horizon>
        <div className="vd-lead vd-lab-lead">
          <div className="vd-lab">
            <div className="vd-lab-price">
              <div className="vd-price">
                <label htmlFor="price">Price selected, {Math.round(MULTIPLES[level]! * 100)}% of the agreed {money(deal.price)}</label>
                <output htmlFor="price">{money(price)}</output>
                <input
                  id="price" data-seam type="range" min="0" max="10" step="1" value={level}
                  aria-valuetext={`${money(price)}, ${Math.round(MULTIPLES[level]! * 100)}% of the agreed price`}
                  onChange={(e) => { set({ level: Number(e.target.value) }, sliding.current); sliding.current = true }}
                  onPointerUp={() => (sliding.current = false)} onKeyUp={() => (sliding.current = false)} onBlur={() => (sliding.current = false)}
                />
                <div className="vd-ticks" aria-hidden>
                  {maximum !== null && maximum >= deal.price * 0.5 && maximum <= deal.price * 1.5 && <i style={{ left: `${(maximum / deal.price - 0.5) * 100}%` }} />}
                  <span style={{ left: '0%' }}>50%</span><span style={{ left: '50%' }}>Agreed</span><span style={{ left: '100%' }}>150%</span>
                </div>
                <div className="vd-acts">
                  {[[PAID, 'Agreed price'], [4, '10% lower'], [3, '20% lower']].map(([l, name]) => (
                    <button key={name} type="button" className={`vd-act${level === l ? ' main' : ''}`} aria-pressed={level === l} onClick={() => set({ level: l as number })}>{name}</button>
                  ))}
                  <button type="button" className="vd-act" onClick={() => { setView('limits'); set({ conditions: 'expected', limits: 'reference', level: PAID, mix: EXAMPLE }) }}>Reset</button>
                </div>
              </div>
            </div>
            <div className="vd-lab-field">
              {figures ? (
                <Cells at={`${deal.id}|${level}|${limits}`} points={figures.points[level]!} view={view} limits={limits} selected={mix} actual={level === PAID ? nearestTo(actual!.mix) : null} onSelect={(m, byKey) => set({ mix: m }, byKey)} />
              ) : held.failed ? (
                <div role="alert">
                  <p>The figures for {deal.target} under {scenario.toLowerCase()} could not be loaded. No figures are shown until loading succeeds.</p>
                  <button type="button" className="vd-act" onClick={held.retry}>Try again</button>
                </div>
              ) : (
                <Loading what="Loading 66 ways to pay" />
              )}
            </div>
            <div className="vd-lab-read">
              {figures && (
                <>
                  <p className="vd-note">
                    At {money(price)}: {counts!.funded ? `${counts!.funded} of the 66 mixes could be funded, ${counts!.met} met every limit, ${counts!.crossed} crossed a limit and ${counts!.close} were too close to call.` : 'no mix could be funded.'}
                    {over && ` This price is above the estimated maximum of ${about(maximum)}.`}
                    {inBetween && ` ${between(cap(word(counts!.funded)))}`}
                    {deal.standInQuote && ` ${deal.acquirer}\u2019s share price was estimated.`}
                  </p>
                  <CellKey view={view} actual={level === PAID} />
                </>
              )}
            </div>
            <div className="vd-lab-more">
              {figures && (
                <>
                  <Pick name="view" legend="Colour the 66 ways by" options={VIEWS} value={view} onChange={setView} />
                  <label className="vd-field">
                    <span>All 66 ways as a list</span>
                    <select aria-label="All 66 ways as a list" value={mixKey(mix)} onChange={(e) => set({ mix: CELLS.find((c) => c.key === e.target.value)!.mix })}>
                      {CELLS.map((c) => {
                        const p = figures.points[level]!.find((x) => mixKey(x.mix) === c.key)!
                        return <option key={c.key} value={c.key}>Cash {c.mix[0]}, borrowing {c.mix[1]}, shares {c.mix[2]}: {OUTCOME[outcomeOf(p, limits)].toLowerCase()}</option>
                      })}
                    </select>
                  </label>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="vd-body">
          <section className="vd-section">
            <div className="vd-section-head">
              <h2>Make-up of the payment</h2>
              <p className="vd-lede">{maximumWords}</p>
              {deal.standInQuote && <p className="vd-note">New shares of {deal.acquirer} are priced from a filed average or range, because the last share price before the announcement is missing.</p>}
            </div>
            <div className="vd-section-body">
              <PartsStrip title={named ? 'Selected way to pay' : 'Example way to pay'} scale={Math.max(price, deal.price)} format={money} parts={parts(price, mix)} />
              <PartsStrip title="Planned terms" scale={Math.max(price, deal.price)} format={money} parts={parts(deal.price, deal.mix)} note={<p className="vd-note">Price only, split by the stated proportions. Debt to repay and estimated fees come on top at closing.</p>} />
            </div>
          </section>
        </div>
        {point && actual && (
          <div className="vd-body">
            <section className="vd-section">
              <div className="vd-section-head">
                <h2>Comparison with the planned terms</h2>
                <p className="vd-lede">Selected and planned terms under {scenario.toLowerCase()}. The planned terms use the agreed price of {money(deal.price)}.</p>
                {deal.counted && <StoryLink deal={deal.id} scene="price-test">See the price comparison in the story</StoryLink>}
              </div>
              <div className="vd-section-body">
                <Table caption={`Six risk limits, ${TOLERANCE[limits]} limits`} head={['Risk measure', 'Selected', 'Planned terms', 'Limit']} short={['Measure', 'Selected', 'Planned', 'Limit']} rows={TESTS.map((c) => {
                  const cell = (f: Figures | null) => <><Mark bad={!!f && f.tolerance[limits].broken.includes(c)}>{figure(c, f).replace(' loss', '')}</Mark>{f?.tolerance[limits].open.includes(c) && ', too close'}</>
                  return [TEST[c].name, cell(funded), cell(actual), limitShort(c, sets[limits])]
                })} />
                <MarkKey />
                <Table caption="Effects of the terms" head={['Figure', 'Selected', 'Planned terms']} short={['Figure', 'Selected', 'Planned']} rows={(
                  [
                    ['Average change in value', (f: Figures) => `${signed(f.average)}, ${money(f.averageUsd)}`],
                    ['New borrowing', (f: Figures) => money(f.newDebt)],
                    ['Rate on new borrowing', (f: Figures) => (f.rate === null ? 'No new borrowing' : pct(f.rate, 2))],
                    ['Share of the company held by new shareholders', (f: Figures) => pct(f.newShares)],
                  ] as const
                ).map(([name, get]) => [name, funded ? get(funded) : 'Not funded', get(actual)])} />
                <p className="vd-note">{TOLERANCE_NOTE} {CASH_SHORTAGE}</p>
              </div>
            </section>
            {funded ? (
              <>
                <section className="vd-section">
                  <div className="vd-section-head">
                    <h2>How widely could results vary?</h2>
                    <p className="vd-lede">Twenty equal groups of outcomes for the selected terms, worst at the top.</p>
                  </div>
                  <div className="vd-section-body">
                    <Groups groups={funded.groups} limit={sets[limits].worst} />
                  </div>
                </section>
                <section className="vd-section">
                  <div className="vd-section-head">
                    <h2>How heavy would the debt be?</h2>
                    <p className="vd-lede">Net debt divided by EBITDA at each year-end. The limit applies from year three.</p>
                  </div>
                  <div className="vd-section-body">
                    {funded.debtPath.middle.every((v) => v === 0) && funded.debtPath.high.every((v) => v === 0) ? (
                      <p className="vd-verdict">No net debt in any of the five years, in the middle outcome or at the level passed in only 5% of outcomes.</p>
                    ) : (
                    <>
                    <Years label="Net debt to EBITDA" format={ratioFormat} limit={{ value: 4.5, text: '4.5 times' }} lines={[
                      { name: 'Middle outcome', values: funded.debtPath.middle },
                      { name: 'Exceeded in 5% of outcomes', values: funded.debtPath.high, dashed: true },
                    ]} />
                    <Table caption="Net debt to EBITDA, times" head={['Year', 'Middle outcome', 'Exceeded in 5%']} rows={funded.debtPath.middle.map((v, i) => {
                      const show = (x: number | null | undefined) => (x == null ? 'Above 50, or EBITDA negative' : x.toFixed(2))
                      return [i + 1, show(v), show(funded.debtPath.high[i])]
                    })} />
                    <p className="vd-note">0.00 means the business holds at least as much cash as debt.</p>
                    </>
                    )}
                  </div>
                </section>
              </>
            ) : (
              <section className="vd-section">
                <div className="vd-section-head"><h2>No risk figures for this choice</h2></div>
                <div className="vd-section-body">
                  <p>This way of paying could not be funded ({closingWords(point.unfunded!)}), so there are no outcomes or debt ratios to show. Choose a different split, or a lower price.</p>
                </div>
              </section>
            )}
          </div>
        )}
      </Horizon>
    </>
  )
}
