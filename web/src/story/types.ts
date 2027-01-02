import type { ReactNode } from 'react'
import type { Frame, Passage } from './engine'
import type { Facts, Row, Study } from './facts'
import type { StoryState } from './store'

export interface Box { x: number; y: number; w: number; h: number }
export interface View {
  W: number
  H: number
  /** first free pixel under the header, and the top of the chapter links */
  top: number
  bottom: number
  /** outer margin */
  m: number
  /** words above, drawing below. True on phones, upright tablets and in the still version */
  stacked: boolean
  /** each beat is its own figure in normal document flow: short windows, high zoom */
  still: boolean
}
/** Everything a frame may depend on. A frame reads nothing else. */
export interface Ctx extends View {
  f: Facts
  study: Study
  /** eleven stored prices, null until loaded */
  rows: Row[] | null
  s: StoryState
  /** measured box of a words slot of this scene, zero height when absent */
  slot: (name: string) => Box
  /** lowest edge of the words above the drawing, across several scenes that share one drawing */
  low: (scenes: string[]) => number
  /** stacked only: free box for the drawing between the words above and the words below */
  free: Box
}
export interface Beat {
  id: string
  /** scroll distance into this beat and the distance it rests, both in stage heights */
  travel: number
  hold: number
  /** default windows for the passage INTO this beat */
  passage?: Passage
  frame: (c: Ctx) => Frame
  /** still version only: figure height as a share of its width, default 0.62 */
  ratio?: number
}
export interface Place { x: number; y: number; w: number; /** y is the lower edge */ foot?: boolean; right?: boolean }
export interface Words { f: Facts; study: Study; rows: Row[] | null; s: StoryState; open: (id: PanelId, arg?: string) => void; go: (id: string) => void }
export interface Piece {
  /** slot name. 'head' always holds the question. 'foot' is docked at the lower edge when stacked */
  slot: string
  node: ReactNode
  /** beats in which these words are shown, all beats when absent */
  beats?: string[]
  /** pieces of one slot and one group share the same place and replace one another */
  group?: string
  /** true for anything that can be pressed or focused. Inert while its beat is away */
  controls?: boolean
}
export interface Scene {
  id: string
  chapter: Chapter
  /** may depend on the deal, never on the window or the state */
  beats: (f: Facts) => Beat[]
  question: (w: Words) => ReactNode
  /** quieter heading size, for scenes led by a large figure */
  small?: boolean
  pieces: (w: Words) => Piece[]
  /** wide screens only. Slots without a place follow 'head' */
  place: (v: View) => Record<string, Place>
  /** words for a screen reader: what the picture shows, with current values */
  describe: (w: Words) => string
  /** HTML laid exactly over the drawing, for native controls that belong to marks */
  overlay?: (c: Ctx, w: Words) => ReactNode
  /** a mark with `hit` was pressed */
  onHit?: (value: string, c: Ctx) => void
  onHover?: (value: string | null) => void
}
export type Chapter = 'Purchase' | 'Financing' | 'Risk' | 'Price' | 'Results'
export const CHAPTERS: [Chapter, string][] = [['Purchase', 'price'], ['Financing', 'sources'], ['Risk', 'plan'], ['Price', 'mixes'], ['Results', 'comparison']]
export type PanelId =
  | 'deals' | 'scenes' | 'risk' | 'value' | 'closing' | 'plan5' | 'savings' | 'better' | 'outcomes' | 'tests' | 'why' | 'maximum' | 'compare' | 'later' | 'sources'
