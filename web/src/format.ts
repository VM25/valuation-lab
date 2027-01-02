/* Wording helpers for the supporting pages and panels, on top of the story's facts. */
import { money, moneyLong } from './story/facts'
import type { Deal, Mix } from './types'

export const buyerName = (d: Deal) => (d.id === 'mksi-newp' ? 'MKS' : d.acquirer)
/** Dollar estimates are whole millions. */
export const about = (n: number) => `about ${money(n, 0)}`
export const aboutLong = (n: number) => `about ${moneyLong(n, 0)}`
/** The estimated maximum as a multiple of the agreed price, rounded down. */
export const floorMultiple = (m: number) => (Math.floor(m * 100 + 1e-6) / 100).toFixed(2)
export const ratio = (n: number | null, d = 2) => (n === null ? 'Unavailable' : `${n.toFixed(d)} times`)
export const perShare = (n: number) => `${n < 0 ? '\u2212' : ''}$${Math.abs(n).toFixed(2)}`
export const splitText = (m: Mix, d = 1) => `${m[0].toFixed(d)} / ${m[1].toFixed(d)} / ${m[2].toFixed(d)}%`
