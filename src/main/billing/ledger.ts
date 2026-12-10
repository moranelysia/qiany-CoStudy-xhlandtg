/**
 * API 费用账单账本（按真实 Token 用量统计并落盘）。
 *
 * 存储路径：
 *   <dataDir>/账单/明细.jsonl       每次模型调用的真实/估算用量流水
 *   <dataDir>/账单/单价配置.json    用户按模型自定义的元/百万 Token 单价
 */
import fs from 'node:fs'
import path from 'node:path'
import type { ChatStreamUsage } from '../../shared/chat-stream'
import type {
  BillingDaySummary,
  BillingModelSummary,
  BillingRateInput,
  BillingRecentItem,
  BillingSummary,
  ResolvedBillingRate,
} from '../../shared/billing'

let billingDataDir = ''

export function setBillingDataDir(dir: string): void {
  billingDataDir = dir
}

const BILLING_DEFAULT_RATE: Omit<ResolvedBillingRate, 'isCustom'> = {
  inputPerM: 2,
  cachePerM: 0.4,
  outputPerM: 6,
  label: '通用默认单价',
}

interface BillingPreset extends BillingRateInput {
  match: RegExp
  label: string
}

const BILLING_PRESETS: readonly BillingPreset[] = [
  { match: /^deepseek-(?:reasoner|r1|v4(?:\.1)?-pro|pro)/i, inputPerM: 4, cachePerM: 1, outputPerM: 16, label: 'DeepSeek 推理档' },
  { match: /^deepseek/i, inputPerM: 2, cachePerM: 0.2, outputPerM: 3, label: 'DeepSeek 标准档' },
  { match: /^qwen.*turbo|^qwen.*flash/i, inputPerM: 0.3, cachePerM: 0.06, outputPerM: 0.6, label: '通义千问轻量档' },
  { match: /^qwen.*max/i, inputPerM: 2.4, cachePerM: 0.48, outputPerM: 9.6, label: '通义千问旗舰档' },
  { match: /^qwen/i, inputPerM: 0.8, cachePerM: 0.16, outputPerM: 2, label: '通义千问标准档' },
  { match: /^glm-4-flash/i, inputPerM: 0.1, cachePerM: 0.02, outputPerM: 0.1, label: '智谱 Flash' },
  { match: /^glm/i, inputPerM: 5, cachePerM: 1, outputPerM: 15, label: '智谱 GLM' },
  { match: /^kimi|^moonshot/i, inputPerM: 4, cachePerM: 1, outputPerM: 16, label: 'Kimi / Moonshot' },
  { match: /^doubao.*lite/i, inputPerM: 0.3, cachePerM: 0.06, outputPerM: 0.6, label: '豆包 Lite' },
  { match: /^doubao/i, inputPerM: 0.8, cachePerM: 0.16, outputPerM: 2, label: '豆包 Pro' },
  { match: /^gpt-4o-mini|^gpt-4\.1-mini|^gpt-4\.1-nano/i, inputPerM: 1.1, cachePerM: 0.55, outputPerM: 4.4, label: 'OpenAI Mini' },
  { match: /^gpt-5/i, inputPerM: 9, cachePerM: 0.9, outputPerM: 72, label: 'OpenAI GPT-5' },
  { match: /^gpt-4/i, inputPerM: 18, cachePerM: 9, outputPerM: 72, label: 'OpenAI GPT-4' },
  { match: /^claude.*haiku/i, inputPerM: 5.8, cachePerM: 0.58, outputPerM: 29, label: 'Claude Haiku' },
  { match: /^claude/i, inputPerM: 21.6, cachePerM: 2.16, outputPerM: 108, label: 'Claude Sonnet' },
  { match: /^gemini.*flash/i, inputPerM: 1.1, cachePerM: 0.28, outputPerM: 4.4, label: 'Gemini Flash' },
  { match: /^gemini/i, inputPerM: 9, cachePerM: 2.25, outputPerM: 72, label: 'Gemini Pro' },
  { match: /^mimo/i, inputPerM: 1, cachePerM: 0.2, outputPerM: 3, label: 'MiMo' },
]

function billingDir(dir: string): string {
  return path.join(dir, '账单')
}

export function billingLedgerFile(dir: string): string {
  return path.join(billingDir(dir), '明细.jsonl')
}

function billingRatesFile(dir: string): string {
  return path.join(billingDir(dir), '单价配置.json')
}

export function readCustomBillingRates(dir: string): Record<string, BillingRateInput> {
  const rates: Record<string, BillingRateInput> = Object.create(null)
  if (!dir) return rates
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(billingRatesFile(dir), 'utf8').replace(/^\uFEFF/, ''))
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? Object.assign(rates, raw)
      : rates
  } catch {
    return rates
  }
}

export function writeCustomBillingRates(dir: string, rates: Record<string, BillingRateInput>): void {
  if (!dir) return
  const file = billingRatesFile(dir)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(rates, null, 2) + '\n', 'utf8')
}

export function resolveModelRate(
  model: string,
  customRates: Record<string, BillingRateInput> = {},
): ResolvedBillingRate {
  const name = String(model ?? '').trim()
  const custom = name ? customRates[name] : undefined
  if (custom && Number.isFinite(Number(custom.inputPerM)) && Number.isFinite(Number(custom.outputPerM))) {
    const inputPerM = Math.max(0, Number(custom.inputPerM))
    const outputPerM = Math.max(0, Number(custom.outputPerM))
    const cachePerM = Number.isFinite(Number(custom.cachePerM)) ? Math.max(0, Number(custom.cachePerM)) : inputPerM
    return { inputPerM, cachePerM, outputPerM, isCustom: true, label: '自定义单价' }
  }
  for (const p of BILLING_PRESETS) {
    if (p.match.test(name)) {
      return {
        inputPerM: p.inputPerM,
        cachePerM: p.cachePerM,
        outputPerM: p.outputPerM,
        isCustom: false,
        label: p.label,
      }
    }
  }
  return { ...BILLING_DEFAULT_RATE, isCustom: false }
}

function computeBillingCost(
  promptTokens: number,
  cachedTokens: number,
  completionTokens: number,
  rate: BillingRateInput,
): { costCny: number; savedCny: number } {
  const p = Math.max(0, Number(promptTokens) || 0)
  const c = Math.max(0, Math.min(p, Number(cachedTokens) || 0))
  const o = Math.max(0, Number(completionTokens) || 0)
  const uncached = Math.max(0, p - c)
  const costCny = (uncached * rate.inputPerM + c * rate.cachePerM + o * rate.outputPerM) / 1_000_000
  const savedCny = (c * Math.max(0, rate.inputPerM - rate.cachePerM)) / 1_000_000
  return { costCny, savedCny }
}

function estimateStrTokens(text: unknown): number {
  const s = String(text ?? '')
  if (!s) return 0
  let cjk = 0
  for (let i = 0; i < s.length; i += 1) {
    if (s.charCodeAt(i) > 255) cjk += 1
  }
  return Math.max(1, Math.round(cjk * 0.75 + (s.length - cjk) * 0.28))
}

function estimateMessagesTokens(messages: unknown): number {
  if (!Array.isArray(messages)) return 0
  let total = 0
  for (const m of messages) {
    if (!m || typeof m !== 'object') continue
    const rec = m as { content?: unknown; tool_calls?: unknown }
    total += 6
    if (typeof rec.content === 'string') {
      total += estimateStrTokens(rec.content)
    } else if (Array.isArray(rec.content)) {
      for (const part of rec.content) {
        if (!part || typeof part !== 'object') continue
        const p = part as { type?: string; text?: string }
        if (p.type === 'text') total += estimateStrTokens(p.text)
        else if (p.type === 'image_url') total += 400
      }
    }
    if (Array.isArray(rec.tool_calls)) {
      total += estimateStrTokens(JSON.stringify(rec.tool_calls))
    }
  }
  return total
}

function localDayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return y + '-' + m + '-' + day
}

export interface BillingUsageInput {
  model: string
  baseUrl?: string
  usage?: ChatStreamUsage | null
  messages?: unknown
  completionText?: string
  source?: string
}

export interface RecordedUsageSnapshot {
  promptTokens: number
  completionTokens: number
  totalTokens: number
  at: number
}

export function recordBillingUsage(info: BillingUsageInput): RecordedUsageSnapshot | null {
  const model = String(info?.model ?? '').trim() || 'unknown'
  const raw = info?.usage
  let promptTokens = 0
  let cachedTokens = 0
  let completionTokens = 0
  let estimated = false

  if (raw && (Number.isFinite(Number(raw.prompt_tokens)) || Number.isFinite(Number(raw.total_tokens)))) {
    promptTokens = Math.max(0, Number(raw.prompt_tokens ?? 0))
    completionTokens = Math.max(
      0,
      Number(raw.completion_tokens ?? Math.max(0, Number(raw.total_tokens ?? 0) - promptTokens)),
    )
    cachedTokens = Math.max(
      0,
      Number(raw.prompt_cache_hit_tokens ?? raw.prompt_tokens_details?.cached_tokens ?? 0),
    )
    if (cachedTokens > promptTokens) cachedTokens = promptTokens
  } else {
    estimated = true
    promptTokens = estimateMessagesTokens(info?.messages)
    completionTokens = estimateStrTokens(info?.completionText)
  }

  const totalTokens = promptTokens + completionTokens
  if (totalTokens <= 0) return null

  const snapshot: RecordedUsageSnapshot = {
    promptTokens,
    completionTokens,
    totalTokens,
    at: Date.now(),
  }

  if (!billingDataDir) return snapshot
  try {
    const now = new Date()
    const row = {
      at: now.toISOString(),
      day: localDayKey(now),
      model,
      promptTokens,
      cachedTokens,
      completionTokens,
      totalTokens,
      estimated,
      source: String(info?.source ?? 'chat'),
    }
    const file = billingLedgerFile(billingDataDir)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8')
  } catch {
    /* 记账失败不影响主对话 */
  }
  return snapshot
}

interface RawBillingRow {
  at?: string
  day?: string
  model?: string
  promptTokens?: number
  cachedTokens?: number
  completionTokens?: number
  estimated?: boolean
  source?: string
}

function readBillingRecords(dir: string): RawBillingRow[] {
  if (!dir) return []
  try {
    const raw = fs.readFileSync(billingLedgerFile(dir), 'utf8')
    const out: RawBillingRow[] = []
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      try {
        const item: unknown = JSON.parse(trimmed)
        if (item && typeof item === 'object') out.push(item as RawBillingRow)
      } catch {
        /* skip malformed line */
      }
    }
    return out
  } catch {
    return []
  }
}

export function buildBillingSummary(dir: string, activeModel = ''): BillingSummary {
  const customRates = readCustomBillingRates(dir)
  const rows = readBillingRecords(dir)
  const now = new Date()
  const today = localDayKey(now)
  const monthPrefix = today.slice(0, 7)

  let totalCostCny = 0
  let todayCostCny = 0
  let monthCostCny = 0
  let totalSavedCny = 0
  let totalCalls = 0
  let todayCalls = 0
  let totalPromptTokens = 0
  let totalCachedTokens = 0
  let totalCompletionTokens = 0
  let totalTokens = 0

  const modelMap = new Map<string, BillingModelSummary>()
  const dayMap = new Map<string, BillingDaySummary>()
  const recent: BillingRecentItem[] = []

  for (const r of rows) {
    const model = String(r.model || 'unknown')
    const rate = resolveModelRate(model, customRates)
    const p = Math.max(0, Number(r.promptTokens) || 0)
    const c = Math.max(0, Math.min(p, Number(r.cachedTokens) || 0))
    const o = Math.max(0, Number(r.completionTokens) || 0)
    const t = p + o
    const { costCny, savedCny } = computeBillingCost(p, c, o, rate)
    const day = String(r.day || String(r.at || '').slice(0, 10))

    totalCalls += 1
    totalPromptTokens += p
    totalCachedTokens += c
    totalCompletionTokens += o
    totalTokens += t
    totalCostCny += costCny
    totalSavedCny += savedCny
    if (day === today) {
      todayCostCny += costCny
      todayCalls += 1
    }
    if (day.startsWith(monthPrefix)) monthCostCny += costCny

    const mEntry = modelMap.get(model) ?? {
      model,
      calls: 0,
      promptTokens: 0,
      cachedTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      costCny: 0,
      rate,
    }
    mEntry.calls += 1
    mEntry.promptTokens += p
    mEntry.cachedTokens += c
    mEntry.completionTokens += o
    mEntry.totalTokens += t
    mEntry.costCny += costCny
    modelMap.set(model, mEntry)

    const dEntry = dayMap.get(day) ?? { day, calls: 0, totalTokens: 0, costCny: 0 }
    dEntry.calls += 1
    dEntry.totalTokens += t
    dEntry.costCny += costCny
    dayMap.set(day, dEntry)

    recent.push({
      at: r.at || '',
      day,
      model,
      promptTokens: p,
      cachedTokens: c,
      completionTokens: o,
      totalTokens: t,
      costCny,
      estimated: Boolean(r.estimated),
      source: r.source || 'chat',
    })
  }

  const last7Days: BillingDaySummary[] = []
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const key = localDayKey(d)
    last7Days.push(dayMap.get(key) ?? { day: key, calls: 0, totalTokens: 0, costCny: 0 })
  }

  const currentModel = String(activeModel || '').trim() || recent.at(-1)?.model || 'deepseek-chat'
  return {
    totalCostCny,
    todayCostCny,
    monthCostCny,
    totalSavedCny,
    totalCalls,
    todayCalls,
    totalPromptTokens,
    totalCachedTokens,
    totalCompletionTokens,
    totalTokens,
    currentModel,
    currentRate: resolveModelRate(currentModel, customRates),
    byModel: [...modelMap.values()].sort((a, b) => b.costCny - a.costCny),
    byDay: last7Days,
    recent: recent.slice(-24).reverse(),
    customRates,
  }
}

export function clearBillingLedger(dir: string): void {
  if (!dir) return
  try {
    const file = billingLedgerFile(dir)
    if (fs.existsSync(file)) fs.unlinkSync(file)
  } catch {
    /* ignore */
  }
}
