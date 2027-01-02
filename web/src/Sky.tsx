import { useLayoutEffect, useRef } from 'react'
import { join } from './light'

/** The ground of every page: two copies, so that one colour can rise over another. */
export function Sky({ place = '' }: { place?: 'head' | 'foot' | '' }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => join(ref.current!), [])
  return place ? <div className={`sky-slot ${place}`} aria-hidden="true"><div className="sky" ref={ref}><i /><i /></div></div> : <div className="sky whole" aria-hidden="true" ref={ref}><i /><i /></div>
}
