/**
 * 教材驱动学习方案（DeepTutor 风格 Mastery Path + Document Grounding）共享类型定义。
 */

export type StudyPace = 'relaxed' | 'standard' | 'intensive'

export type StudyStageStatus = 'pending' | 'active' | 'completed'

export interface MaterialChunk {
  id: string
  fileName: string
  sectionTitle: string
  page?: number
  text: string
}

export interface ParsedMaterialFile {
  id: string
  fileName: string
  ext: string
  bytes: number
  chars: number
  pages?: number
  sections: number
  warning?: string
  chunks: MaterialChunk[]
}

export interface StageKeyPoint {
  id: string
  name: string
  done: boolean
  mastery: number
  /** 系统监测到的真实学习进度（0-100，未学习为 0） */
  progress?: number
  studyTurns?: number
  quizTotal?: number
  quizCorrect?: number
  masteryBonus?: number
  firstCorrectAt?: string
  delayedCheck?: 'passed' | 'missed'
  lastStudiedAt?: string
}

export type PointBoostAction = 'teach' | 'quiz' | 'both' | 'none'

export interface StagePointEvaluation {
  delayedCheck?: StageKeyPoint['delayedCheck']
  pointId?: string
  name: string
  mastery: number
  progress?: number
  status?: 'unstudied' | 'in_progress' | 'mastered'
  studyTurns?: number
  quizTotal?: number
  quizCorrect?: number
  comment: string
  improvementPlan?: string
  encouragement?: string
  boostAction?: PointBoostAction
}

export interface StageSummary {
  generatedAt: string
  usedModel: boolean
  stageCompleted?: boolean
  stageProgressPercent?: number
  takeaways: string[]
  pointEvaluations: StagePointEvaluation[]
  weaknesses: string[]
  reviewAdvice: string
  companionNote: string
  nextPreview: string
  isGraduation?: boolean
  markdown: string
}

export interface StudyStage {
  id: string
  index: number
  title: string
  goal: string
  estimatedMinutes: number
  sourceRefs: string[]
  chunkIds: string[]
  keyPoints: StageKeyPoint[]
  status: StudyStageStatus
  startedAt?: string
  completedAt?: string
  summary?: StageSummary
  progressReport?: StageSummary
}

export interface StudyPlanRef {
  planId: string
  stageId: string
}

export interface StudyPlan {
  /** Receipts are hashes, never question or conversation text. */
  progressReceipts?: string[]
  id: string
  title: string
  course: string
  stage: string
  pace: StudyPace
  focusNote?: string
  sourceFiles: Array<{
    fileName: string
    ext: string
    chars: number
    pages?: number
    chunks: number
  }>
  createdAt: string
  updatedAt: string
  activeStageIndex: number
  stages: StudyStage[]
}

export interface StudyPlanSummaryItem {
  id: string
  title: string
  course: string
  sourceFileNames: string[]
  completedStages: number
  totalStages: number
  progressPercent: number
  activeStageTitle: string
  updatedAt: string
  isActive: boolean
}

export interface StudyPlanDraftRequest {
  materials: ParsedMaterialFile[]
  pace: StudyPace
  stage: string
  focusNote?: string
}

export interface StudyPlanDraftResult {
  ok: boolean
  plan?: StudyPlan
  chunks?: MaterialChunk[]
  usedModel?: boolean
  note?: string
  error?: string
}

export interface StudyPlanPickResult {
  ok: boolean
  canceled?: boolean
  files?: ParsedMaterialFile[]
  error?: string
}

export interface StudyPlanCompleteResult {
  ok: boolean
  plan?: StudyPlan
  completedStage?: StudyStage
  summary?: StageSummary
  stageCompleted?: boolean
  nextStage?: StudyStage | null
  error?: string
}

/** Visible request only. Keep the report's private teaching guidance out of chat history. */
export function boostRequest(ev: Pick<StagePointEvaluation, 'name' | 'boostAction' | 'progress'>): string {
  const topic = '「' + ev.name + '」'
  const mode = ev.boostAction || (ev.progress ? 'both' : 'teach')
  if (mode === 'quiz') return '请围绕' + topic + '出一道练习题，让我自己试试。'
  if (mode === 'teach') return '请带我学一遍' + topic + '，再出一道基础题。'
  return '请讲讲' + topic + '容易出错的地方，再出一道变式题。'
}

export function practiceEvidence(point: Pick<StageKeyPoint, 'quizTotal' | 'quizCorrect' | 'studyTurns' | 'delayedCheck'>): string {
  if (!point.quizTotal) return `对话 ${point.studyTurns ?? 0} 轮 · 尚无核验作答`
  const stability = point.delayedCheck === 'passed' ? '间隔复测通过' : point.delayedCheck === 'missed' ? '间隔复测需巩固' : '待间隔复测'
  const correct = point.quizCorrect ?? 0
  const estimate = point.quizTotal < 3 ? '掌握度待验证' : '核验正确率 ' + Math.round(correct / point.quizTotal * 100) + '%'
  return `核验首答 ${correct}/${point.quizTotal} · ${estimate} · ${stability}`
}

// Task checkboxes are independent of practice evidence, including on old plans.
export function practiceProgress(point: StageKeyPoint): number {
  return Number.isFinite(point.progress) ? Math.max(0, Math.min(100, Math.round(point.progress!))) : 0
}

export function calcPlanProgress(plan: StudyPlan) {
  const totalStages = plan.stages.length
  const completedStages = plan.stages.filter(s => s.status === 'completed').length
  const points = plan.stages.flatMap(stage => stage.keyPoints)
  const totalPoints = points.length
  const donePoints = points.filter(point => point.done).length
  const progressPercent = totalPoints ? Math.round(points.reduce((n, point) => n + practiceProgress(point), 0) / totalPoints) : 0
  return { completedStages, totalStages, donePoints, totalPoints, progressPercent }
}
