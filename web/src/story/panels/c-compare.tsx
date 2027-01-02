import { useState } from 'react'
import { money, signed, word } from '../facts'
import { about, crossedWords, estimateOf, versus } from './c-shared'
import type { PanelProps } from '.'

type Key = 'plan' | 'crossed' | 'estimate' | 'name'

export function Compare({ f, study, follow }: PanelProps) {
  const [by, setBy] = useState<Key>('plan')
  const ratio = (x: (typeof study.deals)[number]) => { const e = estimateOf(x); return e === null ? -1 : x.price / e }
  const rows = study.deals.toSorted((a, b) =>
    by === 'plan' ? b.base.planned - a.base.planned : by === 'crossed' ? b.base.broken.reference.length - a.base.broken.reference.length : by === 'estimate' ? ratio(b) - ratio(a) : a.acquirer.localeCompare(b.acquirer))
  const head = (k: Key, label: string) => (
    <th scope="col" role="columnheader" aria-sort={by === k ? (k === 'name' ? 'ascending' : 'descending') : undefined}>
      <button type="button" aria-pressed={by === k} onClick={() => setBy(k)}>{label}</button>
    </th>
  )
  return (
    <>
      <h2>The {word(study.deals.length)} deals side by side</h2>
      <p>Each change is what the buyer&#x2019;s original shareholders would gain or lose on plan, compared with not doing the deal. The risk limits are the study&#x2019;s usual set, chosen for comparison. Press a column name to sort.</p>
      <table className="c-compare" role="table">
        <thead role="rowgroup"><tr role="row">{head('name', 'Deal')}{head('plan', 'On plan')}{head('crossed', 'Original financing crossed')}{head('estimate', 'Price and estimated maximum')}</tr></thead>
        <tbody role="rowgroup">
          {rows.map((d) => {
            const here = d.id === f.d.id, e = estimateOf(d)
            return (
              <tr key={d.id} role="row" aria-current={here ? 'true' : undefined}>
                <th scope="row" role="rowheader">
                  {d.target}<span>{d.acquirer}</span>
                  {here ? <em>You are reading this deal</em> : <button type="button" className="more" onClick={() => follow(d.id)}>Follow this deal<span className="sr">: {d.target}</span></button>}
                </th>
                <td role="cell" data-label="On plan">{signed(d.base.planned)}</td>
                <td role="cell" data-label="Crossed">{crossedWords(d)}{d.base.state.lenient === 'within' && <span>None under the looser limits</span>}</td>
                <td role="cell" data-label="Price">{money(d.price)} paid{e !== null && <span>{about(e)} estimated</span>}<span>{versus(d)}</span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="note">An estimated maximum allows the financing mix to change. The gap between it and the price paid is a difference between two prices, not money lost.</p>
    </>
  )
}
