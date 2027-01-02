/* Three records stay apart. Planned terms and the estimated maximum come from the export and are never
   written here. Only "my test" and the reading aids below change when a visitor acts. */
import { useSyncExternalStore } from 'react'
import type { Mix, Tolerance } from '../types'
import { PAID } from './facts'

export interface StoryState {
  /** my test: index into the eleven stored prices, and a split in tens, null until a visitor chooses one */
  price: number
  mix: Mix | null
  /** true once a visitor has moved the price or chosen a split */
  tested: boolean
  limits: Tolerance
  conditions: string
  /** reading aids */
  basis: 'full' | 'purchase'
  alone: boolean
  year: number | null
  outcome: number
  peek: string | null
}
export const FRESH: StoryState = { price: PAID, mix: null, tested: false, limits: 'reference', conditions: 'expected', basis: 'full', alone: false, year: null, outcome: 0, peek: null }

/** How a change reaches the picture: length in ms, and the cell a wave starts from */
export interface Change { ms: number; wave?: string }
let state = FRESH
const watchers = new Set<(c: Change) => void>()
export const store = {
  get: () => state,
  set(patch: Partial<StoryState>, change: Change = { ms: 480 }) {
    state = { ...state, ...patch }
    for (const w of watchers) w(change)
  },
  reset() { store.set(FRESH) },
  /** Price back to paid, expected conditions, Reference limits, original example. */
  resetTest() { store.set({ price: PAID, mix: null, tested: false, limits: 'reference', conditions: 'expected', peek: null }) },
  watch(fn: (c: Change) => void) { watchers.add(fn); return () => { watchers.delete(fn) } },
}
export const useStory = () => useSyncExternalStore((f) => store.watch(f), store.get)
