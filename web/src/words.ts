import type { Tolerance } from './types'

export const TOLERANCES: Tolerance[] = ['strict', 'reference', 'lenient']
export const TOLERANCE: Record<Tolerance, string> = { strict: 'Strict', reference: 'Reference', lenient: 'Lenient' }
export const TOLERANCE_NOTE = 'Reference is the study\u2019s usual set of limits. Strict asks for more protection, Lenient for less. All three were chosen for comparison.'
export const CLOSING: Record<string, string> = {
  cash: 'cash left at closing below the required minimum',
  debt: 'net debt at closing above 4.5 times EBITDA',
  issuance: 'more new shares than half the existing number',
}
export const SCENARIOS: [id: string, label: string][] = [
  ['expected', 'Expected conditions'],
  ['half-synergy', 'Half of the planned savings'],
  ['double-cost', 'Twice the cost of combining'],
  ['wider-swings', 'Sales and margin swings 25% wider'],
  ['wider-spreads', 'Borrowing spread 1 point higher'],
  ['higher-return', 'Required return 1 point higher'],
  ['share-price', 'Companies valued at market share prices'],
]
export const STRESS: [id: string, label: string][] = [
  ['plan', 'As planned'],
  ['downturn', 'A downturn in sales and margins'],
  ['credit', 'Credit market closed'],
  ['synergy', 'Savings late and costly'],
  ['together', 'All three together'],
]
export const EBITDA = 'EBITDA is earnings before interest, taxes, depreciation and amortisation: what the business earns from operating, before financing and accounting charges.'
export const CASH_SHORTAGE = 'A cash shortage means cash falls below 2% of yearly sales even after the whole credit line has been drawn.'
/** Met-Pro's case: no split on the triangle passes at a price the finer search still supports. */
export const between = (funded: string) => `${funded} displayed ways could fund the purchase. None met every limit. A finer search found one between the displayed 10% steps.`

export const REPOSITORY = 'https://github.com/VM25/valuation-lab'
