import type { ComponentType } from 'react'
import { Compare } from './c-compare'
import { Deals } from './c-deals'
import { LaterResults } from './c-later'
import { SceneList } from './c-scenes'
import { Sources } from './c-sources'
import { BetterPanel, ClosingPanel, RiskPanel, ValuePanel } from './d-about'
import { MaximumPanel, WhyPanel } from './d-price'
import { OutcomesPanel, TestsPanel } from './d-risk'
import { Plan5Panel, SavingsPanel } from './d-years'
import type { Detail, Grid, Library } from '../../types'
import type { Facts, Row, Study } from '../facts'
import type { PanelId } from '../types'

export interface PanelProps { f: Facts; study: Study; rows: Row[] | null; lib: Library; grid: Grid | null; details: Detail[]; arg?: string; open: (id: PanelId, arg?: string) => void; close: () => void; follow: (dealId: string) => void; retry: () => void }

export const PANELS: Record<PanelId, ComponentType<PanelProps>> = { deals: Deals, scenes: SceneList, risk: RiskPanel, value: ValuePanel, closing: ClosingPanel, plan5: Plan5Panel, savings: SavingsPanel, better: BetterPanel, outcomes: OutcomesPanel, tests: TestsPanel, why: WhyPanel, maximum: MaximumPanel, compare: Compare, later: LaterResults, sources: Sources }

export { Panel } from './c-frame'
