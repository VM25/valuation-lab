import { CaretDown, List } from '@phosphor-icons/react'
import { useId } from 'react'
import { Link, NavLink } from 'react-router'
import { Sky } from './Sky'
import type { Facts } from './story/facts'
import type { PanelId } from './story/types'

const CODE = 'https://github.com/VM25/valuation-lab'

export function Header({ f, open }: { f?: Facts; open?: (id: PanelId) => void }) {
  const menu = useId()
  const shut = () => document.getElementById(menu)?.hidePopover()
  const pick = (id: PanelId) => () => { shut(); open!(id) }
  return (
    <header className="top" data-chrome>
      <Sky place="head" />
      <Link to="/" className="brand" aria-label="ValueDelta, start of the story">
        {/* the split strip: a price, and the part cut from it */}
        <svg viewBox="0 0 32 18" aria-hidden="true"><rect width="21" height="11" fill="var(--strip)" /><rect x="24" y="6" width="8" height="11" fill="var(--loss)" /></svg>
        <span>ValueDelta</span>
      </Link>
      {f && open && (
        <button type="button" className="deal" onClick={() => open('deals')} aria-label={`${f.d.acquirer} buys ${f.d.target}. Change deal`}>
          <span><span>{f.d.acquirer}</span> <span>buys {f.d.target}</span></span>
          <CaretDown size={16} weight="bold" aria-hidden="true" />
        </button>
      )}
      <nav aria-label="Site">
        {open ? <button type="button" className="all" onClick={() => open('deals')}>All deals</button> : <NavLink end to="/deals" className="all">All deals</NavLink>}
        <NavLink to="/findings" className="find">Findings</NavLink>
        <button type="button" data-menu-button popoverTarget={menu} aria-label="More"><List size={24} aria-hidden="true" /></button>
      </nav>
      <div id={menu} popover="auto" className="menu">
        <ul>
          {open ? <li className="narrow"><button type="button" onClick={pick('deals')}>All deals</button></li> : <li className="narrow"><Link to="/deals" onClick={shut}>All deals</Link></li>}
          {open && <li><button type="button" onClick={pick('scenes')}>All scenes</button></li>}
          {open && <li><button type="button" onClick={pick('compare')}>Compare the deals</button></li>}
          {open && <li><button type="button" onClick={pick('sources')}>Assumptions and sources</button></li>}
          {!open && <li><Link to="/assumptions" onClick={shut}>Assumptions and sources</Link></li>}
          <li><Link to={f ? `/lab?deal=${f.d.id}` : '/lab'} onClick={shut}>Transaction lab</Link></li>
          <li><a href={CODE} target="_blank" rel="noreferrer" onClick={shut}>Code and figures on GitHub</a></li>
        </ul>
      </div>
    </header>
  )
}
