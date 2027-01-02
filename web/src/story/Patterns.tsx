const Fade = ({ id, a, b, ...at }: { id: string; a: string; b: string; x1: number | string; y1: number | string; x2: number | string; y2: number | string; gradientUnits?: 'userSpaceOnUse' }) =>
  <linearGradient id={id} {...at}><stop stopColor={`var(--${a})`} /><stop offset="1" stopColor={`var(--${b})`} /></linearGradient>

/** Fills for the drawings. The price and everything adverse are each one lit surface across the whole drawing, however many
    shapes they fill. Fees and uncertain amounts keep their lines. */
export function Patterns({ id, W, H, m = 0 }: { id: string; W: number; H: number; m?: number }) {
  const across = { gradientUnits: 'userSpaceOnUse' as const }
  return (
    <defs>
      <Fade id={`${id}white`} a="strip" b="strip2" {...across} x1={m} y1="0" x2={W - m} y2="0" />
      <Fade id={`${id}loss`} a="loss" b="loss2" {...across} x1={W * 0.3} y1={H * 0.15} x2={W * 0.94} y2={H * 0.85} />
      <Fade id={`${id}figure`} a="fig" b="fig2" x1="0" y1="0" x2="1" y2="1" />
      <Fade id={`${id}alarm`} a="flag" b="flag2" x1="0" y1="0" x2="1" y2="1" />
      <pattern id={`${id}fees`} width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="var(--cash)" /><rect x="3.5" width="2.5" height="6" fill="var(--on)" />
      </pattern>
      <pattern id={`${id}unsure`} width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="var(--debt)" /><rect y="4.5" width="8" height="3.5" fill="var(--on)" />
      </pattern>
    </defs>
  )
}
