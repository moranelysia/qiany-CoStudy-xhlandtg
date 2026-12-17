import { verifiedSource } from '../../shared/practice'
import { checkObjective } from '../../shared/objective'
import { existsSync, mkdirSync } from 'node:fs'
import { readJson, saveJson } from '../study-plan/persistence'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import type { PracticeRow, PracticeAnswer, PracticeView } from '../../shared/practice'
import type { StudyPlanRef } from '../../shared/study-plan'
import type { LearnQuiz } from '../../shared/learn-quiz'
import { VOCABULARY } from '../../shared/generative-ui'
import { listPoints, nextMastery, upsertPoint } from './points'
import { getActivePlan, trackStudyPlanProgress } from '../study-plan/store'
import type { MistakeRecord } from './mistakes'

type Item = Omit<LearnQuiz, 'id'>
export interface Entry extends Omit<PracticeRow, 'options' | 'history' | 'version' | 'variant' | 'reference'> {
  sessionId: string
  plan?: StudyPlanRef
  options: string[]
  correctIndex: number
  variant?: Item
  attempts: Array<{ mode?: import('../../shared/learn-quiz').AnswerMode; variant?: Item; option: number; kind: '首答' | '订正' | '复测'; at: string }>
}

const file = (dir: string) => join(dir, '测验记录.json')
function read(dir: string): Entry[] {
  const path = file(dir)
  if (!existsSync(path) && !existsSync(path + '.bak')) return []
  return readJson(path, raw => {
    const data = raw as { version: number; entries: Entry[] }
    const validItem = (q: Item) => typeof q?.question === 'string' && typeof q.explanation === 'string' &&
      Array.isArray(q.options) && q.options.every(o => typeof o === 'string') &&
      Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length
    if (data?.version !== 1 || !Array.isArray(data.entries) || !data.entries.every(e =>
      validItem(e) && typeof e.id === 'string' && typeof e.sessionId === 'string' && typeof e.point === 'string' &&
      ['correct', 'correcting', 'retest', 'passed'].includes(e.stage) && (!e.variant || validItem(e.variant)) &&
      Array.isArray(e.attempts) && e.attempts.length && e.attempts.every(a =>
        (!a.variant || validItem(a.variant)) && Number.isFinite(Date.parse(a.at)) &&
        Number.isInteger(a.option) && a.option >= 0 && a.option < (a.variant ?? e).options.length)
    )) throw Error('无法读取测验记录')
    return data.entries
  })
}
function save(dir: string, entries: Entry[]): void {
  mkdirSync(dir, { recursive: true })
  saveJson(file(dir), { version: 1, entries })
}

export function groupId(sessionId: string, cardId: string): string {
  return createHash('sha256').update(JSON.stringify([sessionId, cardId])).digest('hex')
}

// Record one immutable first attempt per session, card and question. Resets are visual practice.
export function recordPractice(dir: string, context: {
  mode?: import('../../shared/learn-quiz').AnswerMode; sessionId: string; cardId: string; source: Entry['source']; point: string; plan?: StudyPlanRef
}, items: Item[], answers: number[]): boolean {
  if (context.source === '本地核验') return false
  if (!items.length || items.length > 20 || answers.length !== items.length) return false
  const entries = read(dir)
  const group = groupId(context.sessionId, context.cardId)
  if (entries.some(e => e.id === group + '-0')) return false
  const plan = context.plan && getActivePlan(dir)
  const stage = plan && plan.id === context.plan?.planId ? plan.stages.find(s => s.id === context.plan?.stageId) : undefined
  const at = new Date().toISOString()
  for (const [i, q] of items.entries()) {
    const option = answers[i]
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 ||
        ![option, q.correctIndex].every(n => Number.isInteger(n) && n >= 0 && n < q.options.length) ||
        ![q.question, q.explanation, ...q.options].every(s => typeof s === 'string' && s.length <= 2000)) return false
    if (context.source === '核验词库') {
      const word = q.question.split(' ')[0] as keyof typeof VOCABULARY
      if (!Object.hasOwn(VOCABULARY, word) || q.options[q.correctIndex] !== VOCABULARY[word]) return false
    }
    const checked = q.verified ? checkObjective(q.question, q.options) : undefined
    if (q.verified && (!checked || checked === 'ambiguous' || checked.correctIndex !== q.correctIndex)) return false
    const proof = checked && checked !== 'ambiguous' ? checked : undefined
    const points = stage?.keyPoints.filter(p => p.name && q.question.includes(p.name)) ?? []
    const point = proof ? proof.point : points.length === 1 ? points[0].name :
      context.source === '核验词库' ? q.question.split(' ')[0] : q.point || context.point
    entries.push({
      id: group + '-' + i, sessionId: context.sessionId, point, plan: context.plan,
      source: proof ? '本地核验' : context.source, question: q.question, options: q.options, correctIndex: q.correctIndex,
      explanation: proof?.explanation ?? q.explanation, stage: option === q.correctIndex ? 'correct' : 'correcting',
      attempts: [{ option, at, mode:context.mode, kind: '首答' }],
    })
  }
  save(dir, entries)
  // Only independent local keys can update mastery. Replays, corrections and model keys cannot.
  for (const row of entries.slice(-items.length)) {
    if (!verifiedSource(row.source) || (context.mode && context.mode !== '独立作答')) continue
    const correct = row.attempts[0].option === row.correctIndex
    const prev = listPoints(dir).find(p => p.name === row.point)?.mastery ?? 0
    upsertPoint(dir, { name: row.point, source: context.sessionId, mastery: nextMastery(prev, correct) })
    if (row.plan) {
      try { trackStudyPlanProgress(dir, { ...row.plan, eventId: row.id, kind: 'quiz', question: row.source === '本地核验' ? row.point : row.question, correct }) }
      catch { console.warn('[PLAN] Quiz recorded but progress sync unavailable') }
    }
  }
  return true
}

export async function prepareVariant(dir: string, id: string, version: number, generate: (request: string) => Promise<Item | undefined>): Promise<boolean> {
  const original = read(dir).find(r => r.id === id)
  if (!original || original.stage !== 'retest' || original.variant || original.attempts.length !== version) return false
  const item = await generate(JSON.stringify({
    point: original.point, question: original.question, selected: original.options[original.attempts[0].option],
    reference: original.options[original.correctIndex], analysis: original.explanation,
  }))
  if (!item || item.question.trim() === original.question || original.attempts.some(a => a.variant?.question === item.question)) return false
  // Re-read after the asynchronous call so another submission can never be rolled back.
  const entries = read(dir)
  const row = entries.find(r => r.id === id)
  if (!row || row.stage !== 'retest' || row.variant || row.attempts.length !== version) return false
  row.variant = item
  save(dir, entries)
  return true
}

// Keep the order stable across reloads. Rotate for unaided recall after correction.
function order(e: Entry): number[] {
  if (e.variant) return e.variant.options.map((_,i) => i)
  return e.options.map((_, i) => e.stage === 'retest'
    ? (i + 1 + (e.attempts.length % (e.options.length - 1))) % e.options.length : i)
}

export function reviewPractice(dir: string, input: PracticeAnswer): boolean {
  if (!input || typeof input.id !== 'string' || !Number.isInteger(input.option)) return false
  const entries = read(dir)
  const e = entries.find(item => item.id === input.id)
  if (!e || (e.variant ? -e.attempts.length : e.attempts.length) !== input.version || (e.stage !== 'correcting' && e.stage !== 'retest')) return false
  const option = order(e)[input.option]
  if (option === undefined) return false
  const retest = e.stage === 'retest'
  const key = e.variant?.correctIndex ?? e.correctIndex
  e.attempts.push({ option, variant: e.variant, kind: retest ? '复测' : '订正', at: new Date().toISOString() })
  delete e.variant
  e.stage = option !== key ? 'correcting' : retest ? 'passed' : 'retest'
  save(dir, entries)
  return true
}

export function inScope(plan?: StudyPlanRef, filter?: StudyPlanRef | null): boolean {
  return filter === undefined || (filter === null ? !plan : plan?.planId === filter.planId && plan.stageId === filter.stageId)
}

export function practiceView(dir: string, sessionId?: string, filter?: StudyPlanRef | null,
  observe?: (entry: Entry) => void): PracticeView {
  let entries: Entry[]
  try { entries = read(dir).filter(e => (sessionId === undefined || e.sessionId === sessionId) && inScope(e.plan, filter)) }
  catch { return { unavailable: true, total: 0, firstCorrect: 0, verified: 0, rows: [] } }
  if (observe) entries.forEach(observe)
  const missed = entries.filter(e => e.stage !== 'correct')
  const rows = missed.reverse().sort((a,b) => Number(a.stage === 'passed') - Number(b.stage === 'passed')).map(e => ({
    id: e.id, sessionId: e.sessionId, source: e.source, question: e.question, point: e.point, stage: e.stage,
    variant: e.variant?.question, variantVerified: e.variant?.verified, version: e.variant ? -e.attempts.length : e.attempts.length,
    options: order(e).map(i => (e.variant ?? e).options[i]),
    reference: e.stage === 'retest' ? '' : e.options[e.correctIndex],
    explanation: e.stage === 'retest' ? '' : e.explanation,
    history: e.attempts.map(a => ({ kind: a.kind, at: a.at, variant: a.variant?.question, explanation: a.variant ? a.variant.options[a.variant.correctIndex] + ' · ' + a.variant.explanation : undefined, answer: (a.variant ?? e).options[a.option], correct: a.option === (a.variant ?? e).correctIndex })),
  }))
  return { verified: entries.filter(e => verifiedSource(e.source)).length, total: entries.length, firstCorrect: entries.length - missed.length, rows }
}

// Project the same records into the existing profile, tutor and reports without a second write.
export function practiceMistakes(dir: string): MistakeRecord[] {
  return practiceView(dir).rows.map(r => ({
    id: r.id, point: r.point, question: r.question, approach: r.history[0].answer, errorType: r.source === '核验词库' ? '概念混淆' as const : '其他' as const,
    wrongStep: r.question.slice(0, 100) + ' · ' + (r.stage === 'passed' ? '复测通过' : r.stage === 'retest' ? '已订正，待复测' : '待订正'),
    corrected: r.stage === 'passed', corrections: r.history.filter(a => a.kind === '订正' && a.correct).length,
    recurrences: r.history.filter(a => a.kind === '复测' && !a.correct).length,
    createdAt: r.history[0].at, lastSeenAt: r.history.at(-1)!.at, sessionId: r.sessionId,
  }))
}
