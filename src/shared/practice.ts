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
