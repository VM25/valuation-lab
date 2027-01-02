/* Long Light: one evening in a single take. Each resting picture has a chord of colours and a place for its low light.
   Scrolling carries one chord into the next. The values chosen here are the only colours on the site. */
import { apart, between, contrast } from './colour'
import type { Facts } from './story/facts'

export interface Chord {
  /** the ground, the colour it moves towards, its light, and where that light stands in percent */
  ground: string; ground2: string; glow: string; x: number; y: number
  /** solid second plane, for menus, panels and fields */
  field: string
  /** words, quieter words, words on light shapes */
  ink: string; soft: string; on: string
  /** oversized figures from upper left to lower right: plain, then adverse */
  fig: string; fig2: string; flag: string; flag2: string
  /** the price strip from left to right */
  strip: string; strip2: string
  /** cash, borrowing, and the outline of new shares */
  cash: string; debt: string; rim: string
  /** adverse fill, from one side to the other, and its lightest step */
  loss: string; loss2: string; loss3: string
  line: string
}
type Hue = Exclude<keyof Chord, 'x' | 'y'>

/** A light steps back towards its ground until the words and the risk colour on it read. */
function settle(c: Chord, small = false): Chord {
  const reads = (g: string) => contrast(c.ink, g) >= 4.5 && contrast(c.soft, g) >= 4.5 && contrast(c.loss, g) >= 3 && contrast(c.flag, g) >= (small ? 4.5 : 3)
  for (const k of ['glow', 'ground2'] as const) {
    const full = c[k]
    for (let t = 0; t <= 1 && !reads(c[k]); t += 0.04) c[k] = between(full, c.ground, t)
  }
  return c
}
type Tone = [ground: string, ground2: string, glow: string, field: string]
const chord = ([ground, ground2, glow, field]: Tone, x: number, y: number, more: Partial<Chord> = {}) => settle({
  ground, ground2, glow, field, x, y, ink: '#F6FCF8', soft: '#F6FCF8', on: '#0B3F3C', fig: '#FFFFFF', fig2: '#BDEBCF', flag: '#FFBA60', flag2: '#FFDA9C',
  strip: '#DDF3E4', strip2: '#FFFFFF', cash: '#F6FCF8', debt: '#86CFC6', rim: '#CDEFD8', loss: '#FFB04E', loss2: '#FFCB7A', loss3: '#FFDF98', line: '#B5D9CD', ...more,
})

const SEA: Tone = ['#0A5878', '#0C6688', '#187A92', '#084A66']
const TEAL: Tone = ['#0A5568', '#0C6272', '#1B7D86', '#08485A']
const SHORE: Tone = ['#085156', '#0A5E60', '#1C807C', '#074548']
const GREEN: Tone = ['#07493E', '#0A594B', '#1C8268', '#063E35']
const LEAF: Tone = ['#085045', '#0B6050', '#1C8268', '#07443A']
const sea = (x: number, y: number) => chord(SEA, x, y), teal = (x: number, y: number) => chord(TEAL, x, y), shore = (x: number, y: number) => chord(SHORE, x, y)
const green = (x: number, y: number) => chord(GREEN, x, y), leaf = (x: number, y: number) => chord(LEAF, x, y)
const garnet = (x: number, y: number, glow = '#BE4A42') => chord(['#7A1A36', '#8E243C', glow, '#68142E'], x, y, {
  soft: '#FFF0EA', on: '#5A0F28', fig2: '#FFDCC8', flag: '#FFCB7C', flag2: '#FFE7B6', strip: '#FFE9DF', debt: '#F7B79C', rim: '#FFDCC8', loss: '#FFC062', loss2: '#FFDB98', loss3: '#FFE9B4', line: '#F0BDB4',
})

/** Blue for what was bought, green for the money, garnet only where a limit is at stake or the price stood above the
    estimate. A beat without an entry takes an even step between its neighbours. */
const PLACES: Record<string, Chord | ((f: Facts) => Chord)> = {
  price: sea(14, 70), size: sea(19, 56), 'closing-1': teal(24, 64), 'closing-2': shore(29, 78),
  sources: green(34, 92), debt: green(41, 76), savings: leaf(49, 58), plan: leaf(57, 38),
  outcomes: garnet(22, 24), 'limits-1': garnet(28, 34),
  'mixes-1': leaf(46, 16), 'mixes-6': teal(72, 54), 'price-test': teal(70, 70), 'maximum-1': sea(66, 82),
  'maximum-2': (f) => (f.maximum === null ? sea(76, 60) : f.gap! > 0 ? garnet(80, 46, '#C2503F') : green(80, 46)),
  'comparison-1': teal(38, 26), 'comparison-3': shore(60, 46), 'later-1': green(68, 58), 'later-3': leaf(78, 74), finding: teal(84, 68), lesson: sea(88, 60),
}
export function chordsFor(f: Facts, beats: string[]): Chord[] {
  const out: Chord[] = []
  let from = 0
  beats.forEach((b, i) => {
    const p = PLACES[b]
    if (!p) return
    out[i] = typeof p === 'function' ? p(f) : p
    /* never through a half-way colour: a beat between opposed grounds keeps the one before */
    for (let j = from + 1; j < i; j++) out[j] = opposed(out[from]!, out[i]!) ? out[from]! : mixChord(out[from]!, out[i]!, (j - from) / (i - from))
    from = i
  })
  return out
}
const opposed = (a: Chord, b: Chord) => apart(a.ground, b.ground) > 62

/** Supporting pages hold one still light, turned low. Risk is also written there in small words, so it is paler. */
const low = (c: Chord): Chord => settle({ ...c, flag: '#FFD08A', glow: between(c.ground, c.glow, 0.7) }, true)
const PAGES: [RegExp, Chord][] = [[/^\/findings/, low(leaf(86, 4))], [/^\/price/, low(teal(84, 6))], [/^\/deals\/./, low(shore(84, 4))], [/^\/assumptions/, low(teal(16, 4))]]
export const START = PLACES.price as Chord
export const pageChord = (path: string) => PAGES.find(([p]) => p.test(path))?.[1] ?? low(sea(84, 6))

/** light colours that would meet opposed ones in lime or sand pass through the palest instead */
const LIGHT = new Set<keyof Chord>(['debt', 'rim', 'line', 'strip'])
const mixChord = (a: Chord, b: Chord, t: number): Chord => {
  const apartBy = opposed(a, b), out = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } as Chord
  for (const k of Object.keys(a) as (keyof Chord)[]) if (k !== 'x' && k !== 'y') out[k as Hue] = apartBy && LIGHT.has(k) ? (t < 0.5 ? between(a[k], a.cash, t * 2) : between(b.cash, b[k], t * 2 - 1)) : between(a[k], b[k], t)
  return out
}

/* ---------- putting it on the page ---------- */
const smooth = (t: number) => t * t * (3 - 2 * t)
const skies = new Set<HTMLElement>()
const SKY = ['ground', 'ground2', 'glow', 'x', 'y'] as const
const worn = new Map<string, string>()
let now = START, under = START, over: Chord | null = null, mask = '', strength = 1, drift = 0
/** the colours in force, for a change that starts from wherever the page is */
export const current = () => now

function layer(el: HTMLElement, c: Chord) {
  for (const k of SKY) { const v = typeof c[k] === 'number' ? (c[k] as number).toFixed(2) : (c[k] as string); if (el.style.getPropertyValue(`--${k}`) !== v) el.style.setProperty(`--${k}`, v) }
}
function dress(sky: HTMLElement) {
  const [a, b] = sky.children as unknown as [HTMLElement, HTMLElement]
  sky.style.setProperty('--t', drift.toFixed(4))
  layer(a, under)
  b.style.display = over ? '' : 'none'
  if (over) { layer(b, over); b.style.maskImage = mask; b.style.opacity = String(strength) }
}
function wear(c: Chord) {
  now = c
  const root = document.documentElement
  for (const k of Object.keys(c) as (keyof Chord)[]) {
    if (k === 'x' || k === 'y' || worn.get(k) === c[k]) continue
    worn.set(k, c[k]); root.style.setProperty(`--${k}`, c[k])
  }
  skies.forEach(dress)
}
/** registers one copy of the ground. The header and the chapter links carry their own, so nothing shows through them. */
export const join = (el: HTMLElement) => { skies.add(el); dress(el); return () => { skies.delete(el) } }
export function rest(c: Chord, t = 0) { drift = t; under = c; over = null; wear(c) }

/** From one chord to the next at u. Near colours blend. Opposed ones never meet half way: the next ground rises from
    below behind an edge as soft as a third of the page. */
export function pass(a: Chord, b: Chord, u: number, t: number) {
  if (a === b || u <= 0) return rest(a, t)
  if (u >= 1) return rest(b, t)
  if (!opposed(a, b)) return rest(mixChord(a, b, smooth(u)), t)
  const e = smooth(Math.max(0, Math.min(1, (u - 0.06) / 0.88))), soft = 38, edge = e * (100 + soft)
  drift = t; under = a; over = b; strength = 1
  mask = `linear-gradient(0deg, ${[0, 0.25, 0.5, 0.75, 1].map((q) => `rgb(0 0 0 / ${(1 - smooth(q)).toFixed(3)}) ${(edge - soft + q * soft).toFixed(2)}%`).join(', ')})`
  wear(mixChord(a, b, e))
}
/** A chosen scene or page: its colours come up through the old ones. */
export function cross(from: Chord, to: Chord, e: number, t = drift) {
  if (e >= 1 || from === to) return rest(to, t)
  drift = t; under = from; over = to; mask = 'none'; strength = smooth(e)
  wear(mixChord(from, to, smooth(e)))
}
