import { useState } from 'react'
import { Link } from 'react-router'
import { day, money, pctShort, signed } from '../facts'
import type { PanelProps } from '.'

const ORDERS = { date: 'Announcement date', price: 'Price paid', size: 'Size beside the buyer', plan: 'Change on plan' }
type Order = keyof typeof ORDERS

export function Deals({ f, lib, follow, close }: PanelProps) {
  const [order, setOrder] = useState<Order>('date')
  const study = lib.deals.filter((d) => d.counted).toSorted((a, b) =>
    order === 'date' ? a.announced.localeCompare(b.announced) : order === 'price' ? b.price - a.price : order === 'size' ? b.priceShare - a.priceShare : b.base.planned - a.base.planned)
  const others = lib.deals.filter((d) => !d.counted)
  return (
    <>
      <h2>All deals</h2>
      <p>Nine completed acquisitions make up the study. Choosing one starts its story from the beginning, on its original terms.</p>
      <label className="c-sort">Order by <select value={order} onChange={(e) => setOrder(e.target.value as Order)}>{(Object.keys(ORDERS) as Order[]).map((k) => <option key={k} value={k}>{ORDERS[k]}</option>)}</select></label>
      <ul className="c-deals">
        {study.map((d) => {
          const here = d.id === f.d.id
          return (
            <li key={d.id}>
              <button type="button" aria-current={here ? 'true' : undefined} onClick={() => (here ? close() : follow(d.id))}>
                <span className="pair-name">{d.acquirer} <i>buys</i> {d.target}</span>
                <span className="amount">{money(d.price)}</span>
                <span className="meta">{day(d.announced)}. {d.target} makes {d.makes}.{order === 'size' && ` ${pctShort(d.priceShare)} of the buyer\u2019s value.`}{order === 'plan' && ` ${signed(d.base.planned)} on plan.`}</span>
                <span className="state">{here ? 'You are reading this deal' : 'Follow this deal'}</span>
              </button>
              <Link className="record" to={`/deals/${d.id}`}>Full record<span className="sr"> of {d.target}</span></Link>
            </li>
          )
        })}
      </ul>
      <h3>Outside the study</h3>
      <p className="note">These {others.length === 3 ? 'three' : others.length} cases have their own pages and analysis. They are left out of every nine-deal count.</p>
      <ul>
        {others.map((d) => <li key={d.id}><Link to={`/deals/${d.id}`}>{d.acquirer} buys {d.target}</Link>, {money(d.price)}</li>)}
      </ul>
    </>
  )
}
