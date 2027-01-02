/* Everything a scene may say about one deal, derived from the exported records. No estimates are made here. */
import type { Condition, Deal, Detail, Funded, Grid, Later, Library, Limits, Mix, Point, Tolerance } from '../types'

const MINUS = '\u2212'
const nf = (n: number, d: number) => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const nil = (n: number, d: number) => Number(Math.abs(n).toFixed(d)) === 0
export const nil0 = (n: number) => nil(n, 1)
const neg = (n: number, d: number) => (n < 0 && !nil(n, d) ? MINUS : '')
/** $936.4m */
export const money = (n: number, d = 1) => `${neg(n, d)}$${nf(n, d)}m`
/** $936.4 million */
export const moneyLong = (n: number, d = 1) => `${neg(n, d)}$${nf(n, d)} million`
export const pct = (n: number, d = 1) => `${neg(n, d)}${nf(n, d)}%`
/** 45% but 44.6% */
export const pctShort = (n: number) => pct(n, nil(n * 10 - Math.round(n) * 10, 0) ? 0 : 1)
export const signed = (n: number, d = 1) => `${n > 0 && !nil(n, d) ? '+' : ''}${pct(n, d)}`
export const multiple = (n: number, d = 1) => `${neg(n, d)}${nf(n, d)} times`
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const day = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m! - 1]} ${y}` }
export const month = (iso: string) => { const [y, m] = iso.split('-').map(Number); return `${MONTHS[m! - 1]} ${y}` }
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
export const word = (n: number) => WORDS[n] ?? String(n)
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const poss = (s: string) => `${s}${s.endsWith('s') ? '\u2019' : '\u2019s'}`
export const list = (a: string[], join = 'and') => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${join} ${a.at(-1)}`)
/** A year ending in the first days of January belongs to the year before. */
export const fiscalYear = (iso: string) => new Date(Date.parse(iso) - 7 * 864e5).getUTCFullYear()

export type Source = 'cash' | 'debt' | 'stock'
export const SOURCES: Source[] = ['cash', 'debt', 'stock']
export const SOURCE_NAME: Record<Source, string> = { cash: 'Cash', debt: 'Borrowing', stock: 'New shares' }

/* ---------- the 66 ways to pay, in steps of ten percentage points ---------- */
export type Outcome = 'met' | 'crossed' | 'close' | 'unfunded'
export const OUTCOME: Record<Outcome, string> = { met: 'Met every limit', crossed: 'Crossed a limit', close: 'Too close to call', unfunded: 'Could not be funded' }
export const mixKey = (m: Mix) => m.map(Math.round).join('-')
/** rows from all new shares at the top to no new shares at the base, cash on the left */
export const CELLS: { mix: Mix; key: string; row: number; col: number }[] = Array.from({ length: 11 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, col) => {
    const mix: Mix = [(row - col) * 10, col * 10, 100 - row * 10]
    return { mix, key: mixKey(mix), row, col }
  }),
).flat()
export const mixWords = (m: Mix, d = 0) => `${pct(m[0], d)} cash, ${pct(m[1], d)} borrowing and ${pct(m[2], d)} new shares`
export const usedMix = (m: Mix, d = 0) => list((['cash', 'borrowing', 'new shares'] as const).flatMap((n, i) => (m[i]! > 0 ? [`${pct(m[i]!, d)} ${n}`] : [])))

export const outcomeOf = (p: Point, t: Tolerance = 'reference'): Outcome =>
  p.unfunded ? 'unfunded' : ({ within: 'met', outside: 'crossed', unclear: 'close' } as const)[p.tolerance[t].state]
export interface Row {
  multiple: number
  price: number
  cells: Map<string, { point: Point; outcome: Outcome }>
  counts: Record<Outcome | 'funded', number>
}
export function rowsOf(grid: Grid, price: number, t: Tolerance = 'reference'): Row[] {
  return grid.points.map((points, i) => {
    const counts = { met: 0, crossed: 0, close: 0, unfunded: 0, funded: 0 }
    const cells = new Map<string, { point: Point; outcome: Outcome }>()
    for (const point of points) {
      const outcome = outcomeOf(point, t)
      counts[outcome]++
      if (outcome !== 'unfunded') counts.funded++
      cells.set(mixKey(point.mix), { point, outcome })
    }
    return { multiple: grid.prices[i]!, price: grid.prices[i]! * price, cells, counts }
  })
}
/** index of the agreed price in the stored prices */
export const PAID = 5
const near = (a: Mix, b: Mix) => a.reduce((s, v, i) => s + (v - b[i]!) ** 2, 0)
/** Worked example for the lesson: 30/30/40 where fundable at the agreed price, otherwise the nearest fundable choice. */
export function exampleMix(rows: Row[]): { mix: Mix; funded: boolean } {
  const want: Mix = [30, 30, 40], cells = [...rows[PAID]!.cells.values()].filter((c) => c.outcome !== 'unfunded')
  const best = cells.toSorted((a, b) => near(a.point.mix, want) - near(b.point.mix, want))[0]
  return best ? { mix: best.point.mix.map(Math.round) as Mix, funded: true } : { mix: want, funded: false }
}

/* ---------- risk tests ---------- */
export const TESTS: Condition[] = ['average', 'downside', 'loss', 'cash', 'debt', 'interest']
export const TEST: Record<Condition, { name: string; short: string; plain: string }> = {
  average: { name: 'Average change in shareholder value', short: 'average value', plain: 'the average outcome lost value' },
  downside: { name: 'Average loss in the worst 5% of outcomes', short: 'worst losses', plain: 'the worst losses were too large' },
  loss: { name: 'Chance of losing value', short: 'chance of loss', plain: 'the chance of losing value was too high' },
  cash: { name: 'Chance of running short of cash', short: 'cash shortage', plain: 'the chance of a cash shortage was too high' },
  debt: { name: 'Chance net debt exceeds 4.5 times EBITDA', short: 'high debt', plain: 'the chance of too much debt was too high' },
  interest: { name: 'Chance EBITDA falls below three times interest', short: 'low interest cover', plain: 'the chance of thin interest cover was too high' },
}
export const limitFor = (l: Limits, c: Condition) => (c === 'average' ? 0 : c === 'downside' ? l.worst : l[c])
export const readingOf = (o: { average: number; worst: number; loss: number; cash: number; debt: number; interest: number }, c: Condition) => (c === 'downside' ? o.worst : o[c])
/** Losses shown as positive sizes, for a ruler labelled Loss. */
export const asLoss = (n: number) => -n

export const MEASURES = ['revenue', 'margin', 'leverage', 'coverage'] as const
export const MEASURE_NAME = { revenue: 'Sales', margin: 'EBITDA margin', leverage: 'Net debt to EBITDA', coverage: 'EBITDA to interest' } as const
export const readingText = (m: Later['measure'], v: number | null) =>
  v === null ? 'Unavailable' : m === 'revenue' ? money(v, 0) : m === 'margin' ? pct(v * 100) : multiple(v)
export type LaterOutcome = 'inside' | 'higher' | 'lower' | 'missing'
export const laterOutcome = (r: Later): LaterOutcome =>
  r.reported === null || r.expected === null ? 'missing' : r.inside ? 'inside' : r.reported > r.expected ? 'higher' : 'lower'

/** Three separate counts: a result with no figure is neither within nor outside. */
export const laterSplit = (rows: Later[]) => {
  const missing = rows.filter((r) => laterOutcome(r) === 'missing').length, inside = rows.filter((r) => laterOutcome(r) === 'inside').length
  return { inside, missing, outside: rows.length - inside - missing }
}
export const splitWords = (rows: Later[], say: (n: number) => string = String) => {
  const { inside, outside, missing } = laterSplit(rows), was = (n: number) => (n === 1 ? 'was' : 'were')
  return list([`${say(inside)} ${was(inside)} within the expected range`, ...(outside ? [`${say(outside)} ${was(outside)} outside`] : []), ...(missing ? [`${say(missing)} ${was(missing)} unavailable`] : [])])
}

/* ---------- one deal ---------- */
export type Verdict = 'above' | 'within' | 'undetermined'
export function factsOf(d: Deal, det: Detail, rows: Row[] | null) {
  const { uses, sources } = det
  const ref = d.base.limit.reference
  const verdict = d.paid.reference as Verdict
  const maximum = verdict !== 'undetermined' && ref.multiple !== null ? d.price * ref.multiple : null
  const years = det.later.filter((r) => r.wholeYear)
  const purchase: Record<Source, number> = { cash: (d.price * d.mix[0]) / 100, debt: (d.price * d.mix[1]) / 100, stock: (d.price * d.mix[2]) / 100 }
  return {
    d, det, rows,
    /** MKS is the only short name in the study. Every other buyer keeps its full name. */
    buyer: d.id === 'mksi-newp' ? 'MKS' : d.acquirer,
    question: `How much could ${d.id === 'mksi-newp' ? 'MKS' : 'the buyer'} afford to pay?`,
    price: d.price, buyerValue: d.acquirerValue, share: d.priceShare,
    closing: uses.price + uses.redemption + uses.fees,
    extra: uses.redemption + uses.fees,
    funded: sources.cash + sources.debt + sources.stock,
    uses, sources, purchase,
    largest: SOURCES.toSorted((a, b) => sources[b] - sources[a])[0]!,
    netDebt: det.combined.netDebt, aloneDebt: det.alone.netDebt,
    savings: det.synergy.savings, costs: det.synergy.costs,
    plan: d.base.planned, loss: d.base.loss, worst: d.base.worst, groups: d.groups,
    broken: d.base.broken.reference, original: d.base.state.reference,
    verdict, maximum, maximumMix: ref.mix, ownMaximum: ref.ownMultiple === null || verdict === 'undetermined' ? null : ref.ownMultiple * d.price,
    /** price paid less the estimate: positive when above */
    gap: maximum === null ? null : d.price - maximum,
    estimatedQuote: d.standInQuote, closingWarning: d.closing,
    later: years, laterInside: years.filter((r) => r.inside).length,
    example: rows ? exampleMix(rows) : null,
  }
}
export type Facts = ReturnType<typeof factsOf>

export function studyOf(lib: Library, details: Detail[]) {
  const deals = lib.deals.filter((d) => d.counted), ids = new Set(deals.map((d) => d.id))
  const later = details.filter((x) => ids.has(x.id)).flatMap((x) => x.later.filter((r) => r.wholeYear).map((r) => ({ id: x.id, ...r })))
  const by = (v: Verdict) => deals.filter((d) => d.paid.reference === v)
  return {
    deals, later,
    ...laterSplit(later),
    /** ranges built to hold 90% of outcomes, counted over the results that have a figure */
    expectedInside: Math.round((later.length - laterSplit(later).missing) * 0.9),
    gains: deals.filter((d) => d.base.planned > 0).length,
    crossed: deals.filter((d) => d.base.broken.reference.length > 0).length,
    lenient: deals.filter((d) => d.base.state.lenient === 'within'),
    above: by('above'), within: by('within'), uncertain: by('undetermined'),
    clears: deals.filter((d) => d.steady.clearOnPlannedResults).length,
  }
}
export type Study = ReturnType<typeof studyOf>
export const isFunded = (p: Point): p is Funded => !p.unfunded
