import { useNavigate } from 'react-router'
import { CHAPTERS, type Chapter } from '../types'
import type { PanelProps } from '.'

const SCENES: Record<Chapter, [string, (buyer: string) => string][]> = {
  Purchase: [['price', (b) => `How much could ${b} afford to pay?`], ['size', () => 'How large was the acquisition?'], ['closing', () => 'Why did closing require more money?']],
  Financing: [['sources', () => 'Where would the money come from?'], ['debt', () => 'How would the buyer\u2019s debt change?'], ['savings', () => 'What savings were expected?']],
  Risk: [['plan', () => 'How much value was expected?'], ['outcomes', () => 'How could the deal go wrong?'], ['limits', () => 'How much risk was acceptable?']],
  Price: [['mixes', () => 'Could the acquisition be financed differently?'], ['price-test', () => 'Would a lower price help?'], ['maximum', () => 'How high was the estimated maximum?']],
  Results: [['comparison', () => 'Was this deal unusual?'], ['later', () => 'How did results compare after closing?'], ['finding', () => 'Where did the risk come from?'], ['lesson', (b) => `How much could ${b} afford to pay?`]],
}

export function SceneList({ f, close }: PanelProps) {
  const navigate = useNavigate()
  const go = (id: string) => {
    close()
    navigate({ search: window.location.search, hash: `#${id}` }, { preventScrollReset: true })
  }
  const buyer = f.d.id === 'mksi-newp' ? 'MKS' : 'the buyer'
  return (
    <>
      <h2>All chapters</h2>
      {CHAPTERS.map(([name]) => (
        <section key={name}>
          <h3>{name}</h3>
          <ul className="c-scenes">
            {SCENES[name].map(([id, q]) => <li key={id}><button type="button" onClick={() => go(id)}>{id === 'comparison' ? `Was ${f.d.target} unusual?` : q(buyer)}</button></li>)}
          </ul>
        </section>
      ))}
    </>
  )
}
