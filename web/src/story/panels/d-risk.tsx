/* Panels for the outcomes and risk limit scenes. */
import { Link } from 'react-router'
import { Groups } from '../../charts/Groups'
import { Tests, limitWords, readingWords, verdicts } from '../../charts/Limits'
import { Table } from '../../ui'
import { CASH_SHORTAGE, CLOSING, EBITDA, STRESS, TOLERANCE, TOLERANCES, TOLERANCE_NOTE } from '../../words'
import { TEST, TESTS, list, pct, signed, word } from '../facts'
import { store, useStory } from '../store'
import type { PanelProps } from '.'
import './d.css'

const range = (i: number) => (i === 0 ? 'Worst 5%' : i === 19 ? 'Best 5%' : `${i * 5}% to ${i * 5 + 5}%`)

export function OutcomesPanel({ f, lib }: PanelProps) {
  const s = useStory()
  const i = Math.min(19, Math.max(0, s.outcome || 0)), g = f.groups[i]!
  const pick = (n: number) => store.set({ outcome: n })
  const who = `${f.buyer}\u2019s original shareholders`
  return (
    <>
      <h2>Change in value in each group of outcomes</h2>
      <p className="lead" aria-live="polite">
        {i === 0 ? 'In the worst 5% of outcomes' : i === 19 ? 'In the best 5% of outcomes' : `In the outcomes ranked ${i * 5}% to ${i * 5 + 5}% from the worst`}, {who} would {g < 0 ? 'lose' : 'gain'} {pct(Math.abs(g))} on average.
      </p>
      <label className="d-pick">
        Group of outcomes
        <select value={i} onChange={(e) => pick(Number(e.target.value))}>
          {f.groups.map((v, n) => <option key={n} value={n}>{range(n)}: {signed(v)}</option>)}
        </select>
      </label>
      <Groups groups={f.groups} plan={f.plan} limit={lib.limits.reference.worst} selected={i} onSelect={pick} />
      <Table hidden caption="All twenty groups" head={['Outcomes, worst first', 'Average change']} mark={i} rows={f.groups.map((v, n) => [range(n), signed(v)])} />
      <h3>How the figures were estimated</h3>
      <p className="note">Each bar is the average change in value within one twentieth of the possible outcomes, as a share of {f.buyer}&rsquo;s value without the deal. The chance of losing value, {pct(f.loss)}, counts single outcomes below zero, not bars. <Link to={`/deals/${f.d.id}#risk`}>Full figures for {f.d.target}</Link></p>
    </>
  )
}

export function TestsPanel({ f, lib }: PanelProps) {
  const broken = f.d.base.broken.reference, set = lib.limits.reference
  const held = f.det.stress
  return (
    <>
      <h2>All six risk limits</h2>
      <p className="lead">
        {broken.length === 0 && f.original === 'unclear' ? 'No limit was clearly crossed, but the result is too close to call.' : broken.length === 0 ? 'The planned financing met all six Reference limits.' : `The planned financing crossed ${word(broken.length)} of six limits: ${list(broken.map((c) => TEST[c].short))}.`}
      </p>
      <Tests reading={f.d.base} limits={set} result={verdicts(broken)} />
      {f.d.closing.length > 0 && <p>Separately from the six limits, the planned closing left {list(f.d.closing.map((c) => CLOSING[c]!))}.</p>}
      <Table caption="The same results against all three sets" head={['Risk measure', 'Result', ...TOLERANCES.map((t) => TOLERANCE[t])]} rows={TESTS.map((c) => [
        TEST[c].name,
        readingWords(c, c === 'downside' ? f.d.base.worst : f.d.base[c]).replace(' loss', ''),
        ...TOLERANCES.map((t) => <span key={t} className={f.d.base.broken[t].includes(c) ? 'vd-out' : undefined}>{f.d.base.broken[t].includes(c) ? 'Crossed' : 'Within'}</span>),
      ])} />
      <Table caption="The plan under harder conditions" head={['Case', 'Change in value', 'Peak debt to EBITDA']} rows={STRESS.filter(([id]) => held[id]).map(([id, label]) => [label, signed(held[id]!.change), held[id]!.peakDebt === null ? 'Unavailable' : `${held[id]!.peakDebt!.toFixed(2)} times`])} />
      <p>{TOLERANCE_NOTE} The Reference limits are: {TESTS.map((c) => `${TEST[c].short} ${limitWords(c, set)}`).join('; ')}.</p>
      <h3>How the figures were estimated</h3>
      <p className="note">A failed average is a change in value below zero, not a probability. {CASH_SHORTAGE} {EBITDA} <Link to="/assumptions">Assumptions and sources</Link></p>
    </>
  )
}
