/* Five year-end positions about one zero rule. Below zero the field is deep. */
import { useWidth } from '../ui'

interface Line { name: string; values: (number | null)[]; dashed?: boolean }

export function Years(props: { lines: Line[]; format: (v: number) => string; label: string; height?: number; limit?: { value: number; text: string } }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const height = props.height ?? 320
  const known = props.lines.flatMap((l) => l.values).filter((v): v is number => v !== null)
  const hi = Math.max(0, props.limit?.value ?? 0, ...known), lo = Math.min(0, ...known), span = hi - lo || 1
  const top = 34, bottom = 56, n = 5
  const x = (i: number) => (width * (i + 0.5)) / n
  const y = (v: number) => top + ((height - top - bottom) * (hi - v)) / span
  const describe = `${props.label}. ${props.lines.map((l) => `${l.name}: ${l.values.map((v, i) => `year ${i + 1} ${v === null ? 'unavailable' : props.format(v)}`).join(', ')}`).join('. ')}.`
  const other = props.lines[1]
  return (
    <figure className="vd-years">
      <ul className="vd-key">
        {props.lines.map((l) => <li key={l.name}><i aria-hidden className={l.dashed ? 'p-dash' : 'p-solid'} />{l.name}</li>)}
      </ul>
      <div ref={ref}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={describe}>
            {lo < 0 && <rect x="0" y={y(0)} width={width} height={height - y(0)} fill="var(--veil)" />}
            {Array.from({ length: n }, (_, i) => {
              const v = props.lines[0]!.values[i]
              return (
                <g key={i}>
                  {v != null && <line x1={x(i)} x2={x(i)} y1={y(0)} y2={y(v)} stroke="var(--grid)" strokeWidth="2" />}
                  <text x={x(i)} y={height - 8} textAnchor="middle" fill="var(--soft)" fontSize="14">{width > 420 ? `Year ${i + 1}` : `Yr ${i + 1}`}</text>
                </g>
              )
            })}
            <line x1="0" x2={width} y1={y(0)} y2={y(0)} stroke="var(--ink)" strokeWidth="2" />
            {props.limit && (
              <>
                <line x1="0" x2={width} y1={y(props.limit.value)} y2={y(props.limit.value)} stroke="var(--loss)" strokeWidth="2" strokeDasharray="9 6" />
                <text x={width} y={y(props.limit.value) - 8} textAnchor="end" fill="var(--flag)" fontSize="14" fontWeight="600">{props.limit.text}</text>
              </>
            )}
            {props.lines.map((l) => (
              <g key={l.name}>
                <path
                  d={l.values.map((v, i) => (v === null ? '' : `${i === 0 || l.values[i - 1] === null ? 'M' : 'L'}${x(i)} ${y(v)}`)).join('')}
                  fill="none" stroke={l.dashed ? 'var(--line)' : 'var(--ink)'} strokeWidth={l.dashed ? 2.5 : 4} strokeDasharray={l.dashed ? '7 6' : undefined}
                />
                {l.values.map((v, i) => v !== null && <rect key={i} x={x(i) - (l.dashed ? 4 : 6)} y={y(v) - (l.dashed ? 4 : 6)} width={l.dashed ? 8 : 12} height={l.dashed ? 8 : 12} fill={l.dashed ? 'var(--line)' : 'var(--ink)'} />)}
              </g>
            ))}
            {props.lines[0]!.values.map((v, i) => v !== null && (
              <text key={i} x={x(i)} y={(other?.values[i] ?? -Infinity) > v ? y(v) + 30 : y(v) - 16} textAnchor="middle" fill="var(--ink)" className="vd-n" fontSize={width > 520 ? 22 : 13} fontWeight="700" stroke="var(--field)" strokeWidth="5" paintOrder="stroke">
                {props.format(v)}
              </text>
            ))}
          </svg>
        )}
      </div>
    </figure>
  )
}

/** Costs of combining and annual savings, paired from one dollar baseline. */
export function Pairs({ savings, costs, format }: { savings: number[]; costs: number[]; format: (v: number) => string }) {
  const top = Math.max(1, ...savings, ...costs)
  return (
    <figure className="vd-pairs">
      <ul className="vd-key"><li><i aria-hidden className="p-debt" />Saved that year</li><li><i aria-hidden className="p-fees" />Spent to combine</li></ul>
      <ol aria-label={savings.map((s, i) => `Year ${i + 1}: saved ${format(s)}, spent ${format(costs[i]!)}`).join('. ')}>
        {savings.map((s, i) => (
          <li key={i}>
            <div aria-hidden>
              <span className="p-debt" style={{ height: `${(100 * s) / top}%` }} />
              <span className="p-fees" style={{ height: `${(100 * costs[i]!) / top}%` }} />
            </div>
            <b>{format(s)}</b>
            <small>Year {i + 1}</small>
          </li>
        ))}
      </ol>
    </figure>
  )
}
