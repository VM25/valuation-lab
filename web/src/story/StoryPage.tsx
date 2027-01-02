import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { detail, details, grid, library } from '../data'
import type { Detail, Grid, Library } from '../types'
import { Header } from '../Header'
import { START, rest } from '../light'
import { After } from './After'
import { type Facts, type Row, type Study, factsOf, rowsOf, studyOf } from './facts'
import { PANELS, Panel } from './panels'
import { SCENES } from './scenes'
import { Story } from './Story'
import { store } from './store'
import './story.css'
import type { PanelId } from './types'

interface Loaded { lib: Library; det: Detail; all: Detail[]; grid: Grid | null; gridFailed: boolean }

/** Loads one deal at a time. A late answer for an earlier deal is dropped. */
function useDeal(id: string | null) {
  const [held, setHeld] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let live = true
    setFailed(false)
    library().then(async (lib) => {
      const study = lib.deals.filter((d) => d.counted), d = study.find((x) => x.id === id) ?? study.find((x) => x.id === 'mksi-newp')!
      const det = await detail(d.id)
      if (!live) return
      setHeld((h) => ({ lib, det, all: h?.all ?? [], grid: null, gridFailed: false }))
      details(study.map((x) => x.id)).then((all) => live && setHeld((h) => h && { ...h, all }), () => {})
      grid(d.id, 'expected').then((g) => live && setHeld((h) => h && { ...h, grid: g }), () => live && setHeld((h) => h && { ...h, gridFailed: true }))
    }).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [id, turn])
  return { held, failed, retry: () => setTurn((t) => t + 1) }
}

export function StoryPage() {
  const [params] = useSearchParams(), navigate = useNavigate(), location = useLocation()
  const { held, failed, retry } = useDeal(params.get('deal'))
  const wanted = params.get('deal'), [read, setRead] = useState('')
  const [panel, setPanel] = useState<{ id: PanelId; arg?: string } | null>(null)
  const open = useCallback((id: PanelId, arg?: string) => setPanel({ id, arg }), [])
  /* before the stage is ready the page already stands in the opening's light */
  useLayoutEffect(() => rest(START), [])
  const made = useRef<{ key: unknown[]; f: Facts; study: Study; rows: Row[] | null } | null>(null)
  const title = held && held.lib.deals.find((d) => d.id === held.det.id)!
  useEffect(() => { document.title = title ? `${title.acquirer} buys ${title.target} | ValueDelta` : 'ValueDelta' }, [title])
  /* a new deal starts at the first scene with the heading in focus */
  const follow = useCallback((id: string) => {
    setPanel(null)
    store.set({ ...store.get(), price: 5, mix: null, tested: false, limits: 'reference', conditions: 'expected', basis: 'full', alone: false, year: null, outcome: 0, peek: null }, { ms: 0 })
    navigate(`/?deal=${id}`, { state: { start: true } })
  }, [navigate])
  const started = useRef('')
  useEffect(() => {
    if (!title || !(location.state as { start?: boolean } | null)?.start || started.current === location.key) return
    started.current = location.key
    requestAnimationFrame(() => document.getElementById('price-h')?.focus({ preventScroll: true }))
  }, [title, location])
  if (failed) return (
    <><Header /><main id="content" className="fault"><h1>The deal figures could not be loaded</h1><p>The story needs the stored figures for this deal. Check the connection, then try again.</p><button type="button" className="act main" onClick={retry}>Try again</button></main></>
  )
  if (!held || !title) return <><Header /><main id="content" className="fault" aria-busy="true"><h1>{wanted && wanted !== 'mksi-newp' ? 'How much could the buyer afford to pay?' : 'How much could MKS afford to pay?'}</h1><p role="status">Loading the deal figures</p></main></>
  const key = [held.lib, held.det, held.all, held.grid]
  if (!made.current || made.current.key.some((k, i) => k !== key[i])) {
    const rows = held.grid ? rowsOf(held.grid, title.price) : null
    made.current = { key, f: factsOf(title, held.det, rows), study: studyOf(held.lib, held.all), rows }
  }
  const { f, study, rows } = made.current
  const P = panel && PANELS[panel.id]
  const lost = wanted && wanted !== f.d.id && read !== wanted && wanted !== held.det.id && !held.lib.deals.some((d) => d.counted && d.id === wanted)
  const other = lost ? held.lib.deals.find((d) => d.id === wanted) : undefined
  const fault = <div className="story-note" role="status"><p>The figures for other prices and other ways to pay could not be loaded. The rest of the story is complete.</p><button type="button" className="act" onClick={retry}>Try again</button></div>
  return (
    <>
      <a href="#price-h" className="vd-skip" onClick={(e) => { e.preventDefault(); document.getElementById('price-h')?.focus() }}>Skip to the story</a>
      <Header f={f} open={open} />
      {lost && <div className="story-note" role="status"><p>{other ? `${other.target} is outside the nine deals told as stories. Newport is shown instead.` : 'The deal in this link is not in the study. Newport is shown instead.'}</p>{other && <a className="act" href={`/deals/${other.id}`}>See {other.target}</a>}<button type="button" className="act" onClick={() => setRead(wanted)}>Close</button></div>}
      <main id="content" data-deal={f.d.id} data-grid={rows ? 'ready' : held.gridFailed ? 'failed' : 'waiting'}>
        <Story key={f.d.id} scenes={SCENES} f={f} study={study} rows={rows} fault={held.gridFailed ? fault : null} open={open} after={<After f={f} study={study} open={open} follow={follow} />} />
      </main>
      {panel && P && <Panel id={panel.id} close={() => setPanel(null)}><P f={f} study={study} rows={rows} lib={held.lib} grid={held.grid} details={held.all} arg={panel.arg} open={open} close={() => setPanel(null)} follow={follow} retry={retry} /></Panel>}
    </>
  )
}
