import { StrictMode, Suspense, lazy, useEffect, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { pageChord, rest } from './light'
import { Missing } from './pages/Missing'
import './tokens.css'
import './styles.css'
import './shell.css'
import { Sky } from './Sky'
import { StoryPage } from './story/StoryPage'
import { Boundary, Loading, Shell } from './ui'

/* The story loads first. Supporting pages arrive when opened. */
const Assumptions = lazy(() => import('./pages/Assumptions').then((m) => ({ default: m.Assumptions })))
const DealPage = lazy(() => import('./pages/Deal').then((m) => ({ default: m.DealPage })))
const Deals = lazy(() => import('./pages/Deals').then((m) => ({ default: m.Deals })))
const Findings = lazy(() => import('./pages/Findings').then((m) => ({ default: m.Findings })))
const Lab = lazy(() => import('./pages/Lab').then((m) => ({ default: m.Lab })))

function Frame() {
  const { pathname } = useLocation()
  useLayoutEffect(() => rest(pageChord(pathname)), [pathname])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <Shell>
      <Boundary key={pathname}>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Boundary>
    </Shell>
  )
}

/** The earlier address of the price page keeps working. */
function Moved() {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: '/price', search, hash }} replace />
}

/* one root per element, also when a hot reload runs this file again */
const host = document.getElementById('root') as HTMLElement & { root?: Root }
;(host.root ??= createRoot(host)).render(
  <StrictMode>
    <BrowserRouter>
      <Sky />
      <Routes>
        <Route index element={<StoryPage />} />
        <Route element={<Frame />}>
          <Route path="deals" element={<Deals />} />
          <Route path="deals/:id" element={<DealPage />} />
          <Route path="price" element={<Lab />} />
          <Route path="lab" element={<Moved />} />
          <Route path="findings" element={<Findings />} />
          <Route path="assumptions" element={<Assumptions />} />
          <Route path="*" element={<Missing />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
