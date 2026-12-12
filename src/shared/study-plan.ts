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
  lastStudiedAt?: string
}

export type PointBoostAction = 'teach' | 'quiz' | 'both' | 'none'

export interface StagePointEvaluation {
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

// Installed releases store fractional progress. Only legacy records lack this field.
export function calcPlanProgress(plan: StudyPlan) {
  const totalStages = plan.stages.length
  const completedStages = plan.stages.filter(s => s.status === 'completed').length
  let totalPoints = 0, donePoints = 0, sum = 0
  for (const stage of plan.stages) {
    for (const point of stage.keyPoints) {
      const value = Number.isFinite(point.progress)
        ? Math.max(0, Math.min(100, Math.round(point.progress!)))
        : (stage.status === 'completed' || point.done ? 100 : 0)
      sum += value
      totalPoints++
      if (value === 100) donePoints++
    }
  }
  const progressPercent = Math.round(totalPoints ? sum / totalPoints : 100 * completedStages / (totalStages || 1))
  return { completedStages, totalStages, donePoints, totalPoints, progressPercent }
}
