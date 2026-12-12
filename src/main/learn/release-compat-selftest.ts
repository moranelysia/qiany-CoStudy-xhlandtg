import { strict as assert } from 'node:assert'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { StudyPlan } from '../../shared/study-plan'
import { normalizeCard } from '../character'
import { completeStageWithSummary } from '../study-plan/summary'
import { activeStudyPlanRef, calcPlanProgress, readPlanById, selectActivePlan, trackStudyPlanProgress } from '../study-plan/store'
import { collectChunks } from './retrieval'
import { appendMessage, bindSessionCard, createSession, ensureSessionForCard, loadMessages } from './session-store'

export async function verifyReleaseCompatibility(): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'costudy-release-compat-'))
  const now = new Date().toISOString()
  const legacy: StudyPlan = {
    id: 'plan-test-v129',
    title: '二次函数',
    stage: '高中',
    course: '数学',
    pace: 'standard',
    sourceFiles: [],
    createdAt: now,
    updatedAt: now,
    activeStageIndex: 1,
    stages: [
      {
        id: 'stage-1', index: 0, title: '认识函数', goal: '识别二次函数', estimatedMinutes: 25,
        sourceRefs: [], chunkIds: [], status: 'completed', completedAt: now,
        keyPoints: [{ id: 'point-1', name: '识别二次函数', done: true, mastery: 0.82 }],
      },
      {
        id: 'stage-2', index: 1, title: '图像', goal: '判断开口方向', estimatedMinutes: 25,
        sourceRefs: [], chunkIds: [], status: 'active',
        keyPoints: [
          { id: 'point-2', name: '开口方向', done: true, mastery: 0.8 },
          { id: 'point-3', name: '对称轴', done: false, mastery: 0.25 },
        ],
      },
    ],
  }
  const planDir = join(root, '学习方案', legacy.id)
  mkdirSync(planDir, { recursive: true })
  writeFileSync(join(planDir, 'plan.json'), JSON.stringify(legacy))
  assert(selectActivePlan(root, legacy.id))
  const initial = readPlanById(root, legacy.id)
  assert(initial)
  assert.deepEqual(initial.stages, legacy.stages)
  assert.deepEqual(calcPlanProgress(initial), {
    completedStages: 1, totalStages: 2, donePoints: 2, totalPoints: 3, progressPercent: 67,
  })

  const fractional = structuredClone(initial)
  fractional.stages[1].keyPoints[0].progress = 19
  assert.equal(calcPlanProgress(fractional).progressPercent, 40)
  assert.equal(calcPlanProgress(fractional).donePoints, 1)

  const ref = activeStudyPlanRef(root)
  assert(ref)
  let finish!: (body: string) => void
  const waiting = new Promise<string>((resolve) => { finish = resolve })
  const report = completeStageWithSummary({
    dataDir: root, ...ref, reportOnly: true,
    card: normalizeCard({}, ''),
    recentMessages: [],
    client: { name: 'local-test', model: 'test', complete: () => waiting },
  })
  const tracked = trackStudyPlanProgress(root, { ...ref, kind: 'quiz', explicitPointId: 'point-2', correct: true })
  assert.equal(tracked?.stages[1].keyPoints[0].quizTotal, 1)
  assert.equal(trackStudyPlanProgress(root, { ...ref, stageId: 'stage-1', kind: 'quiz', question: '开口方向', correct: true }), null)
  finish('{}')
  assert.equal((await report).ok, true)
  const updated = readPlanById(root, legacy.id)
  assert(updated)
  assert.deepEqual(updated.stages[0], legacy.stages[0])
  assert.equal(updated.stages[1].keyPoints[0].quizTotal, 1)
  assert.equal(updated.stages[1].keyPoints[0].done, true)
  assert.equal(updated.stages[1].keyPoints[0].mastery, 0.8)
  assert.equal(updated.stages[1].progressReport?.pointEvaluations[0].quizTotal, 1)
  assert.equal(updated.stages[1].summary, undefined)
  assert.equal(updated.stages[1].status, 'active')
  assert.equal(updated.activeStageIndex, 1)
  const completion = await completeStageWithSummary({
    dataDir: root, ...ref, card: normalizeCard({}, ''), recentMessages: [], client: null,
  })
  assert.equal(completion.completedStage?.status, 'completed')
  assert.equal(completion.completedStage?.keyPoints[0].quizTotal, 1)
  assert.equal(completion.completedStage?.progressReport?.pointEvaluations[0].quizTotal, 1)

  const unbound = createSession(root)
  assert(appendMessage(root, unbound.id, 'user', '这是一段未标记角色的旧会话。').ok)
  assert(appendMessage(root, unbound.id, 'assistant', '这是旧版答复。').ok)
  const first = ensureSessionForCard(root, 'role-first')
  assert.notEqual(first.id, unbound.id)
  assert.equal(loadMessages(root, unbound.id).length, 2)
  assert.equal(collectChunks(root, 'role-first').length, 0)
  bindSessionCard(root, unbound.id, 'role-first')
  assert.equal(collectChunks(root, 'role-first')[0]?.sessionId, unbound.id)
  assert.equal(collectChunks(root, 'role-second').length, 0)
  console.log('[GENUITEST] PASS v1.0.29 history, legacy completion, concurrent report and role ownership')
}
