/** 费用账单共享类型（主进程 ledger、preload、渲染层共用） */

export interface BillingRateInput {
  inputPerM: number
  cachePerM: number
  outputPerM: number
}

export interface ResolvedBillingRate extends BillingRateInput {
  isCustom: boolean
  label: string
}

export interface BillingModelSummary {
  model: string
  calls: number
  promptTokens: number
  cachedTokens: number
  completionTokens: number
  totalTokens: number
  costCny: number
  rate: ResolvedBillingRate
}

export interface BillingDaySummary {
  day: string
  calls: number
  totalTokens: number
  costCny: number
}

export interface BillingRecentItem {
  at: string
  day: string
  model: string
  promptTokens: number
  cachedTokens: number
  completionTokens: number
  totalTokens: number
  costCny: number
  estimated: boolean
  source: string
}

export interface BillingSummary {
  totalCostCny: number
  todayCostCny: number
  monthCostCny: number
  totalSavedCny: number
  totalCalls: number
  todayCalls: number
  totalPromptTokens: number
  totalCachedTokens: number
  totalCompletionTokens: number
  totalTokens: number
  currentModel: string
  currentRate: ResolvedBillingRate
  byModel: BillingModelSummary[]
  byDay: BillingDaySummary[]
  recent: BillingRecentItem[]
  customRates: Record<string, BillingRateInput>
}

export interface BillingMutationResult {
  ok: boolean
  summary?: BillingSummary
  error?: string
}
