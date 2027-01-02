import { useNavigate } from 'react-router'
import { CHAPTERS, type Chapter } from '../types'
import type { PanelProps } from '.'

const SCENES: Record<Chapter, [string, (buyer: string) => string][]> = {
  Purchase: [['price', (b) => `How much could ${b} afford to pay?`], ['size', () => 'How large was the acquisition?'], ['closing', () => 'Why did closing require more money?']],
  Financing: [['sources', () => 'Where did the money come from?'], ['debt', () => 'What happened to the buyer\u2019s debt?'], ['savings', () => 'What savings were expected?']],
  Risk: [['plan', () => 'How much value was expected?'], ['outcomes', () => 'What could go wrong?'], ['limits', () => 'How much risk was acceptable?']],
  Price: [['mixes', () => 'Could the acquisition be financed differently?'], ['price-test', () => 'What would a lower price change?'], ['maximum', () => 'What was the estimated maximum price?']],
  Results: [['comparison', () => 'Was this deal unusual?'], ['later', () => 'What actually happened after closing?'], ['finding', () => 'What drove the risk?'], ['lesson', (b) => `How much could ${b} afford to pay?`]],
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
      <h2>All scenes</h2>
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
