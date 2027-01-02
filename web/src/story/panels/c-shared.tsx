/* Words shared by panels deals, compare and later. */
import type { Deal } from '../../types'
import { list, money, TEST } from '../facts'

export const estimateOf = (d: Deal) =>
  d.paid.reference === 'undetermined' || d.base.limit.reference.multiple === null ? null : d.price * d.base.limit.reference.multiple
export const versus = (d: Deal) =>
  d.paid.reference === 'above' ? 'Paid above the estimate' : d.paid.reference === 'within' ? 'Paid within the estimate' : 'Uncertain: the buyer\u2019s share price was estimated'
export const about = (v: number) => `about ${money(v, 0)}`
export const crossedWords = (d: Deal) => list(d.base.broken.reference.map((c) => TEST[c].short))
