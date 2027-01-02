import { use, useState } from 'react'
import { Link } from 'react-router'
import { Signed, signedScale } from '../charts/Strips'
import { library } from '../data'
import { buyerName, splitText } from '../format'
import { cap, day, money, pctShort, signed, word } from '../story/facts'
import type { Deal } from '../types'
import { Horizon, Pick, useTitle } from '../ui'

type Order = 'date' | 'price' | 'size' | 'plan'
const ORDERS = [['date', 'Date'], ['price', 'Price'], ['size', 'Relative size'], ['plan', 'Plan']] as const
const VALUE: Record<Order, (d: Deal) => number> = {
  date: (d) => Date.parse(d.announced),
  price: (d) => -d.price,
  size: (d) => -d.priceShare,
  plan: (d) => -d.base.planned,
}
const LEGEND: Record<Order, string> = {
  date: 'Each outline is the buyer\u2019s estimated value without the deal. The white length is the price.',
  price: 'One dollar scale within each group. Longer means a larger price.',
  size: 'Each outline is the buyer\u2019s estimated value without the deal. The white length is the price.',
  plan: 'Change in value for the buyer\u2019s original shareholders if the forecasts came true. One scale, zero marked.',
}

function Rows({ deals, order, label, seam }: { deals: Deal[]; order: Order; label: string; seam?: boolean }) {
  const most = Math.max(...deals.map((d) => d.price))
  const scale = signedScale(deals.map((d) => d.base.planned))
  return (
    <ul className="vd-deals" aria-label={label}>
      {deals.map((d, i) => (
        <li key={d.id}>
          <div>
            <h3><Link to={`/deals/${d.id}`}>{d.target}</Link></h3>
            <p className="vd-who">bought by {d.acquirer}<br />{cap(d.makes)}</p>
          </div>
          <div className="vd-deal-draw">
            {order === 'price' && (
              <p className="vd-measure"><b>{money(d.price)}</b><span>agreed price</span></p>
            )}
            {(order === 'date' || order === 'size') && (
              <p className="vd-measure"><b>{pctShort(d.priceShare)}</b><span>price {money(d.price)}, against {buyerName(d)} alone at {money(d.acquirerValue, 0)}</span></p>
            )}
            {order === 'plan' && (
              <p className="vd-measure"><b>{signed(d.base.planned)}</b><span>{d.base.planned < 0 ? 'worse off on plan' : 'better off on plan'}</span></p>
            )}
            {order === 'plan' ? (
              <Signed value={d.base.planned} scale={scale} seam={seam && i === 0} label={`${d.target}: planned change ${signed(d.base.planned)}`} />
            ) : (
              <div className={`vd-share${order === 'price' ? '' : ' outline'}`} role="img" data-seam={(seam && i === 0) || undefined} aria-label={order === 'price' ? `${d.target}: price ${money(d.price)}` : `${d.target}: price ${pctShort(d.priceShare)} of the value of the buyer alone`}>
                <span style={{ width: `${order === 'price' ? (100 * d.price) / most : Math.min(100, d.priceShare)}%` }} />
              </div>
            )}
            <dl className="vd-deal-facts">
              <div><dt>Announced</dt><dd>{day(d.announced)}</dd></div>
              <div><dt>Information up to</dt><dd>{day(d.information)}</dd></div>
              <div><dt>Cash / borrowing / new shares</dt><dd>{splitText(d.mix)}</dd></div>
              <div><dt>Plan</dt><dd>{signed(d.base.planned)}</dd></div>
            </dl>
            <div className="vd-acts">
              <Link className="vd-more" to={`/deals/${d.id}`}>Open the full figures<span className="vd-sr"> of {d.target}</span></Link>
              {d.counted && <Link className="vd-more" to={`/?deal=${d.id}`}>Follow the story<span className="vd-sr"> of {d.target}</span></Link>}
              <a className="vd-more" href={d.filing.url}>Merger filing, {day(d.filing.date)}</a>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function Deals() {
  useTitle('All deals')
  const { deals } = use(library())
  const [order, setOrder] = useState<Order>('date')
  const sorted = deals.toSorted((a, b) => VALUE[order](a) - VALUE[order](b))
  const study = sorted.filter((d) => d.counted), others = sorted.filter((d) => !d.counted)
  const gains = study.filter((d) => d.base.planned > 0).length
  const within = study.filter((d) => d.base.broken.reference.length === 0).length
  return (
    <>
      <div className="vd-sky">
        <div className="vd-ask">
        <h1>Which acquisitions are compared?</h1>
        <div className="vd-answer">
          <p>{cap(word(study.length))} completed purchases. {cap(word(gains))} plans suggested gains for the buyer&rsquo;s original shareholders. With the planned financing, {within === 0 ? 'no deal' : word(within)} met every Reference limit.</p>
        </div>
        </div>
        <div className="vd-sort">
          <Pick name="order" legend="Order by" options={ORDERS} value={order} onChange={setOrder} />
          <p className="vd-note">{LEGEND[order]}</p>
        </div>
      </div>
      <Horizon>
        <div className="vd-body">
          <Rows deals={study} order={order} label="Nine compared deals" seam />
          <section className="vd-others">
            <h2>Three other deals, outside every count</h2>
            <p className="vd-note">Earlier deals used to set the valuation assumptions. Full figures are available, but no total, comparison or story includes these deals.</p>
            <Rows deals={others} order={order} label="Three other deals" />
          </section>
        </div>
      </Horizon>
    </>
  )
}
