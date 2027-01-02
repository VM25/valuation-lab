import { Fragment, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { type Frame, type Mark, Painter, forgetMeasures, mix, span } from './engine'
import type { Facts, Row, Study } from './facts'
import { Patterns } from './Patterns'
import { type Chord, chordsFor, cross, current, pass, rest } from '../light'
import { type Change, type StoryState, store, useStory } from './store'
import { Sky } from '../Sky'
import { timelineOf } from './timeline'
import { type Box, CHAPTERS, type Ctx, type PanelId, type Piece, type Scene, type View, type Words } from './types'

const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const ZERO: Box = { x: 0, y: 0, w: 0, h: 0 }
export const HEADER = (w: number) => (w < 900 ? 56 : 64)
const RAIL = (w: number) => (w < 900 ? 52 : 60)

function viewOf(W: number, H: number): View {
  const still = H < 600 || (W < 600 && H < 660) || W < 340
  return { W, H, top: HEADER(W), bottom: H - RAIL(W), m: W < 600 ? 18 : Math.round(W * 0.04), stacked: still || W < 900 || W / H < 1.05, still }
}

export interface StoryProps { scenes: Scene[]; f: Facts; study: Study; rows: Row[] | null; /** shown beside the scenes that need the other prices */ fault?: ReactNode; open: (id: PanelId, arg?: string) => void; after: ReactNode }
interface Memory { at: number; beat: string; local: number; state: StoryState }
const memoryKey = (k: string) => `valuedelta:${k}`

/** Words of one scene, grouped so that pieces of one group replace one another in place. */
function Slots({ scene, pieces, question, first, refs }: { scene: Scene; pieces: Piece[]; question: ReactNode; first: boolean; refs: (slot: string) => (el: HTMLElement | null) => void }) {
  const names = [...new Set(['head', ...pieces.map((p) => p.slot)])]
  const H = first ? 'h1' : 'h2'
  const block = (name: string) => {
    const mine = pieces.filter((p) => p.slot === name), groups: Piece[][] = []
    for (const p of mine) {
      const g = p.group && groups.find((x) => x[0]!.group === p.group)
      if (g) g.push(p); else groups.push([p])
    }
    return (
      <div key={name} className={`slot slot-${name}`} data-slot={name} ref={refs(name)}>
        {name === 'head' && <H id={`${scene.id}-h`} tabIndex={-1} className={scene.small ? 'small' : undefined} data-piece="">{question}</H>}
        {groups.map((g, i) => (
          <div key={i} className={g.length > 1 ? 'swap' : undefined}>
            {g.map((p, j) => <div key={j} className="piece" data-piece={p.beats?.join(' ') ?? ''} data-controls={p.controls || undefined}>{p.node}</div>)}
          </div>
        ))}
      </div>
    )
  }
  return { names, block }
}

export function Story({ scenes, f, study, rows, fault, open, after }: StoryProps) {
  const s = useStory()
  const host = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View | null>(null)
  const [now, setNow] = useState(0)
  const [boxes, setBoxes] = useState<Map<string, Box>>(new Map())
  const line = useMemo(() => timelineOf(scenes, f), [scenes, f.d.id])
  const chords = useMemo(() => chordsFor(f, line.stops.map((x) => x.beat.id)), [line, f])
  const api = useRef<{ go: (id: string, how?: { focus?: boolean; push?: boolean }) => void }>({ go: () => {} })
  const words: Words = { f, study, rows, s, open, go: (id) => api.current.go(id, { push: true }) }

  /* ---------- size ---------- */
  useLayoutEffect(() => {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:fixed;inset:0 0 auto;height:100svh;visibility:hidden;pointer-events:none'
    document.body.append(probe)
    const read = () => setView((v) => { const n = viewOf(document.documentElement.clientWidth, probe.clientHeight); return v && v.W === n.W && v.H === n.H ? v : n })
    read()
    const watch = new ResizeObserver(read)
    watch.observe(probe)
    let live = true
    /* asked for by name: nothing has used the faces yet, so waiting for "ready" alone can measure a stand-in */
    Promise.all([document.fonts.load('750 20px "Funnel Display"'), document.fonts.load('500 20px "Funnel Sans"')]).catch(() => {}).then(() => { if (live) { forgetMeasures(); setView((v) => v && { ...v }) } })
    return () => { live = false; watch.disconnect(); probe.remove() }
  }, [])

  /* ---------- measured words ---------- */
  const slots = useRef(new Map<string, HTMLElement>())
  const refFor = useCallback((scene: string) => (slot: string) => (el: HTMLElement | null) => { const k = `${scene}/${slot}`; if (el) slots.current.set(k, el); else slots.current.delete(k) }, [])
  useLayoutEffect(() => {
    if (!view || view.still) return
    const read = () => {
      const next = new Map<string, Box>()
      for (const [k, el] of slots.current) {
        const pane = el.closest('.pane')!.getBoundingClientRect(), r = el.getBoundingClientRect()
        next.set(k, { x: r.x - pane.x, y: r.y - pane.y, w: r.width, h: r.height })
      }
      setBoxes((old) => old.size === next.size && [...next].every(([k, b]) => { const a = old.get(k); return a && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 0.5 }) ? old : next)
    }
    read()
    const watch = new ResizeObserver(read)
    for (const el of slots.current.values()) watch.observe(el)
    return () => watch.disconnect()
  }, [view, f.d.id, rows, study, scenes])

  const contextFor = useCallback((i: number, v: View): Ctx => {
    const id = scenes[i]!.id, slot = (n: string) => (v.still ? ZERO : boxes.get(`${id}/${n}`) ?? ZERO)
    let free: Box = { x: v.m, y: v.top, w: v.W - 2 * v.m, h: v.bottom - v.top }
    if (v.stacked && !v.still) {
      let y = v.top, end = v.bottom
      for (const [k, b] of boxes) if (k.startsWith(`${id}/`)) { if (k.endsWith('/foot')) { if (b.h) end = Math.min(end, b.y) } else y = Math.max(y, b.y + b.h) }
      free = { x: v.m, y: y + 14, w: v.W - 2 * v.m, h: Math.max(60, end - y - 24) }
    }
    const low = (ids: string[]) => Math.max(0, ...[...boxes].map(([k, b]) => (ids.includes(k.split('/')[0]!) && !k.endsWith('/foot') ? b.y + b.h : 0)))
    return { ...v, f, study, rows, s, slot, low, free }
  }, [scenes, boxes, f, study, rows, s])

  /* ---------- the pinned stage ---------- */
  const latest = useRef({ line, view, contextFor, scenes })
  latest.current = { line, view, contextFor, scenes }
  const play = useRef<{ shown: number; painted: Map<string, Mark>; frames: Map<number, Frame>; blend: { from: Map<string, Mark>; start: number; change: Change; jump: boolean; light?: Chord } | null; raf: number; words: [HTMLElement, Set<string>, number, boolean][]; kick: () => void; collect: () => void }>({ shown: -1, painted: new Map(), frames: new Map(), blend: null, raf: 0, words: [], kick: () => {}, collect: () => {} })

  useLayoutEffect(() => { play.current.frames.clear(); play.current.collect(); play.current.kick() }, [contextFor, line, view])
  useEffect(() => store.watch((change) => {
    const p = play.current
    if (change.ms > 0 && !quiet()) p.blend = { from: p.painted, start: performance.now(), change, jump: false }
  }), [])

  const location = useLocation(), navigate = useNavigate()
  const key = useRef(location.key)
  key.current = location.key

  useLayoutEffect(() => {
    if (!view || view.still || !svg.current || !host.current) return
    const p = play.current, painter = new Painter(svg.current, 'p-'), H = view.H
    p.painted = new Map()
    p.collect = () => {
      p.words = [...host.current!.querySelectorAll<HTMLElement>('.pane [data-piece]')].map((el) => {
        const own = el.dataset.piece, scene = (el.closest('.scene') as HTMLElement).dataset.scene!
        const mine = own ? own.split(' ') : line.stops.filter((x) => scenes[x.scene]!.id === scene).map((x) => x.beat.id)
        return [el, new Set(mine), -1, /^H[12]$/.test(el.tagName)]
      })
    }
    p.collect()
    const frame = (k: number) => {
      let out = p.frames.get(k)
      if (!out) { const stop = line.stops[k]!; out = stop.beat.frame(latest.current.contextFor(stop.scene, view)); p.frames.set(k, out) }
      return out
    }
    let before = 0
    const tick = (time: number) => {
      p.raf = 0
      const goal = scrollY / H, dt = Math.min(64, time - before || 16)
      before = time
      if (p.shown < 0) p.shown = goal
      const away = goal - p.shown
      if (Math.abs(away) > 1.6) {
        /* A jump goes straight to the destination. Skipped scenes are never drawn. */
        if (!quiet() && p.painted.size) p.blend = { from: p.painted, start: time, change: { ms: 560 }, jump: true, light: current() }
        p.shown = goal
      } else if (quiet() || Math.abs(away) * H < 0.4) p.shown = goal
      else p.shown += away * (1 - Math.exp(-dt / 55))
      let { k, u } = line.locate(Math.min(p.shown, line.length))
      if (quiet() && u > 0) { k += u >= 0.5 ? 1 : 0; u = 0 }
      const next = line.stops[k + 1]
      let marks = u > 0 && next ? mix(frame(k), frame(k + 1), u, next.beat.passage) : new Map(mix(frame(k), frame(k), 1))
      const day = Math.min(1, p.shown / line.length)
      let e = 1
      if (p.blend) {
        e = Math.min(1, (time - p.blend.start) / p.blend.change.ms)
        if (e >= 1) p.blend = null
        else marks = mix(unkey(p.blend.from), unkey(marks), e, p.blend.jump
          ? { plain: true, move: [0, 1], leave: [0, 0.4], arrive: [0.45, 1] }
          : { plain: true, move: [0, 0.9], leave: [0, 0.5], arrive: [0.4, 1], at: waveFrom(p.blend.change.wave) })
      }
      if (p.blend?.light) cross(p.blend.light, chords[u > 0.5 ? k + 1 : k]!, e, day)
      else pass(chords[k]!, chords[k + 1] ?? chords[k]!, u, day)
      painter.paint(marks)
      p.painted = marks
      const a = line.stops[k]!.beat.id, b = next?.beat.id
      for (const w of p.words) {
        const inA = w[1].has(a), inB = b !== undefined && w[1].has(b)
        /* a question stays whole until halfway, then the next one takes over: a pause never lands on a blank */
        const o = w[3] ? ((u < 0.5 ? inA : inB) ? 1 : 0) : u === 0 ? (inA ? 1 : 0) : inA && inB ? 1 : inA ? 1 - span(u, 0.06, 0.32) : inB ? span(u, 0.56, 0.84) : 0
        if (o === w[2]) continue
        w[2] = o
        w[0].style.opacity = String(o)
        w[0].classList.toggle('away', o < 0.5)
        if (w[0].dataset.controls) w[0].inert = o < 0.5
      }
      const scene = line.sceneAt(p.shown)
      setNow(scene)
      if (p.shown !== goal || p.blend) p.raf = requestAnimationFrame(tick)
    }
    const kick = () => { if (!p.raf) { before = performance.now(); p.raf = requestAnimationFrame(tick) } }
    p.kick = kick
    addEventListener('scroll', kick, { passive: true })
    kick()
    return () => { removeEventListener('scroll', kick); cancelAnimationFrame(p.raf); p.raf = 0; p.kick = () => {}; p.collect = () => {}; painter.clear() }
  }, [view, line, chords, scenes, rows === null, study.later.length])

  /* the still version has no stage: the light changes as each picture reaches the middle of the screen */
  useEffect(() => {
    if (!view?.still) return
    let raf = 0, goal: Chord | null = null, from = current(), start = 0
    const turn = (time: number) => {
      const e = Math.min(1, (time - start) / 520)
      cross(from, goal!, e)
      raf = e < 1 ? requestAnimationFrame(turn) : 0
    }
    const look = () => {
      const seen = [...document.querySelectorAll<HTMLElement>('[data-still]')].findLast((x) => x.getBoundingClientRect().top < view.H * 0.6)
      const next = chords[seen ? line.stops.findIndex((x) => x.beat.id === seen.dataset.still) : 0]!
      if (next === goal) return
      if (!goal || quiet()) { goal = next; rest(next); return }
      goal = next; from = current(); start = performance.now()
      if (!raf) raf = requestAnimationFrame(turn)
    }
    look()
    addEventListener('scroll', look, { passive: true })
    return () => { removeEventListener('scroll', look); cancelAnimationFrame(raf) }
  }, [view, chords, line])

  /* ---------- where the visitor is ---------- */
  const spot = useRef<{ beat: string; local: number }>({ beat: line.stops[0]!.beat.id, local: 0 })
  const placeAt = useCallback((beat: string, local: number) => {
    const { line: l, view: v } = latest.current
    const stop = l.stops.find((x) => x.beat.id === beat)
    if (!stop || !v) return false
    if (v.still) { document.getElementById(`still-${beat}`)?.scrollIntoView({ block: 'start', behavior: 'instant' }); return true }
    scrollTo({ top: Math.round((stop.start + local * (stop.end - stop.start)) * v.H), behavior: 'instant' })
    return true
  }, [])
  api.current.go = (id, how = {}) => {
    const i = scenes.findIndex((x) => x.id === id), stop = i >= 0 ? line.first(i) : line.stops.find((x) => x.beat.id === id)
    if (!stop) return
    const scene = scenes[stop.scene]!.id
    if (how.push) navigate({ search: window.location.search, hash: `#${scene}` }, { preventScrollReset: true, state: { placed: true } })
    requestAnimationFrame(() => {
      placeAt(stop.beat.id, stop.index ? 0.15 : 0)
      if (how.focus) document.getElementById(`${scene}-h`)?.focus({ preventScroll: true })
    })
  }
  /* return to the exact place after Back, Forward, refresh or a visit to another page */
  /* the browser would jump to the scene's first pixel after the exact place has been restored */
  useLayoutEffect(() => { history.scrollRestoration = 'manual'; return () => { history.scrollRestoration = 'auto' } }, [])
  const arrived = useRef('')
  useLayoutEffect(() => {
    if (!view || arrived.current === location.key) return
    arrived.current = location.key
    /* only an entry this page has already marked is a return. A fresh link, even in the same tab, is followed. */
    const held = (window.history.state as { seen?: boolean } | null)?.seen ? sessionStorage.getItem(memoryKey(location.key)) : null
    const back = held ? (JSON.parse(held) as Memory) : null
    if (back) store.set(back.state, { ms: 0 })
    if (back && placeAt(back.beat, back.local)) return
    if ((location.state as { placed?: boolean } | null)?.placed) return
    const i = scenes.findIndex((x) => x.id === location.hash.slice(1))
    if (i > 0) placeAt(line.first(i).beat.id, 0.15)
    else scrollTo({ top: 0, behavior: 'instant' })
  }, [location.key, view, line])
  /* keep meaning, not pixels, through a resize or rotation */
  const shape = useRef('')
  useLayoutEffect(() => {
    if (!view) return
    const sig = `${view.W}x${view.H}`
    if (shape.current && shape.current !== sig) { play.current.shown = -1; placeAt(spot.current.beat, spot.current.local) }
    shape.current = sig
  }, [view])
  useEffect(() => {
    if (!view) return
    let t = 0
    const save = () => {
      const { line: l } = latest.current
      if (view.still) {
        const seen = [...document.querySelectorAll<HTMLElement>('[data-still]')].findLast((e) => e.getBoundingClientRect().top < view.H * 0.45)
        if (seen) { spot.current = { beat: seen.dataset.still!, local: 0 }; setNow(l.stops.find((x) => x.beat.id === seen.dataset.still)!.scene) }
      } else {
        const at = Math.min(scrollY / view.H, l.length), { k, u } = l.locate(at), stop = l.stops[u > 0.5 ? k + 1 : k]!
        spot.current = { beat: stop.beat.id, local: u > 0 ? 0 : (at - stop.start) / Math.max(0.001, stop.end - stop.start) }
      }
      const scene = scenes[l.stops.find((x) => x.beat.id === spot.current.beat)!.scene]!.id
      const hash = scrollY < 8 && scene === scenes[0]!.id ? window.location.hash && `#${scene}` : `#${scene}`
      if (window.location.pathname !== '/') return
      const entry = window.history.state as { seen?: boolean } | null
      if (window.location.hash !== hash || !entry?.seen) window.history.replaceState({ ...entry, seen: true }, '', `${window.location.pathname}${window.location.search}${hash}`)
      sessionStorage.setItem(memoryKey(key.current), JSON.stringify({ at: Date.now(), ...spot.current, state: store.get() } satisfies Memory))
    }
    const later = () => { clearTimeout(t); t = window.setTimeout(save, 160) }
    addEventListener('scroll', later, { passive: true })
    const off = store.watch(later)
    return () => { clearTimeout(t); removeEventListener('scroll', later); off() }
  }, [view, scenes])
  useEffect(() => { (window as unknown as { story: unknown }).story = { beats: line.stops.map((x) => x.beat.id), scenes: scenes.map((x) => x.id), go: (id: string) => api.current.go(id), place: placeAt, state: store.get, set: store.set, settled: () => !play.current.raf && !play.current.blend, snap: () => { play.current.shown = -1; play.current.blend = null; play.current.kick() }, marks: () => [...play.current.painted].map(([k, m]) => ({ key: k, ...m })) } }, [line, scenes, placeAt])

  const press = (e: React.MouseEvent) => {
    const hit = (e.target as Element).closest('[data-hit]')?.getAttribute('data-hit')
    const scene = scenes[now]!
    if (hit && scene.onHit && view) scene.onHit(hit, contextFor(now, view))
  }
  const over = useRef<string | null>(null)
  const hover = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const hit = e.type === 'pointerleave' ? null : (e.target as Element).closest('[data-hit]')?.getAttribute('data-hit') ?? null
    if (hit !== over.current) { over.current = hit; scenes[now]!.onHover?.(hit) }
  }

  const chapter = scenes[now]?.chapter
  const rail = (
    <nav className="chapters" aria-label="Chapters" data-chrome>
      <Sky place="foot" />
      {CHAPTERS.map(([name, id]) => (
        <a key={id} href={`#${id}`} aria-current={chapter === name ? 'true' : undefined}
          onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); api.current.go(id, { push: true, focus: true }) }}>{name}</a>
      ))}
    </nav>
  )
  if (!view) return <div ref={host} style={{ minHeight: '100svh' }} />

  if (view.still) return (
    <div className="story still" ref={host} style={{ ['--m' as string]: `${view.m}px` }}>
      {scenes.map((scene, i) => <StillScene key={`${scene.id}-${f.d.id}`} scene={scene} first={i === 0} view={view} words={words} context={contextFor(i, view)} />)}
      {rail}
      {fault && ['mixes', 'price-test'].includes(scenes[now]?.id ?? '') && fault}
      {after}
    </div>
  )
  const H = view.H
  return (
    <>
      <div className={`story ${view.stacked ? 'stacked' : 'wide'}`} ref={host} style={{ height: (line.length + 1) * H }}>
        <div className="stage" style={{ height: H }} onClick={press} onPointerMove={hover} onPointerLeave={hover}>
          <svg ref={svg} width={view.W} height={H} viewBox={`0 0 ${view.W} ${H}`} aria-hidden="true"><Patterns id="p-" W={view.W} H={H} m={view.m} /></svg>
        </div>
        {scenes.map((scene, i) => {
          const a = line.first(i), z = line.last(i), next = line.stops[z.index + 1]
          const top = a.index ? a.arrive : 0, end = next ? next.start : z.end
          const places = view.stacked ? null : scene.place(view)
          const { names, block } = Slots({ scene, pieces: scene.pieces(words), question: scene.question(words), first: i === 0, refs: refFor(scene.id) })
          const placed = (n: string) => {
            const q = places?.[n]
            if (!q) return block(n)
            return <div key={n} className={`placed${q.right ? ' right' : ''}`} style={{ left: q.x, width: q.w, ...(q.foot ? { bottom: H - q.y } : { top: q.y }) }}>{block(n)}{n === 'head' && names.filter((x) => x !== 'head' && !places[x]).map(block)}</div>
          }
          return (
            <section key={scene.id} className="scene" data-scene={scene.id} aria-labelledby={`${scene.id}-h`} style={{ top: top * H, height: (end - top + 1) * H }}>
              <span id={scene.id} className="anchor" style={{ top: (a.start - top) * H }} />
              <div className="pane" style={{ height: H, ['--top' as string]: `${view.top}px`, ['--foot' as string]: `${H - view.bottom}px`, ['--m' as string]: `${view.m}px` }}>
                {view.stacked ? (
                  <>
                    <div className="column">{names.filter((n) => n !== 'foot').map(block)}</div>
                    {names.includes('foot') && <div className="column low">{block('foot')}</div>}
                  </>
                ) : names.filter((n) => n === 'head' || places![n]).map(placed)}
                <p className="sr">{scene.describe(words)}</p>
                {scene.overlay && now === i && scene.overlay(contextFor(i, view), words)}
              </div>
            </section>
          )
        })}
      </div>
      {rail}
      {fault && ['mixes', 'price-test'].includes(scenes[now]?.id ?? '') && fault}
      {after}
    </>
  )
}

/** Painted maps carry engine keys. Blending needs plain names again. */
const unkey = (m: Map<string, Mark>): Frame => { const out: Frame = new Map(); for (const [k, v] of m) out.set(k.slice(0, k.indexOf('|')), v); return out }
const tens = (k: string) => k.match(/(\d+)-(\d+)-(\d+)/)?.slice(1).map(Number)
function waveFrom(origin?: string) {
  const o = origin && tens(origin)
  if (!o) return undefined
  return (name: string): [number, number] | undefined => {
    if (!name.startsWith('cell-')) return undefined
    const c = tens(name)
    if (!c) return undefined
    const far = c.reduce((a, v, i) => Math.max(a, Math.abs(v - o[i]!)), 0) / 100
    return [far * 0.6, far * 0.6 + 0.4]
  }
}

/* ---------- each beat as a figure in normal flow ---------- */
function StillScene({ scene, first, view, words, context }: { scene: Scene; first: boolean; view: View; words: Words; context: Ctx }) {
  const beats = scene.beats(words.f), pieces = scene.pieces(words), H = first ? 'h1' : 'h2'
  const show = (p: Piece, i: number) => <div key={i} className="piece">{p.node}</div>
  return (
    <section className="scene" data-scene={scene.id} aria-labelledby={`${scene.id}-h`}>
      <span id={scene.id} className="anchor" />
      <H id={`${scene.id}-h`} tabIndex={-1}>{scene.question(words)}</H>
      <p className="sr">{scene.describe(words)}</p>
      {pieces.filter((p) => !p.beats && p.slot !== 'foot').map(show)}
      {beats.map((b) => (
        <Fragment key={b.id}>
          <div id={`still-${b.id}`} data-still={b.id} className="beat">
            {pieces.filter((p) => p.beats?.includes(b.id) && (p.beats[0] === b.id)).map(show)}
            <StillFigure beat={b} scene={scene} view={view} context={context} words={words} />
          </div>
        </Fragment>
      ))}
      {pieces.filter((p) => !p.beats && p.slot === 'foot').map(show)}
    </section>
  )
}
function StillFigure({ beat, scene, view, context, words }: { beat: ReturnType<Scene['beats']>[number]; scene: Scene; view: View; context: Ctx; words: Words }) {
  const ref = useRef<SVGSVGElement>(null) as RefObject<SVGSVGElement>
  const W = view.W, h = Math.round(Math.min(640, Math.max(280, (W - 2 * view.m) * (beat.ratio ?? 0.62))))
  const c: Ctx = { ...context, H: h, top: 0, bottom: h, free: { x: view.m, y: 4, w: W - 2 * view.m, h: h - 8 } }
  const painter = useRef<Painter>(null)
  useLayoutEffect(() => { painter.current = new Painter(ref.current!, `${beat.id}-`); return () => painter.current?.clear() }, [beat.id])
  useLayoutEffect(() => { const fr = beat.frame(c); painter.current!.paint(mix(fr, fr, 1)) })
  return (
    <div className="figure" style={{ height: h, marginInline: -view.m }} onClick={(e) => { const hit = (e.target as Element).closest('[data-hit]')?.getAttribute('data-hit'); if (hit) scene.onHit?.(hit, c) }}>
      <svg ref={ref} width={W} height={h} viewBox={`0 0 ${W} ${h}`} aria-hidden="true"><Patterns id={`${beat.id}-`} W={W} H={h} m={view.m} /></svg>
      {scene.overlay && beat === scene.beats(words.f).at(-1) ? scene.overlay(c, words) : null}
    </div>
  )
}
