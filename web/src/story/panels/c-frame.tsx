/* The one frame every panel sits in: a native modal dialog, beside the drawing on wide screens and a
   sheet on phones. It names the deal and the price, holds focus while open and gives it back.
   A panel renders only its own content: an h2 first, then p, h3, table (see panel.css). */
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { library } from '../../data'
import type { Deal } from '../../types'
import { money } from '../facts'
import type { PanelId } from '../types'
import './panel.css'

export function Panel({ id, close, children }: { id: PanelId; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null)
  const [params] = useSearchParams(), wanted = params.get('deal')
  const [deal, setDeal] = useState<Deal | null>(null)
  useEffect(() => {
    let live = true
    library().then((lib) => { const list = lib.deals.filter((d) => d.counted); if (live) setDeal(list.find((d) => d.id === wanted) ?? list.find((d) => d.id === 'mksi-newp') ?? null) }, () => {})
    return () => { live = false }
  }, [wanted])
  useEffect(() => {
    const el = ref.current!, back = document.activeElement as HTMLElement | null
    if (!el.open) el.showModal()
    el.focus({ preventScroll: true })
    return () => {
      el.close()
      /* the invoking control may sit in a menu that has closed since */
      const to = back?.isConnected && back.getClientRects().length ? back : document.querySelector<HTMLElement>('[data-menu-button]')
      to?.focus({ preventScroll: true })
    }
  }, [])
  /* a panel that swaps its own content starts again at the top, and its heading names the dialog */
  useEffect(() => {
    body.current!.scrollTop = 0
    const title = body.current!.querySelector('h2')
    if (title) { title.id ||= `panel-${id}-title`; ref.current!.setAttribute('aria-labelledby', title.id) }
    else ref.current!.setAttribute('aria-label', 'Details')
  }, [id])
  return (
    <dialog ref={ref} className="panel" data-panel={id} tabIndex={-1} onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="panel-sheet">
        <div className="panel-bar">
          <p>{deal && <><b>{deal.acquirer} buys {deal.target}</b><span>Agreed price {money(deal.price)}</span></>}</p>
          <button type="button" className="act" onClick={close}>Close</button>
        </div>
        <div className="panel-body" ref={body}>{children}</div>
      </div>
    </dialog>
  )
}
