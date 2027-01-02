export type State = 'within' | 'outside' | 'unclear'
export type Tolerance = 'strict' | 'reference' | 'lenient'
export type Condition = 'average' | 'downside' | 'loss' | 'cash' | 'debt' | 'interest'
export type Mix = [cash: number, debt: number, shares: number]
export type PerTolerance<T> = Record<Tolerance, T>

export interface Limits {
  loss: number
  worst: number
  cash: number
  debt: number
  interest: number
}

export interface Ceiling {
  multiple: number | null
  mix: Mix | null
  ownMultiple: number | null
  binding: string
}

export interface Outlook {
  planned: number
  average: number
  worst: number
  loss: number
  cash: number
  debt: number
  interest: number
  range: number[]
  state: PerTolerance<State>
  broken: PerTolerance<Condition[]>
  breakEven: number | null
  limit: PerTolerance<Ceiling>
}

export interface Deal {
  id: string
  acquirer: string
  target: string
  makes: string
  counted: boolean
  announced: string
  information: string
  price: number
  acquirerValue: number
  priceShare: number
  mix: Mix
  standInQuote: boolean
  groups: number[]
  closing: string[]
  base: Outlook
  market: Outlook | null
  paid: PerTolerance<'above' | 'within' | 'undetermined'>
  funding: {
    mix: Mix
    average: number
    worst: number
    broken: Condition[]
    valueAgainstQuote: number
  }
  steady: { share: number; clearOnPlannedResults: boolean }
  filing: { url: string; date: string }
}

export interface Library {
  limits: PerTolerance<Limits>
  deals: Deal[]
}

export interface Company {
  revenue: number[]
  ebitda: number[]
  requiredReturn: number
  cash: number
  debt: number
  forecast: boolean
}

export interface Lines {
  revenue: number[]
  ebitda: number[]
  netIncome: number[]
  netDebt: number[]
}

export type Measure = 'revenue' | 'margin' | 'leverage' | 'coverage'

export interface Later {
  measure: Measure
  year: number
  end: string
  wholeYear: boolean
  reported: number | null
  expected: number | null
  inside: boolean
}

export interface Detail {
  id: string
  reference: string
  acquirer: Company
  target: Company
  growth: number
  uses: { price: number; redemption: number; fees: number }
  sources: { cash: number; debt: number; stock: number }
  ownership: number
  synergy: { savings: number[]; costs: number[] }
  alone: Lines
  combined: Lines
  eps: { alone: number[]; combined: number[]; change: (number | null)[] }
  stress: Record<string, { change: number; peakDebt: number | null }>
  marginRoom: number | null
  later: Later[]
}

export interface Figures {
  average: number
  averageUsd: number
  worst: number
  loss: number
  cash: number
  debt: number
  interest: number
  newShares: number
  newDebt: number
  rate: number | null
  groups: number[]
  debtPath: { middle: (number | null)[]; high: (number | null)[] }
  tolerance: PerTolerance<{ state: State; broken: Condition[]; open: Condition[] }>
  closing: string[]
}

export type Funded = Figures & { mix: Mix; unfunded?: undefined }
export interface Unfunded {
  mix: Mix
  unfunded: string[]
}
export type Point = Funded | Unfunded

export interface Grid {
  reference: number
  prices: number[]
  actual: Figures & { mix: Mix }
  points: Point[][]
}
