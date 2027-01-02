import type { Tolerance } from './types'

export const TOLERANCES: Tolerance[] = ['strict', 'reference', 'lenient']
export const TOLERANCE: Record<Tolerance, string> = { strict: 'Strict', reference: 'Reference', lenient: 'Lenient' }
export const TOLERANCE_NOTE = 'Reference is the standard set of limits. Strict asks for more protection, Lenient for less. All three sets were chosen for comparison.'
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
export const EBITDA = 'EBITDA is earnings before interest, taxes, depreciation and amortisation: operating earnings before financing and accounting charges.'
export const CASH_SHORTAGE = 'A cash shortage means cash falls below 2% of yearly sales even after the whole credit line has been drawn.'
/** Met-Pro's case: no split on the triangle passes at a price the finer search still supports. */
export const between = (funded: string) => `${funded} displayed mixes could fund the purchase. No displayed mix met every limit. A finer search found a mix within every limit between the displayed 10% steps.`

/** Figures in the charts are estimates or commitments from before closing. The figures below were reported by the companies afterwards. */
export const PLANNED_NOTE = 'Planned figures come from merger filings made before closing. Fees and some amounts are estimates, and committed loans are limits rather than amounts borrowed.'
export const REPORTED: Record<string, { short: string; full: string; source: string }> = {
  'ceco-mpr': {
    short: 'Reported at closing: about $104.4 million in cash and 7.7 million new CECO shares.',
    full: 'The merger closed on 27 August 2013. About 51.6% of Met-Pro shares were exchanged for cash, about $104.4 million in total. The remaining Met-Pro shares were exchanged for about 7.7 million new CECO shares, at 1.0843 CECO shares for each Met-Pro share. CECO raised $100.0 million of long-term debt during 2013.',
    source: 'CECO Environmental quarterly report to September 2013 and annual report for 2013',
  },
  'cohr-rsti': {
    short: 'Reported at closing: a \u20ac670 million term loan and cash on hand.',
    full: 'The merger closed on 7 November 2016. Coherent paid with a \u20ac670 million term loan and cash on hand. Long-term borrowing raised $740.7 million that quarter, compared with the $750 million planned. Coherent paid $740.5 million net of the cash acquired with Rofin-Sinar.',
    source: 'Coherent closing announcement and annual report for fiscal 2017',
  },
  'cohu-xcra': {
    short: 'Reported at closing: about $794.4 million in cash and shares, with a $350 million term loan.',
    full: 'The merger closed on 1 October 2018. Cohu reported about $794.4 million in cash and shares, including 11.8 million new shares. Cohu borrowed the full $350 million term loan at closing.',
    source: 'Cohu quarterly report to September 2018 and annual report for fiscal 2018',
  },
  'form-cscd': {
    short: 'Reported at closing: $228.0 million in cash, net of cash acquired, and $93.2 million in new shares.',
    full: 'The merger closed on 24 June 2016. FormFactor paid $228.0 million in cash, net of the cash acquired with Cascade Microtech, and issued new shares valued at $93.2 million. A $150 million term loan provided part of the cash.',
    source: 'FormFactor quarterly report to September 2016 and annual report for 2016',
  },
  'keys-xxia': {
    short: 'Reported for the two quarters to April 2017: $1,069 million of long-term debt, $170 million of short-term debt and $444 million from new shares sold to investors. The new shares made up about 7% of all Keysight shares, diluting original shareholders.',
    full: 'The merger closed on 18 April 2017. Keysight reported a purchase price of $1,622 million, net of $72 million of cash acquired with Ixia. The planned $1,684 million was the limit of a bridge loan commitment, not the amount borrowed. The merger filing allowed for notes, new shares and credit lines in place of the bridge loan. Keysight raised $1,069 million of long-term debt, $170 million of short-term debt and $444 million from 13.1 million new shares, and also used cash on hand. Ixia shareholders received only cash. Keysight sold the new shares to investors in March 2017, so original Keysight shareholders were still diluted: the new shares made up about 7% of all Keysight shares in June 2017.',
    source: 'Keysight annual report for fiscal 2017 and quarterly report to April 2017',
  },
  'mksi-newp': {
    short: 'Reported at closing: $1,007.3 million in total, paid with a $780 million term loan and cash on hand.',
    full: 'The merger closed on 29 April 2016. MKS reported $905.3 million for Newport shares, $8.8 million for share awards and $93.2 million for Newport debt, or $1,007.3 million before $61.5 million of cash acquired. A $780 million term loan and cash on hand provided the funding. The planned $800 million was the most the lenders had agreed to provide, not the amount borrowed. MKS sold no new shares to fund the purchase.',
    source: 'MKS Instruments annual report for 2016',
  },
  'nano-rtec': {
    short: 'Reported at closing: paid in new shares, leaving each shareholder group with about 50% of the combined company.',
    full: 'The merger closed on 25 October 2019. Each Rudolph share was exchanged for 0.8042 new shares, and the combined company took the name Onto Innovation. Former Nanometrics shareholders and former Rudolph shareholders each held about 50%. Nanometrics issued the shares, but the accounts treat Rudolph as the buyer. The 49.1% shown in the estimates uses share counts and prices from before closing.',
    source: 'Onto Innovation annual report for 2019',
  },
  'tmo-feic': {
    short: 'Reported at closing: $4.08 billion, net of cash acquired.',
    full: 'The purchase closed on 19 September 2016. Thermo Fisher reported a price of $4.08 billion, net of the cash acquired with FEI. The announcement named committed debt and cash on hand without giving the split, so borrowing the full price is an assumption.',
    source: 'Thermo Fisher annual report for 2016',
  },
  'veco-utek': {
    short: 'Reported at closing: $633.4 million in cash and shares, net of cash acquired.',
    full: 'The merger closed on 26 May 2017. Veeco reported $633.4 million in cash and shares, net of $229.4 million of cash acquired with Ultratech. The total included 7.2 million new shares valued at about $229 million.',
    source: 'Veeco annual report for 2017',
  },
  'xyl-aqua': {
    short: 'Reported at closing: $6,900 million in total, including $6,121 million in new shares.',
    full: 'The merger closed on 24 May 2023. Xylem reported $6,121 million in new shares, $160 million in replacement share awards and $619 million to repay Evoqua debt. Xylem shareholders held about 75% of the combined company.',
    source: 'Xylem annual report for 2023 and closing announcement',
  },
  'rrx-aimc': {
    short: 'Reported at closing: about $5.1 billion in total, including $1,061.0 million of Altra debt repaid.',
    full: 'The merger closed on 27 March 2023. Regal Rexnord reported a total of about $5.1 billion, including $1,061.0 million of Altra debt repaid. Senior notes of $4,700 million, sold in January 2023, provided most of the money. Altra shareholders received only cash.',
    source: 'Regal Rexnord quarterly report to June 2023',
  },
  'tdy-flir': {
    short: 'Reported at closing: about $2.97 billion from senior notes and a $1.0 billion term loan.',
    full: 'The merger closed on 14 May 2021. Teledyne raised about $2.97 billion from senior notes, net of costs, borrowed $1.0 billion through a term loan and used cash on hand. Each FLIR share was exchanged for $28.00 in cash and 0.0718 of a Teledyne share.',
    source: 'Teledyne closing report, May 2021',
  },
}
