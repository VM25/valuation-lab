/* The three sources of money, each drawn as one corner of the triangle of ways to pay:
   two strokes, open on the third side. Cash is the lower left corner, borrowing the lower right,
   new shares the top. Every symbol fills the same box, size wide and 0.866 × size high, whose
   top left is (x, y). */
import type { Poly } from './engine'
import type { Source } from './facts'

export const SYMBOL_NAME: Record<Source, string> = { cash: 'symCash', debt: 'symDebt', stock: 'symStock' }
export const SYMBOL_RISE = Math.sqrt(3) / 2

export function symbol(source: Source, x: number, y: number, size: number): Poly {
  const h = size * SYMBOL_RISE
  const pts = source === 'cash' ? [x + size / 2, y, x, y + h, x + size, y + h]
    : source === 'debt' ? [x + size / 2, y, x + size, y + h, x, y + h]
    : [x, y + h, x + size / 2, y, x + size, y + h]
  return { k: 'poly', pts, closed: false, fill: 'none', stroke: 'white', sw: Math.max(2, size * 0.14) }
}
