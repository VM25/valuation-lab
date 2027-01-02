import type { Facts } from './facts'
import type { Beat, Scene } from './types'

export interface Stop { beat: Beat; scene: number; index: number; start: number; end: number; arrive: number }
/** Positions are in stage heights from the top of the story. */
export function timelineOf(scenes: Scene[], f: Facts) {
  const stops: Stop[] = []
  let at = 0
  scenes.forEach((scene, i) => {
    for (const beat of scene.beats(f)) {
      const arrive = at
      const start = stops.length ? at + beat.travel : 0
      const end = start + beat.hold
      stops.push({ beat, scene: i, index: stops.length, arrive, start, end })
      at = end
    }
  })
  const first = (i: number) => stops.find((s) => s.scene === i)!
  const last = (i: number) => stops.findLast((s) => s.scene === i)!
  return {
    stops, length: at, first, last,
    /** resting beat k, or the passage from k to k + 1 at u */
    locate(p: number): { k: number; u: number } {
      let k = stops.length - 1
      while (k > 0 && p < stops[k]!.start) k--
      const s = stops[k]!, next = stops[k + 1]
      if (!next || p <= s.end) return { k, u: 0 }
      return { k, u: (p - s.end) / (next.start - s.end) }
    },
    sceneAt(p: number) { const { k, u } = this.locate(p); return stops[u > 0.5 ? k + 1 : k]!.scene },
    /** a comfortable reading position inside a beat */
    rest(k: number) { const s = stops[k]!; return s.start + Math.min(0.12, (s.end - s.start) / 2) * (k ? 1 : 0) },
  }
}
export type Timeline = ReturnType<typeof timelineOf>
