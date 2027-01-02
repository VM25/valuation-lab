/* The story's strip, in HTML: parts drawn to one scale, the cut, and signed lengths about zero. */
import type { CSSProperties, ReactNode } from 'react'
import { money, signed } from '../story/facts'

export type Paint = 'price' | 'pale' | 'fees' | 'cash' | 'debt' | 'stock' | 'loss' | 'unsure' | 'line'

export function Key({ items }: { items: [Paint | 'seam' | 'plan' | 'loss3', string][] }) {
  return (
    <ul className="vd-key">
      {items.map(([paint, text]) => (
        <li key={text}><i aria-hidden className={`p-${paint}`} />{text}</li>
      ))}
    </ul>
  )
}

export interface Part { name: string; value: number; paint: Paint; text?: string }

/** Parts of a total on a shared scale. Amounts are listed below so slivers stay readable. */
export function PartsStrip(props: { title: string; parts: Part[]; scale?: number; seam?: boolean; format?: (n: number) => string; note?: ReactNode }) {
  const total = props.parts.reduce((s, p) => s + p.value, 0), scale = props.scale ?? total, format = props.format ?? money
  return (
    <figure className="vd-parts">
      <figcaption><span>{props.title}</span><b>{format(total)}</b></figcaption>
      <div className="vd-strip" data-seam={props.seam || undefined} role="img" aria-label={`${props.title}: ${props.parts.map((p) => `${p.name} ${format(p.value)}`).join(', ')}`}>
        {props.parts.map((p) => p.value > 0 && <span key={p.name} className={`p-${p.paint}`} style={{ width: `${(100 * p.value) / scale}%` }} />)}
      </div>
      <dl>
        {props.parts.map((p) => (
          <div key={p.name}>
            <dt><i aria-hidden className={`p-${p.paint}`} />{p.name}</dt>
            <dd>{p.text ?? format(p.value)}</dd>
          </div>
        ))}
      </dl>
      {props.note}
    </figure>
  )
}

/** Agreed price against the estimated maximum, as in the reveal: the short end is cut off and set down. */
export function CutStrip(props: { price: number; maximum: number | null; paidLabel: string }) {
  const { price, maximum } = props, above = maximum !== null && price > maximum
  const scale = Math.max(price, maximum ?? 0), at = (n: number) => `${(100 * n) / scale}%`
  const gap = maximum === null ? null : Math.abs(price - maximum)
  const label = maximum === null
    ? `${props.paidLabel} ${money(price)}. No estimated maximum is shown.`
    : `${props.paidLabel} ${money(price)}. Estimated maximum about ${money(maximum, 0)}. Difference about ${money(gap!, 0)}.`
  return (
    <figure className={`vd-cut${above ? ' above' : ''}`} role="img" aria-label={label} style={{ '--cut': at(maximum ?? price), '--price': at(price) } as CSSProperties}>
      <p className="vd-cut-top" aria-hidden><span>{props.paidLabel}</span><b>{money(price)}</b></p>
      <div className="vd-cut-bar" aria-hidden data-seam>
        <span className="p-price" style={{ width: above ? at(maximum) : at(price) }} />
        {above && <span className="p-loss vd-tip" style={{ left: at(maximum), width: at(gap!) }} />}
        {!above && maximum !== null && <span className="vd-ghost" style={{ left: at(price), width: at(gap!) }} />}
      </div>
      {maximum !== null && (
        <div className="vd-cut-under" aria-hidden>
          <i style={{ left: above ? at(maximum) : at(price), width: at(gap!) }} />
          <p className="vd-gap">
            <b>{money(above ? gap! : maximum, 0)}</b>
            <span>{above ? `more than the estimate of about ${money(maximum, 0)}` : `estimated maximum, about ${money(gap!, 0)} above the price`}</span>
          </p>
        </div>
      )}
    </figure>
  )
}

/** One domain for a set of signed values: where zero sits and how long each is. */
export function signedScale(values: number[]) {
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values), w = hi - lo || 1
  const x = (v: number) => (100 * (v - lo)) / w
  return { x, zero: x(0), bar: (v: number): CSSProperties => ({ left: `${x(Math.min(0, v))}%`, width: `${Math.abs(x(v) - x(0))}%` }) }
}
export function Signed({ value, scale, seam, label }: { value: number; scale: ReturnType<typeof signedScale>; seam?: boolean; label?: string }) {
  return (
    <div className="vd-signed" role="img" aria-label={label ?? signed(value)} data-seam={seam || undefined}>
      <span className={value < 0 ? 'p-loss' : 'p-debt'} style={scale.bar(value)} />
      <i style={{ left: `${scale.zero}%` }} />
    </div>
  )
}

/** Marks on one horizontal scale, with their words listed so nothing collides. */
export function Ruler(props: { max: number; marks: { at: number; kind: 'paid' | 'maximum' | 'even' | 'market'; label: string; text: string }[]; seam?: boolean }) {
  return (
    <figure className="vd-ruler">
      <div aria-hidden className="vd-ruler-line" data-seam={props.seam || undefined}>
        {props.marks.map((m) => <span key={m.label} className={`m-${m.kind}`} style={{ left: `${(100 * m.at) / props.max}%` }} />)}
      </div>
      <ul>
        {props.marks.map((m) => (
          <li key={m.label}><i aria-hidden className={`m-${m.kind}`} /><span>{m.label}</span><b>{m.text}</b></li>
        ))}
      </ul>
    </figure>
  )
}
