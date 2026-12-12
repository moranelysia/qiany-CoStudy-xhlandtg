export type TeachingStep = 'probe' | 'hint' | 'visual' | 'foundation' | 'retest' | 'challenge' | 'review'
export interface TeachingMove {
  step: TeachingStep
  point: string
  label: string
  reason: string
  request: string
}
export interface TopicEvidence {
  name: string
  move?: TeachingMove
  mastery?: number
  seen: boolean
  taught: boolean
  attempts: Array<{ question: string; answer: string; correct: boolean; verified: boolean; at: string }>
  pending: number
  corrected: number
  passed: number
}
export type PracticeStage = 'correct' | 'correcting' | 'retest' | 'passed'
export interface PracticeRow {
  id: string
  sessionId: string
  point: string
  question: string
  source: '单题' | '题组' | '核验词库'
  variant?: string
  stage: PracticeStage
  version: number
  options: string[]
  reference: string
  explanation: string
  history: Array<{ variant?: string; explanation?: string; kind: '首答' | '订正' | '复测'; answer: string; correct: boolean; at: string }>
}
export interface PracticeAnswer { id: string; version: number; option: number }
export interface PracticeView { verified: number; total: number; firstCorrect: number; rows: PracticeRow[] }
