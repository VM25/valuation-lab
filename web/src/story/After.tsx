import { useNavigate } from 'react-router'
import type { Facts, Study } from './facts'
import type { PanelId } from './types'
import './scenes/c.css'

const CODE = 'https://github.com/VM25/valuation-lab'

/* A quiet ending after the story: one main way on, two more, and a way back to the start. */
export function After({ f, open, follow }: { f: Facts; study: Study; open: (id: PanelId, arg?: string) => void; follow: (id: string) => void }) {
  const navigate = useNavigate()
  const toTest = () => navigate({ search: window.location.search, hash: '#price-test' }, { preventScrollReset: true })
  return (
    <section className="after" aria-labelledby="after-h">
      <h2 id="after-h">Where next?</h2>
      <div className="after-main">
        <button type="button" className="act main" onClick={() => open('deals')}>Follow another deal</button>
        <p>The same questions, asked of any of the other eight acquisitions.</p>
      </div>
      <ul>
        <li><button type="button" className="more" onClick={toTest}>Try a different price</button><span>Return to the price test for {f.d.target}.</span></li>
        <li><button type="button" className="more" onClick={() => open('sources')}>View the evidence</button><span>Filings, assumptions and the limits used.</span></li>
        <li><button type="button" className="more" onClick={() => follow(f.d.id)}>Replay</button><span>Start {f.d.target} again on its original terms.</span></li>
      </ul>
      <p className="after-source">Historical acquisitions and estimates in US dollars. Not investment advice. <a href={f.d.filing.url} target="_blank" rel="noreferrer">Merger filing for {f.d.target}</a> <a href={CODE} target="_blank" rel="noreferrer">Code and figures</a></p>
    </section>
  )
}
