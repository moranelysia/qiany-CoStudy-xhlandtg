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
  lesson?: { text: string; material?: MaterialExcerpt[]; at?: string; question?: string }
  notes?: Array<{at: string; text: string}>
  move?: TeachingMove
  mastery?: number
  seen: boolean
  taught: boolean
  attempts: Array<{ history?: PracticeRow['history']; material?: MaterialExcerpt[]; explanation?: string; tutor?: string; question: string; answer: string; correct: boolean; verified: boolean; at: string }>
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
