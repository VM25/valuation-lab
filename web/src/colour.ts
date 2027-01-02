/* ---------- colour arithmetic ---------- */
type Lab = [number, number, number]
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const known = new Map<string, Lab>()
function lab(hex: string): Lab {
  let out = known.get(hex)
  if (!out) {
    const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as Lab
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    out = [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
    known.set(hex, out)
  }
  return out
}
/** Even steps to the eye. Round the wheel, lime reaches red by way of yellow and orange and stays clean;
    straight across, it would pass through tan. */
export function between(a: string, b: string, t: number, round = false): string {
  if (a === b || t <= 0) return a
  if (t >= 1) return b
  const A = lab(a), B = lab(b)
  let [L, x, y] = A.map((v, i) => v + (B[i]! - v) * t) as Lab
  const ca = Math.hypot(A[1], A[2]), cb = Math.hypot(B[1], B[2])
  if (round && ca > 0.03 && cb > 0.03) {
    const ha = Math.atan2(A[2], A[1]), turn = ((Math.atan2(B[2], B[1]) - ha + 3 * Math.PI) % (2 * Math.PI)) - Math.PI, c = ca + (cb - ca) * t
    /* a long way round stays bright: without the lift, coral reaches green through sand */
    const lift = (Math.abs(turn) / Math.PI) * Math.sin(Math.PI * t), full = c + 0.05 * lift
    L += 0.05 * lift; x = full * Math.cos(ha + turn * t); y = full * Math.sin(ha + turn * t)
  }
  const l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (L - 0.0894841775 * x - 1.291485548 * y) ** 3
  return `#${[4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('')}`
}
/** the angle between two colours on the wheel, in degrees. Near-neutrals sit beside everything. */
export function apart(a: string, b: string): number {
  const A = lab(a), B = lab(b)
  if (Math.hypot(A[1], A[2]) < 0.02 || Math.hypot(B[1], B[2]) < 0.02) return 0
  const turn = Math.abs(Math.atan2(A[2], A[1]) - Math.atan2(B[2], B[1])) * (180 / Math.PI)
  return Math.min(turn, 360 - turn)
}
export const light = (hex: string) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0)
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
