import { Link } from 'react-router'
import { useTitle } from '../ui'

export function Missing() {
  useTitle('Page not found')
  return (
    <>
      <div className="vd-sky">
        <h1>Nothing is at this address</h1>
        <div className="vd-answer"><p>The page may have moved. The story, the nine deals and the evidence are all still here.</p></div>
      </div>
      <div className="vd-lost">
        <span aria-hidden className="p-price" />
        <span aria-hidden className="p-loss" />
      </div>
      <div className="vd-body vd-lost-acts">
        <div className="vd-acts">
          <Link className="vd-act main" to="/">Read the story</Link>
          <Link className="vd-act" to="/deals">All deals</Link>
          <Link className="vd-act" to="/findings">Findings</Link>
        </div>
      </div>
    </>
  )
}
