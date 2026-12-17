export type TeachingStep = 'probe' | 'hint' | 'visual' | 'foundation' | 'retest' | 'challenge' | 'review'
export interface TeachingMove {
  step: TeachingStep
  point: string
  label: string
  reason: string
  request: string
}
export interface MaterialExcerpt { location: string; text: string }
export interface TopicEvidence {
  name: string
  related?: string[]
  strategies?: Array<{ sessionId:string; at: string; label: string; reason: string; excerpt: string }>
  experiments?: Array<{ title: string; controls: string; note?: string; completed: boolean }>
  lesson?: { text: string; material?: MaterialExcerpt[]; at?: string; question?: string }
  notes?: Array<{at: string; text: string}>
  move?: TeachingMove
  mastery?: number
  seen: boolean
  taught: boolean
  attempts: Array<{ sessionId?:string; mode?:import('./learn-quiz').AnswerMode; history?: PracticeRow['history']; material?: MaterialExcerpt[]; explanation?: string; tutor?: string; question: string; answer: string; correct: boolean; verified: boolean; at: string }>
  pending: number
  corrected: number
  passed: number
}
// Count distinct exercises, using the latest result at each step. A repeated click
// must never turn one question into multiple independent samples.
export function learningTrail(p: TopicEvidence) {
  const rate = (items: {correct: boolean}[]) => items.length
    ? items.filter(a => a.correct).length + ' / ' + items.length : '—'
  const last = (kind: '订正' | '复测') => p.attempts.flatMap(a => {
    const result = a.history?.findLast(h => h.kind === kind)
    return result ? [result] : []
  })
  const waiting = p.attempts.some(a => !a.correct && a.history?.at(-1)?.kind === '订正' && a.history.at(-1)?.correct)
  return {
    first: rate(p.attempts), correction: rate(last('订正')), retest: rate(last('复测')),
    status: p.pending ? '待订正' : waiting ? '待复测' : !p.attempts.length ? '尚未测评' :
      p.passed ? '复测通过' : '已首答'
  }
}

export type PracticeStage = 'correct' | 'correcting' | 'retest' | 'passed'
export interface PracticeRow {
  id: string
  sessionId: string
  point: string
  question: string
  source: '单题' | '题组' | '核验词库' | '本地核验'
  variantVerified?: boolean
  variant?: string
  stage: PracticeStage
  version: number
  options: string[]
  reference: string
  explanation: string
  history: Array<{ verified?: boolean; variant?: string; explanation?: string; kind: '首答' | '订正' | '复测'; answer: string; correct: boolean; at: string }>
}
export interface PracticeAnswer { id: string; version: number; option: number }
export interface PracticeView { unavailable?: boolean; verified: number; total: number; firstCorrect: number; rows: PracticeRow[] }

export function verifiedSource(source: PracticeRow['source']): boolean {
  return source === '核验词库' || source === '本地核验'
}

/** Descriptive evidence only. Difficulty, hints and guessing cannot be inferred from a click. */
export function evidenceLabel(p: TopicEvidence): string {
  const distinct = new Map<string,boolean>()
  for (const a of [...p.attempts].sort((a,b) => a.at.localeCompare(b.at))) {
    const key = a.question.trim().replace(/\s+/g, ' ')
    if (a.verified && (!a.mode || a.mode === '独立作答') && key && !distinct.has(key)) distinct.set(key,a.correct)
  }
  if (!distinct.size) return p.attempts.some(a=>a.verified) ? '待独立验证' : p.attempts.length ? '仅有模型参考作答' : '尚未测评'
  const count = [...distinct.values()].filter(Boolean).length
  const retests = p.attempts.filter(a => a.history?.some(h => h.kind === '复测' && h.verified && h.correct && h.variant && h.variant !== a.question))
  return '核验首答（去重，排除自报提示与猜测） ' + count + '/' + distinct.size +
    (distinct.size < 3 ? ' · 样本较少' : '') +
    (retests.length ? ' · 核验变式通过 ' + retests.length + ' 题' : '')
}

export function evidenceDetails(p: TopicEvidence, esc: (value: string) => string): string {
  const strategies = (p.strategies ?? []).map(s => {
    const after = p.attempts.filter(a=>a.sessionId === s.sessionId).flatMap(a => [
      {at:a.at, correct:a.correct, verified:a.verified, kind:'首答'},
      ...(a.history ?? []),
    ]).filter(a => a.at > s.at).sort((a,b) => a.at.localeCompare(b.at))[0]
    const outcome = after ? '随后' + after.kind + (after.correct ? '答对' : '答错') +
      (after.verified ? '（本地核验）' : '（模型参考）') : '尚无后续作答'
    return '<p><b>' + esc(s.label) + '</b> · ' + esc(s.reason) + '</p><p>' + esc(s.excerpt) + '</p><p>' + esc(outcome) + '</p>'
  }).join('')
  const experiments = (p.experiments ?? []).map(e =>
    '<p><b>' + esc(e.title) + '</b> · ' + (e.completed ? '已结束演示' : '已操作') + '</p>' +
    (e.controls ? '<p>' + esc(e.controls) + '</p>' : '') +
    '<p>' + (e.note ? '我的观察 · ' + esc(e.note) : '尚未记录观察') + '</p>'
  ).join('')
  return (strategies ? '<details><summary>教学调整与后续作答</summary>' + strategies + '</details>' : '') +
    (experiments ? '<details><summary>实验记录 · 不计入成绩</summary>' + experiments + '</details>' : '')
}
