/* The 66 ways to pay, on the story's own triangle geometry. */
import { type KeyboardEvent, useRef } from 'react'
import { CELLS, OUTCOME, type Outcome, mixKey, mixWords, outcomeOf, pct, signed } from '../story/facts'
import { triangle } from '../story/geometry'
import { Patterns } from '../story/Patterns'
import type { Mix, Point, Tolerance } from '../types'
import { useWidth } from '../ui'

export type View = 'limits' | 'average' | 'loss'

const BANDS = {
  average: [
    ['p-loss2', 'var(--loss)', 'loses 5% or more', (v: number) => v <= -5],
    ['p-loss3', 'var(--loss3)', 'loses under 5%', (v: number) => v < 0],
    ['p-ice', 'var(--debt)', 'gains under 10%', (v: number) => v < 10],
    ['p-pale', 'var(--cash)', 'gains 10% or more', () => true],
  ],
  loss: [
    ['p-pale', 'var(--cash)', 'under 10%', (v: number) => v < 10],
    ['p-ice', 'var(--debt)', '10% to 20%', (v: number) => v < 20],
    ['p-loss3', 'var(--loss3)', '20% to 30%', (v: number) => v < 30],
    ['p-loss2', 'var(--loss)', '30% or more', () => true],
  ],
} as const

const band = (view: 'average' | 'loss', v: number) => BANDS[view].find((b) => b[3](v))!
const STEPS: Record<string, [number, number, number][]> = {
  ArrowRight: [[-10, 10, 0]],
  ArrowLeft: [[10, -10, 0]],
  ArrowUp: [[-10, 0, 10], [0, -10, 10]],
  ArrowDown: [[10, 0, -10], [0, 10, -10]],
}

function hex(x: number, y: number, r: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6
    return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')
}

function Cell({ outcome, x, y, r, id }: { outcome: Outcome; x: number; y: number; r: number; id: string }) {
  if (outcome === 'unfunded') return <polygon points={hex(x, y, r - 1.5)} fill="transparent" stroke="var(--line)" strokeWidth="1.5" strokeDasharray={`${r * 0.32} ${r * 0.2}`} />
  return (
    <g>
      <polygon points={hex(x, y, r)} fill={outcome === 'met' ? 'var(--cash)' : outcome === 'crossed' ? `url(#${id}loss)` : 'var(--debt)'} />
      {outcome === 'met' && <polygon points={hex(x, y, r * 0.26)} fill="var(--on)" />}
      {outcome === 'close' && <rect x={x - r * 0.48} y={y - r * 0.11} width={r * 0.96} height={r * 0.22} fill="var(--on)" />}
    </g>
  )
}

const mark = (x: number, y: number, d: number) => `M${x} ${y - d}L${x + d} ${y}L${x} ${y + d}L${x - d} ${y}Z`

export function CellKey({ view, actual }: { view: View; actual: boolean }) {
  const swatch = (outcome: Outcome) => (
    <svg aria-hidden width="22" height="22" viewBox="-11 -11 22 22"><Patterns id="k" W={22} H={22} /><Cell outcome={outcome} x={0} y={0} r={10.5} id="k" /></svg>
  )
  return (
    <ul className="vd-key">
      {view === 'limits'
        ? (Object.keys(OUTCOME) as Outcome[]).map((o) => <li key={o}>{swatch(o)}{OUTCOME[o]}</li>)
        : BANDS[view].map((b) => <li key={b[2]}><i aria-hidden className={b[0]} />{view === 'loss' ? `Chance of loss ${b[2]}` : `Average ${b[2]}`}</li>)}
      {view !== 'limits' && <li>{swatch('unfunded')}{OUTCOME.unfunded}</li>}
      {actual && <li><svg aria-hidden width="22" height="22" viewBox="-11 -11 22 22"><path d={mark(0, 0, 8)} fill="var(--on)" stroke="var(--ink)" strokeWidth="2.5" /></svg>Nearest to planned terms</li>}
    </ul>
  )
}

export function Cells(props: {
  points: Point[]
  view: View
  limits: Tolerance
  selected: Mix
  actual: Mix | null
  onSelect: (mix: Mix, byKey: boolean) => void
  /** deal, price step and set of limits the drawing shows */
  at?: string
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const svg = useRef<SVGSVGElement>(null)
  const size = Math.min(width, 760)
  const label = size < 420 ? 13 : 16
  const head = label + 14
  const t = triangle({ x: 2, y: head, w: size - 4, h: (size - 4) * 0.9 })
  const bottom = t.box.y + t.box.h
  const byKey = new Map(props.points.map((p) => [mixKey(p.mix), p]))
  const chosen = mixKey(props.selected)

  const move = (e: KeyboardEvent) => {
    const now = props.selected.map(Math.round) as Mix
    let next: Mix | undefined
    if (e.key === 'Home' || e.key === 'End') {
      const level = CELLS.filter((c) => c.mix[2] === now[2])
      next = level[e.key === 'Home' ? 0 : level.length - 1]!.mix
    } else {
      next = (STEPS[e.key] ?? []).map((s) => now.map((v, i) => v + s[i]!) as Mix).find((m) => m.every((v) => v >= 0 && v <= 100))
    }
    if (STEPS[e.key] || e.key === 'Home' || e.key === 'End') e.preventDefault()
    if (!next) return
    props.onSelect(next, true)
    svg.current?.querySelector<SVGGElement>(`[data-mix="${mixKey(next)}"]`)?.focus({ preventScroll: true })
  }

  const describe = (p: Point) =>
    p.unfunded
      ? `${mixWords(p.mix)}: could not be funded`
      : `${mixWords(p.mix)}: ${OUTCOME[outcomeOf(p, props.limits)].toLowerCase()}, average change ${signed(p.average)}, chance of losing value ${pct(p.loss)}`
  const ring = t.at(props.selected)
  return (
    <div ref={ref} className="vd-cells" data-at={props.at}>
      {width > 0 && (
        <svg ref={svg} width={size} height={bottom + head + 4} role="radiogroup" aria-label="Ways to pay, in steps of ten percentage points. Arrow keys move between the choices." onKeyDown={move}>
          <Patterns id="vc" W={size} H={bottom + head + 4} />
          <g fill="var(--ink)" fontSize={label} fontWeight="600" aria-hidden>
            <text x={t.cx} y={label} textAnchor="middle">All new shares</text>
            <text x={t.box.x} y={bottom + head - 2}>All cash</text>
            <text x={t.box.x + t.box.w} y={bottom + head - 2} textAnchor="end">All borrowing</text>
          </g>
          {CELLS.map((c) => {
            const p = byKey.get(c.key)!, { x, y } = t.at(c.mix), on = c.key === chosen
            const value = p.unfunded || props.view === 'limits' ? null : props.view === 'loss' ? p.loss : p.average
            return (
              <g key={c.key} data-mix={c.key} role="radio" aria-checked={on} aria-label={describe(p)} tabIndex={on ? 0 : -1} onClick={() => props.onSelect(c.mix, false)}>
                <polygon points={hex(x, y, t.pitch / Math.sqrt(3))} fill="transparent" />
                {p.unfunded || value === null ? (
                  <Cell outcome={p.unfunded ? 'unfunded' : outcomeOf(p, props.limits)} x={x} y={y} r={t.r} id="vc" />
                ) : (
                  <>
                    <polygon points={hex(x, y, t.r)} fill={band(props.view as 'loss', value)[1]} />
                    <text x={x} y={y + 4.5} textAnchor="middle" fill="var(--on)" fontSize={t.pitch < 40 ? 12 : 14} fontWeight="700">
                      {`${value < 0 && Math.round(value) ? '\u2212' : ''}${Math.abs(Math.round(value))}`}
                    </text>
                  </>
                )}
              </g>
            )
          })}
          {props.actual && (() => {
            const a = t.at(props.actual)
            return <path aria-hidden pointerEvents="none" d={mark(a.x, a.y, t.r * 0.5)} fill="var(--on)" stroke="var(--ink)" strokeWidth="2.5" />
          })()}
          <g aria-hidden pointerEvents="none" fill="none">
            <polygon points={hex(ring.x, ring.y, t.pitch / Math.sqrt(3) + 3)} stroke="var(--on)" strokeWidth="7" />
            <polygon points={hex(ring.x, ring.y, t.pitch / Math.sqrt(3) + 3)} stroke="var(--ink)" strokeWidth="3.5" />
          </g>
        </svg>
      )}
    </div>
  )
}
