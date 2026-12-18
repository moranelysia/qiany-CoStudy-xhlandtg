/**
 * 教材驱动学习方案模块（DeepTutor 风格 Mastery Path + Document Grounding）主进程统一入口。
 *
 * 宿主只需做两处最小接线：
 *   1. 启动时调用 `registerStudyPlanIpc({ ... })` 注册全部 `plan:*` IPC；
 *   2. 伴学回复拼装系统提示词时调用 `buildStudyPlanPromptBlock(dataDir, userText)`。
 */
import { BrowserWindow, dialog } from 'electron'
import { trustedIpc as ipcMain } from '../window-policy'
import { isAbsolute } from 'node:path'
import type { CharacterCard } from '../character'
import type { LlmClient } from '../llm/client'
import type { StudyTopic } from '../learn/topic'
import type { MaterialChunk, StudyPlan, StudyPlanDraftRequest } from '../../shared/study-plan'
import { parseMaterialFile } from './parser'
import {
  deletePlan,
  getActivePlan,
  listPlans,
  previewStageSources,
  savePlan,
  selectActivePlan,
  setActiveStage,
  toggleStageKeyPoint,
} from './store'
import { generateStudyPlanDraft } from './generator'
import { completeStageWithSummary } from './summary'

export { buildStudyPlanPromptBlock } from './store'
export { parseMaterialFile, retrieveMaterialChunks } from './parser'
export { generateStudyPlanDraft } from './generator'
export { completeStageWithSummary } from './summary'

export interface StudyPlanHostDeps {
  getDataDir: () => string
  getDefaultStage: () => string
  getLlmClient: () => LlmClient | null
  getActiveCard: () => CharacterCard
  getRecentMessages: (limit?: number) => Array<{ role: string; text: string }>
  writeTopic: (patch: Partial<StudyTopic>) => void
}

export function registerStudyPlanIpc(deps: StudyPlanHostDeps): void {
  const syncTopicFromPlan = (plan: StudyPlan | null): void => {
    if (!plan || !plan.stages.length) return
    const st = plan.stages[plan.activeStageIndex] ?? plan.stages[0]
    if (!st) return
    deps.writeTopic({
      stage: plan.stage || deps.getDefaultStage(),
      course: plan.course || plan.title,
      goal: `${st.title} — ${st.goal}`,
    })
  }

  ipcMain.handle('plan:pick-files', async () => {
    try {
      const owner = BrowserWindow.getAllWindows()[0]
      const picked = await dialog.showOpenDialog(owner, {
        title: '选择教材或教学资料',
        properties: ['openFile', 'multiSelections'],
        filters: [
          {
            name: '学习资料（PDF / Word / PPT / Markdown / TXT）',
            extensions: ['pdf', 'docx', 'pptx', 'md', 'markdown', 'txt'],
          },
          { name: '所有文件', extensions: ['*'] },
        ],
      })
      if (picked.canceled || !picked.filePaths.length) return { ok: false, canceled: true }
      const files = picked.filePaths.map((fp) => parseMaterialFile(fp))
      return { ok: true, files }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('plan:parse-path', (event, filePath: string) => {
    if (event.senderFrame !== event.sender.mainFrame || !BrowserWindow.fromWebContents(event.sender) ||
      typeof filePath !== 'string' || !isAbsolute(filePath)) {
      return { ok: false, error: '请选择本地学习资料。' }
    }
    try {
      const parsed = parseMaterialFile(filePath)
      return { ok: true, files: [parsed] }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('plan:generate', async (_e, req: StudyPlanDraftRequest) => {
    try {
      return await generateStudyPlanDraft(deps.getLlmClient(), {
        materials: Array.isArray(req?.materials) ? req.materials : [],
        pace: req?.pace ?? 'standard',
        stage: req?.stage || deps.getDefaultStage(),
        focusNote: req?.focusNote,
      })
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('plan:save', (_e, payload: { plan: StudyPlan; chunks?: MaterialChunk[] }) => {
    try {
      const saved = savePlan(deps.getDataDir(), payload.plan, payload.chunks, true)
      syncTopicFromPlan(saved)
      return { ok: true, plan: saved }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('plan:active', () => getActivePlan(deps.getDataDir()))

  ipcMain.handle('plan:list', () => listPlans(deps.getDataDir()))

  ipcMain.handle('plan:select', (_e, planId: string) => {
    const plan = selectActivePlan(deps.getDataDir(), String(planId ?? ''))
    if (plan) syncTopicFromPlan(plan)
    return plan
  })

  ipcMain.handle('plan:delete', (_e, planId: string) => deletePlan(deps.getDataDir(), String(planId ?? '')))

  ipcMain.handle(
    'plan:toggle-point',
    (_e, payload: { planId: string; stageId: string; pointId: string; done?: boolean }) =>
      toggleStageKeyPoint(
        deps.getDataDir(),
        String(payload?.planId ?? ''),
        String(payload?.stageId ?? ''),
        String(payload?.pointId ?? ''),
        payload?.done,
      ),
  )

  ipcMain.handle('plan:set-stage', (_e, payload: { planId: string; stageId: string }) => {
    const plan = setActiveStage(deps.getDataDir(), String(payload?.planId ?? ''), String(payload?.stageId ?? ''))
    if (plan) syncTopicFromPlan(plan)
    return plan
  })

  ipcMain.handle('plan:complete-stage', async (_e, payload: { planId: string; stageId: string }) => {
    if (payload && 'reportOnly' in payload && payload.reportOnly) return { ok: false, error: '该操作已停用' }
    try {
      const res = await completeStageWithSummary({
        dataDir: deps.getDataDir(),
        planId: String(payload?.planId ?? ''),
        stageId: String(payload?.stageId ?? ''),
        client: deps.getLlmClient(),
        card: deps.getActiveCard(),
        recentMessages: deps.getRecentMessages(16),
      })
      if (res.ok && res.plan?.id === getActivePlan(deps.getDataDir())?.id) syncTopicFromPlan(res.plan ?? null)
      return res
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('plan:source-preview', (_e, payload: { planId: string; stageId: string }) =>
    previewStageSources(deps.getDataDir(), String(payload?.planId ?? ''), String(payload?.stageId ?? '')),
  )
}
