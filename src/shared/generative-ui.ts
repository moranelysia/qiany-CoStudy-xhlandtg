export const UI_LIMITS = { html: 24_000, css: 6_000, js: 18_000, state: 3_000, wire: 52_000 } as const

// Independent reference used for the optional recorded vocabulary assessment.
export const VOCABULARY = {
  apple: '苹果', bridge: '桥', eager: '渴望的', fragile: '易碎的', generous: '慷慨的',
  harvest: '收获', journey: '旅程', lantern: '灯笼', quiet: '安静的', recipe: '食谱',
  shelter: '庇护所', whisper: '低语',
} as const

export type VocabularyItem = { word: keyof typeof VOCABULARY; options: string[] }

export interface GeneratedUi {
  id: string
  version: 1
  title: string
  instruction: string
  topic: string
  html: string
  css: string
  js: string
  data: string
  assessment?: VocabularyItem[]
  questionCount?: number
}

export interface UiTrial { module: GeneratedUi; state: string }
export type GeneratedActivity = { status: 'ready'; module: GeneratedUi } | { status: 'invalid'; expectedQuestions?: number; trialFailed?: boolean; updateFailed?: boolean }
export type UiRepair = 'browser-api'

export interface UiInput {
  type: 'click' | 'input' | 'change'
  action: string
  value: string
  range?: boolean
  initial?: number
}

export interface ControlTrace { action: string; from?: number; to?: number; clicks?: number }


export type ExperimentSlot = 'A' | 'B'
interface Snapshot { state: string; samples: ControlTrace[] }

// Only bounded numeric observations from the host may reach the tutor.
export function observations(values: unknown): ControlTrace[] {
  const result: ControlTrace[] = []
  if (!Array.isArray(values)) return result
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e9
  for (const c of values.slice(-8)) {
    if (!c || typeof c.action !== 'string' || !/^[\w.:-]{1,40}$/.test(c.action)) continue
    if (finite(c.from) && finite(c.to)) result.push({ action: c.action, from: c.from, to: c.to })
    else if (finite(c.clicks) && Number.isInteger(c.clicks) && c.clicks > 0 && c.clicks <= 10000)
      result.push({ action: c.action, clicks: c.clicks })
  }
  return result
}

export interface ActivityRecord {
  reflection?: { text:string; controls:string }
  samples?: ControlTrace[]
  snapshots?: Partial<Record<ExperimentSlot, Snapshot>>
  control?: ControlTrace
  state: string
  topic?: string
  attempts: number
  startedAt?: string
  completedAt?: string
  elapsedMs: number
  answers?: number[]
  pendingAnswers?: number[]
  correct?: boolean[]
  score?: number
}

export function describeExperiment(record: ActivityRecord): string {
  const describe = (items?: ControlTrace[]) => observations(items).map(item =>
    item.action + (item.to !== undefined ? ' ' + item.from + ' → ' + item.to : ' × ' + item.clicks)).join('，')
  const { A, B } = record.snapshots ?? {}
  return [A && 'A · ' + describe(A.samples), B && 'B · ' + describe(B.samples), describe(record.samples)]
    .filter(Boolean).join(' / ')
}

export type ActivityAction =
  | { type:'reflect'; text:string }
  | { type: 'read' | 'pause' }
  | { type: 'pin'; slot: ExperimentSlot }
  | { type: 'start'; restart?: boolean; restore?: ExperimentSlot }
  | { type: 'save'; state: string; control?: ControlTrace; samples?: ControlTrace[] }
  | { type: 'offer'; answers: number[] }
  | { type: 'finish'; answers?: number[] }

export function validState(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > UI_LIMITS.state) return false
  try {
    const data: unknown = JSON.parse(value)
    return !!data && typeof data === 'object' && !Array.isArray(data)
  } catch {
    return false
  }
}

export function verifyVocabulary(value: unknown): VocabularyItem[] | undefined {
  if (!Array.isArray(value) || value.length !== 5) return
  const items: VocabularyItem[] = []
  for (const item of value) {
    const word: unknown = item?.word
    const choices: unknown = item?.options
    if (typeof word !== 'string' || !Object.hasOwn(VOCABULARY, word) || !Array.isArray(choices) ||
        choices.length !== 4 || !choices.every((choice) => typeof choice === 'string' && choice.trim().length > 0 && choice.length <= 36)) return
    const key = word as VocabularyItem['word']
    const options = choices.map((choice: string) => choice.trim())
    if (new Set(options).size !== options.length || !options.includes(VOCABULARY[key]) ||
        items.some((existing) => existing.word === key)) return
    items.push({ word: key, options })
  }
  return items
}

export function scoreVocabulary(items: VocabularyItem[], answers: unknown): number | undefined {
  if (!Array.isArray(answers) || answers.length !== items.length ||
      answers.some((answer) => !Number.isInteger(answer) || answer < 0 || answer > 3)) return
  return items.reduce((score, item, index) => score + Number(item.options[answers[index]] === VOCABULARY[item.word]), 0)
}

export function transitionActivity(
  module: GeneratedUi, previous: ActivityRecord | undefined, action: ActivityAction, activeSince: number | undefined,
): { record: ActivityRecord; activeSince?: number } {
  const record: ActivityRecord = previous && validState(previous.state) &&
    Number.isInteger(previous.attempts) && Number.isFinite(previous.elapsedMs)
    ? { ...previous }
    : { state: module.data, attempts: 0, elapsedMs: 0 }
  const demo = !module.questionCount && !module.assessment
  if (demo) {
    record.samples = observations(record.samples ?? [record.control])
    record.control = record.samples.at(-1)
    const snapshots: ActivityRecord['snapshots'] = {}
    for (const key of ['A', 'B'] as const) {
      const item = record.snapshots?.[key]
      if (validState(item?.state)) snapshots[key] = { state: item.state, samples: observations(item.samples) }
    }
    record.snapshots = snapshots
  }
  if (action.type === 'read') return { record, activeSince }
  if (action.type === 'reflect') {
    if (!demo || !record.attempts || typeof action.text !== 'string' || !action.text.trim() || action.text.length > 300)
      throw Error('请填写实验观察')
    record.reflection = { text:action.text.trim(), controls:describeExperiment(record) }
    return { record, activeSince }
  }
  if (action.type === 'pin' || (action.type === 'start' && action.restore !== undefined)) {
    const slot = action.type === 'pin' ? action.slot : action.restore
    if (!demo || !record.attempts || !record.snapshots || (slot !== 'A' && slot !== 'B')) throw Error('不能保存这组实验')
    if (action.type === 'pin') {
      record.snapshots[slot] = { state: record.state, samples: record.samples ?? [] }
      return { record, activeSince }
    }
    const item = record.snapshots[slot]
    if (!item || action.restart) throw Error('无法恢复这组实验')
    record.state = item.state
    record.samples = item.samples
    record.control = item.samples.at(-1)
  }

  if (action.type === 'start') {
    record.topic ??= module.topic
    if (action.restart === true) { record.state = module.data; delete record.control; delete record.samples }
    if (record.attempts === 0 || action.restart === true) record.attempts = Math.min(record.attempts + 1, 1000)
    record.startedAt ??= new Date().toISOString()
    if (!record.completedAt) activeSince ??= performance.now()
  } else if (action.type === 'save') {
    if (!record.attempts || !validState(action.state)) throw new Error('无法保存此交互状态。')
    record.state = action.state
    // Never use module-supplied scores or free-form state as learner feedback.
    if (demo) {
      for (const sample of observations(action.samples ?? [action.control])) {
        record.samples = [...(record.samples ?? []).filter(s => s.action !== sample.action), sample].slice(-8)
        record.control = sample
      }
    }
  } else if (action.type === 'offer') {
    if (!record.attempts || !module.assessment || scoreVocabulary(module.assessment, action.answers) === undefined) {
      throw new Error('这组作答无法校验。')
    }
    if (!record.completedAt && !record.pendingAnswers) record.pendingAnswers = action.answers.slice()
  } else if (action.type === 'pause' || action.type === 'finish') {
    if (action.type === 'finish') {
      if (record.completedAt) return { record, activeSince }
      if (!record.attempts) throw new Error('请先启动演示。')
      if (module.assessment) {
        if (action.answers && action.answers.some((answer, i) => answer !== record.pendingAnswers?.[i])) {
          throw new Error('待确认的首次作答已经锁定。')
        }
        const score = scoreVocabulary(module.assessment, record.pendingAnswers)
        if (score === undefined) throw new Error('请确认全部选项后再提交。')
        record.answers = record.pendingAnswers?.slice()
        record.correct = module.assessment.map((item, index) =>
          item.options[record.pendingAnswers?.[index] ?? -1] === VOCABULARY[item.word])
        delete record.pendingAnswers
        record.score = score
      } else if (action.answers !== undefined) {
        throw new Error('此演示没有可核验的评分数据。')
      }
      record.completedAt = new Date().toISOString()
    }
    if (activeSince !== undefined) {
      record.elapsedMs = Math.min(30 * 60 * 1000, record.elapsedMs + Math.round(performance.now() - activeSince))
      activeSince = undefined
    }
  } else {
    throw new Error('不支持的交互记录操作。')
  }
  return { record, activeSince }
}
