/* Twenty tracks from a common zero, worst at the top, the same figure as the outcomes scene. */
import { pct, signed } from '../story/facts'
import { signedScale } from './Strips'

export function Groups(props: { groups: number[]; plan?: number; limit?: number; selected?: number; onSelect?: (i: number) => void; compact?: boolean }) {
  const { groups, plan, limit } = props
  const scale = signedScale([...groups, plan ?? 0, limit ?? 0])
  const losses = groups.filter((g) => g < 0).length
  return (
    <figure className={`vd-groups${props.compact ? ' compact' : ''}`}>
      <div
        className="vd-tracks"
        role="img"
        aria-label={`Average change in shareholder value in each twentieth of possible outcomes: worst ${signed(groups[0]!)}, best ${signed(groups.at(-1)!)}, ${losses} of the twenty below zero.`}
      >
        {groups.map((g, i) => (
          <div key={i} className={props.selected === undefined || props.selected === i ? undefined : 'dim'} onClick={props.onSelect && (() => props.onSelect!(i))}>
            <span className={g < 0 ? 'p-loss' : 'p-debt'} style={scale.bar(g)} />
          </div>
        ))}
        <i className="vd-zero" style={{ left: `${scale.zero}%` }} />
        {plan !== undefined && <i className="vd-plan" style={{ left: `${scale.x(plan)}%` }} />}
        {limit !== undefined && <i className="vd-limit" style={{ left: `${scale.x(limit)}%` }} />}
      </div>
      <figcaption>
        <p><span>Worst 5% of outcomes</span><b>{signed(groups[0]!)}</b></p>
        <p><span>Best 5%</span><b>{signed(groups.at(-1)!)}</b></p>
      </figcaption>
      <ul className="vd-key">
        <li><i aria-hidden className="p-seam" />No change</li>
        {plan !== undefined && <li><i aria-hidden className="p-plan" />On plan, {signed(plan)}</li>}
        {limit !== undefined && <li><i aria-hidden className="p-limit" />Loss limit for the worst group, {pct(-limit, 0)}</li>}
      </ul>
    </figure>
  )
}
