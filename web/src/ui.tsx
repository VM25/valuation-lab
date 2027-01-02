/* Pieces shared by the supporting pages and the panels. */
import { Component, type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Header } from './Header'
import { REPOSITORY, TOLERANCE, TOLERANCES } from './words'
import type { Tolerance } from './types'

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title === 'ValueDelta' ? title : `${title} | ValueDelta`
  }, [title])
}

export function useWidth<T extends Element>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const watch = new ResizeObserver(([e]) => e && setWidth(e.contentRect.width))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return [ref, width] as const
}

/** The field turns deep half way down the element marked data-seam, as in the opening scene. In a list of
    named rows it turns just above that row, so the edge never runs through a name. */
export function Horizon({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seam, setSeam] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    const place = () => {
      const mark = el.querySelector('[data-seam]')
      if (!mark) return setSeam(0)
      const row = mark.closest('li'), a = el.getBoundingClientRect(), b = (row ?? mark).getBoundingClientRect()
      setSeam(row ? b.top - a.top - 6 : b.top - a.top + b.height / 2)
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(el)
    void document.fonts.ready.then(place)
    return () => watch.disconnect()
  })
  return (
    <div ref={ref} className={`vd-horizon ${className}`} style={{ '--seam': `${seam}px` } as CSSProperties}>
      {children}
    </div>
  )
}

/** A supporting page: question and answer on the ground, everything else from the strip downwards. */
export function Page(props: { question: ReactNode; answer: ReactNode; above?: ReactNode; lead: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="vd-sky">
        {props.above}
        <div className="vd-ask">
          <h1>{props.question}</h1>
          <div className="vd-answer">{props.answer}</div>
        </div>
      </div>
      <Horizon>
        <div className="vd-lead">{props.lead}</div>
        <div className="vd-body">{props.children}</div>
      </Horizon>
    </>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="vd">
      <a href="#content" className="vd-skip">Skip to content</a>
      <Header />
      <main id="content" tabIndex={-1}>{children}</main>
      <footer className="vd-foot">
        <nav aria-label="More">
          <Link to="/">The story</Link>
          <Link to="/lab">Transaction lab</Link>
          <Link to="/assumptions">Assumptions and sources</Link>
          <a href={REPOSITORY}>Code and figures on GitHub</a>
        </nav>
        <p>Completed acquisitions and estimated outcomes, in US dollars. Not investment advice.</p>
      </footer>
    </div>
  )
}

export function Section(props: { id?: string; title: ReactNode; lede?: ReactNode; children?: ReactNode; story?: { deal: string; scene: string } | null }) {
  return (
    <section id={props.id} className="vd-section">
      <div className="vd-section-head">
        <h2>{props.title}</h2>
        {props.lede && <p className="vd-lede">{props.lede}</p>}
        {props.story && <StoryLink {...props.story} />}
      </div>
      <div className="vd-section-body">{props.children}</div>
    </section>
  )
}

export function StoryLink({ deal, scene, children = 'See this in the story' }: { deal: string; scene: string; children?: ReactNode }) {
  return <Link className="vd-more" to={`/?deal=${deal}#${scene}`}>{children}</Link>
}

export function Pick<T extends string>(props: {
  name: string
  legend: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="vd-pick">
      <legend>{props.legend}</legend>
      <div>
        {props.options.map(([id, label]) => (
          <label key={id}>
            <input type="radio" name={props.name} checked={props.value === id} onChange={() => props.onChange(id)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function LimitPick(props: { name: string; value: Tolerance; onChange: (t: Tolerance) => void }) {
  return <Pick legend="Set of limits" options={TOLERANCES.map((t) => [t, TOLERANCE[t]] as const)} {...props} />
}

export function Facts({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="vd-facts">
      {items.map(([name, value], i) => (
        <div key={i}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A value beyond its limit: filled swatch on screen, the word for assistive technology and in the key. */
export function Mark({ bad, children }: { bad: boolean; children: ReactNode }) {
  if (!bad) return <>{children}</>
  return (
    <span className="vd-x">
      <i aria-hidden className="p-loss" />
      {children}
      <span className="vd-sr">, crossed</span>
    </span>
  )
}

export function MarkKey() {
  return (
    <ul className="vd-key">
      <li><i aria-hidden className="p-loss" />Crossed the limit</li>
    </ul>
  )
}

/** Long supporting matter behind a summary that states the finding: closed on phones, open on wide screens. */
export function Fold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open] = useState(() => window.matchMedia('(min-width: 900px)').matches)
  return (
    <details className="vd-fold" open={open}>
      <summary>{summary}</summary>
      <div>{children}</div>
    </details>
  )
}

/** First column is the row heading and wraps. `short` heads are drawn on narrow screens; the full ones are still read out. */
export function Table(props: { caption: string; head: string[]; short?: string[]; rows: ReactNode[][]; foot?: ReactNode[]; hidden?: boolean; mark?: number }) {
  const cells = (row: ReactNode[]) => row.map((cell, i) => (i === 0 ? <th scope="row" key={i}>{cell}</th> : <td key={i}>{cell}</td>))
  return (
    <table className="vd-table">
      <caption className={props.hidden ? 'vd-sr' : undefined}>{props.caption}</caption>
      <thead>
        <tr>
          {props.head.map((h, i) => (
            <th scope="col" key={i}>
              {props.short ? <><span className="vd-long">{h}</span><span className="vd-short" aria-hidden>{props.short[i]}</span></> : h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {props.rows.map((row, r) => (
          <tr key={r} className={props.mark === r ? 'vd-marked' : undefined}>{cells(row)}</tr>
        ))}
      </tbody>
      {props.foot && (
        <tfoot>
          <tr>{cells(props.foot)}</tr>
        </tfoot>
      )}
    </table>
  )
}

export function Loading({ what = 'Loading the deal figures' }: { what?: string }) {
  return (
    <div className="vd-wait" role="status">
      <span />
      <p>{what}</p>
    </div>
  )
}

interface Guard {
  failed: boolean
}
export class Boundary extends Component<{ children: ReactNode }, Guard> {
  state: Guard = { failed: false }
  static getDerivedStateFromError(): Guard {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="vd-sky" role="alert">
        <h1>These figures could not be loaded</h1>
        <div className="vd-answer"><p>The page needs the stored figures. Check the connection, then reload.</p></div>
        <button type="button" className="vd-act" onClick={() => window.location.reload()}>Reload</button>
      </div>
    )
  }
}
