/**
 * 学习方案持久化、实时进度监测与上下文注入（存 `<dataDir>/学习方案/`）。
 *
 * 目录布局：
 *   <dataDir>/学习方案/index.json          —— 活跃方案 ID 与所有方案索引
 *   <dataDir>/学习方案/<planId>/plan.json  —— 完整 StudyPlan（含各阶段实时进度与阶段报告）
 *   <dataDir>/学习方案/<planId>/sources.json —— 只读原文分块，供伴学检索与原文预览
 */
import fs from 'node:fs'
import path from 'node:path'
import type {
  MaterialChunk,
  StageKeyPoint,
  StudyPlan,
  StudyPlanSummaryItem,
  StudyStage,
} from '../../shared/study-plan'
import { upsertPoint } from '../learn/points'
import { appendMemory } from '../memory/store'
import { retrieveMaterialChunks } from './parser'

interface PlanIndex {
  version: 1
  activePlanId: string | null
  ids: string[]
}

export function planRootDir(dataDir: string): string {
  return path.join(dataDir, '学习方案')
}

function indexFile(dataDir: string): string {
  return path.join(planRootDir(dataDir), 'index.json')
}

function isPlanId(id: unknown): id is string {
  return typeof id === 'string' && /^plan-[a-z0-9]{1,20}-[a-z0-9]{1,12}$/.test(id)
}

function planDir(dataDir: string, planId: string): string {
  if (!isPlanId(planId)) throw new Error('学习方案编号无效')
  const dir = path.join(planRootDir(dataDir), planId)
  if (fs.lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error('学习方案目录不能是链接')
  }
  return dir
}

function readIndex(dataDir: string): PlanIndex {
  try {
    const raw = fs.readFileSync(indexFile(dataDir), 'utf8').replace(/^\uFEFF/, '')
    const parsed = JSON.parse(raw) as Partial<PlanIndex>
    return {
      version: 1,
      activePlanId: isPlanId(parsed.activePlanId) ? parsed.activePlanId : null,
      ids: Array.isArray(parsed.ids) ? parsed.ids.filter(isPlanId) : [],
    }
  } catch {
    return { version: 1, activePlanId: null, ids: [] }
  }
}

function writeIndex(dataDir: string, idx: PlanIndex): void {
  fs.mkdirSync(planRootDir(dataDir), { recursive: true })
  fs.writeFileSync(indexFile(dataDir), JSON.stringify(idx, null, 2) + '\n', 'utf8')
}

export function readPlanById(dataDir: string, planId: string): StudyPlan | null {
  try {
    const file = path.join(planDir(dataDir, planId), 'plan.json')
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    const parsed = JSON.parse(raw) as StudyPlan
    if (!parsed || !Array.isArray(parsed.stages)) return null
    const norm = normalizePlan(parsed)
    if (parsed.updatedAt) norm.updatedAt = parsed.updatedAt
    return norm
  } catch {
    return null
  }
}

export function readPlanSources(dataDir: string, planId: string): MaterialChunk[] {
  try {
    const file = path.join(planDir(dataDir, planId), 'sources.json')
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    const parsed = JSON.parse(raw) as MaterialChunk[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/**
 * 基于真实学习对话轮次 + 做题数/正确率 + 评估掌握加分计算单个知识点进度（0-100）。
 * 未学习、未做题严格返回 0%；纯概念学习未做题封顶 45%；做题正确率低于 75% 封顶 82%。
 */
export function computeKeyPointProgress(kp: {
  studyTurns?: number
  quizTotal?: number
  quizCorrect?: number
  masteryBonus?: number
}): number {
  const turns = Math.max(0, Math.round(Number(kp.studyTurns) || 0))
  const qTotal = Math.max(0, Math.round(Number(kp.quizTotal) || 0))
  const qCorrect = Math.max(0, Math.min(qTotal, Math.round(Number(kp.quizCorrect) || 0)))
  const bonus = Math.max(0, Math.min(25, Math.round(Number(kp.masteryBonus) || 0)))
  if (turns === 0 && qTotal === 0 && bonus === 0) return 0

  const studyScore = turns >= 3 ? 40 : turns === 2 ? 28 : turns === 1 ? 15 : 0
  let practiceScore = 0
  if (qTotal > 0) {
    const acc = qCorrect / qTotal
    const vol = Math.min(1, qTotal / 2)
    practiceScore = Math.round(acc * 45 * vol)
    if (qCorrect >= 3 && acc >= 0.85) practiceScore += 15
    else if (qCorrect >= 2 && acc >= 0.8) practiceScore += 10
    else if (qCorrect >= 1 && acc >= 0.6) practiceScore += 4
    practiceScore = Math.min(60, practiceScore)
  }
  const raw = studyScore + practiceScore + bonus
  if (qTotal === 0 && bonus < 20) return Math.min(45, raw)
  if (qTotal > 0 && qCorrect / qTotal < 0.75) return Math.min(82, raw)
  return Math.max(0, Math.min(100, Math.round(raw)))
}

export function calcStageProgress(stage: StudyStage | null | undefined): number {
  const kps = Array.isArray(stage?.keyPoints) ? stage.keyPoints : []
  if (!kps.length) return 0
  let sum = 0
  for (const k of kps) {
    sum += Math.max(0, Math.min(100, Math.round(Number(k.progress) || 0)))
  }
  return Math.round(sum / kps.length)
}

export function calcPlanProgress(plan: StudyPlan): {
  completedStages: number
  totalStages: number
  donePoints: number
  totalPoints: number
  progressPercent: number
} {
  const totalStages = plan.stages.length
  const completedStages = plan.stages.filter((s) => s.status === 'completed').length
  let totalPoints = 0
  let donePoints = 0
  let progressSum = 0
  for (const s of plan.stages) {
    for (const k of s.keyPoints) {
      totalPoints += 1
      const p = Math.max(0, Math.min(100, Math.round(Number(k.progress) || 0)))
      progressSum += p
      if (p >= 100) donePoints += 1
    }
  }
  const progressPercent = totalPoints > 0 ? Math.round(progressSum / totalPoints) : 0
  return { completedStages, totalStages, donePoints, totalPoints, progressPercent }
}

export function normalizePlan(plan: StudyPlan): StudyPlan {
  const stages: StudyStage[] = plan.stages.map((st, idx) => {
    const keyPoints: StageKeyPoint[] = Array.isArray(st.keyPoints)
      ? st.keyPoints.map((kp, ki) => {
          const studyTurns = Math.max(0, Math.round(Number(kp.studyTurns) || 0))
          const quizTotal = Math.max(0, Math.round(Number(kp.quizTotal) || 0))
          const quizCorrect = Math.max(0, Math.min(quizTotal, Math.round(Number(kp.quizCorrect) || 0)))
          const masteryBonus = Math.max(0, Math.min(25, Math.round(Number(kp.masteryBonus) || 0)))
          let progress = 0
          if (kp.progress !== undefined && Number.isFinite(Number(kp.progress))) {
            progress = Math.max(0, Math.min(100, Math.round(Number(kp.progress))))
          } else if (studyTurns > 0 || quizTotal > 0 || masteryBonus > 0) {
            progress = computeKeyPointProgress({ studyTurns, quizTotal, quizCorrect, masteryBonus })
          } else {
            progress = 0
          }
          return {
            id: kp.id || `kp-${idx + 1}-${ki + 1}`,
            name: String(kp.name ?? '').trim() || `知识点 ${ki + 1}`,
            progress,
            done: progress >= 100,
            mastery: Math.round(progress) / 100,
            studyTurns,
            quizTotal,
            quizCorrect,
            masteryBonus,
            lastStudiedAt: typeof kp.lastStudiedAt === 'string' ? kp.lastStudiedAt : '',
          }
        })
      : []

    const allMastered = keyPoints.length > 0 && keyPoints.every((k) => (k.progress ?? 0) >= 100)
    const nextStatus = allMastered ? 'completed' : st.status === 'active' ? 'active' : 'pending'
    return {
      ...st,
      index: idx,
      status: nextStatus,
      keyPoints,
      sourceRefs: Array.isArray(st.sourceRefs) ? st.sourceRefs : [],
      chunkIds: Array.isArray(st.chunkIds) ? st.chunkIds : [],
      estimatedMinutes: Number.isFinite(st.estimatedMinutes) && st.estimatedMinutes > 0 ? st.estimatedMinutes : 25,
    }
  })

  let activeIdx = Math.max(0, Math.min(stages.length - 1, plan.activeStageIndex ?? 0))
  if (stages.length > 0 && !stages.some((s) => s.status === 'active')) {
    const firstPending = stages.findIndex((s) => s.status !== 'completed')
    if (firstPending >= 0) {
      activeIdx = firstPending
      stages[activeIdx].status = 'active'
      stages[activeIdx].startedAt = stages[activeIdx].startedAt || new Date().toISOString()
    } else {
      activeIdx = stages.length - 1
    }
  }
  return {
    ...plan,
    activeStageIndex: activeIdx,
    updatedAt: new Date().toISOString(),
    stages,
  }
}

export function savePlan(
  dataDir: string,
  planInput: StudyPlan,
  chunks?: MaterialChunk[],
  makeActive = true,
): StudyPlan {
  const plan = normalizePlan(planInput)
  const dir = planDir(dataDir, plan.id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan, null, 2) + '\n', 'utf8')
  if (Array.isArray(chunks)) {
    fs.writeFileSync(path.join(dir, 'sources.json'), JSON.stringify(chunks, null, 2) + '\n', 'utf8')
  }
  const idx = readIndex(dataDir)
  if (!idx.ids.includes(plan.id)) idx.ids.unshift(plan.id)
  if (makeActive || !idx.activePlanId) idx.activePlanId = plan.id
  writeIndex(dataDir, idx)
  return plan
}

export function getActivePlan(dataDir: string): StudyPlan | null {
  const idx = readIndex(dataDir)
  if (!idx.activePlanId) return null
  const plan = readPlanById(dataDir, idx.activePlanId)
  if (plan) return plan
  for (const id of idx.ids) {
    const hit = readPlanById(dataDir, id)
    if (hit) {
      idx.activePlanId = id
      writeIndex(dataDir, idx)
      return hit
    }
  }
  return null
}

export function listPlans(dataDir: string): StudyPlanSummaryItem[] {
  const idx = readIndex(dataDir)
  const items: StudyPlanSummaryItem[] = []
  for (const id of idx.ids) {
    const p = readPlanById(dataDir, id)
    if (!p) continue
    const prog = calcPlanProgress(p)
    const activeStage = p.stages[p.activeStageIndex] ?? p.stages[0]
    items.push({
      id: p.id,
      title: p.title,
      course: p.course,
      sourceFileNames: p.sourceFiles.map((f) => f.fileName),
      completedStages: prog.completedStages,
      totalStages: prog.totalStages,
      progressPercent: prog.progressPercent,
      activeStageTitle: activeStage?.title ?? '',
      updatedAt: p.updatedAt,
      isActive: idx.activePlanId === p.id,
    })
  }
  return items
}

export function selectActivePlan(dataDir: string, planId: string): StudyPlan | null {
  const plan = readPlanById(dataDir, planId)
  if (!plan) return null
  const idx = readIndex(dataDir)
  if (!idx.ids.includes(planId)) idx.ids.unshift(planId)
  idx.activePlanId = planId
  writeIndex(dataDir, idx)
  return plan
}

export function deletePlan(dataDir: string, planId: string): boolean {
  const idx = readIndex(dataDir)
  if (!idx.ids.includes(planId)) return false
  try {
    fs.rmSync(planDir(dataDir, planId), { recursive: true, force: true })
    idx.ids = idx.ids.filter((id) => id !== planId)
    if (idx.activePlanId === planId) idx.activePlanId = idx.ids[0] ?? null
    writeIndex(dataDir, idx)
    return true
  } catch {
    return false
  }
}

/** 取消手动勾选知识点完成权限：进度仅由真实学习对话与做题表现实时驱动。 */
export function toggleStageKeyPoint(
  dataDir: string,
  planId: string,
  _stageId?: string,
  _pointId?: string,
  _done?: boolean,
): StudyPlan | null {
  return readPlanById(dataDir, planId)
}

function extractKeyTerms(text: string): string[] {
  const s = String(text ?? '').toLowerCase()
  const terms = new Set<string>()
  const words = s.match(/[a-z0-9_]+|[\u4e00-\u9fff]{2,}/g) ?? []
  const stop = new Set([
    '这个', '那个', '什么', '怎么', '如何', '一下', '我们', '可以', '需要',
    '知识点', '问题', '题目', '学习', '提升', '理解', '掌握', '方法', '公式',
  ])
  for (const w of words) {
    if (stop.has(w)) continue
    if (/^[\u4e00-\u9fff]+$/.test(w)) {
      if (w.length <= 4) terms.add(w)
      for (let i = 0; i <= w.length - 2; i += 1) {
        const bi = w.slice(i, i + 2)
        if (!stop.has(bi)) terms.add(bi)
      }
    } else if (w.length >= 2) {
      terms.add(w)
    }
  }
  return [...terms]
}

function scoreKeyPointMatch(kpName: string, text: string): number {
  const haystack = String(text ?? '').toLowerCase()
  const needle = String(kpName ?? '').toLowerCase().trim()
  if (!haystack || !needle) return 0
  if (haystack.includes(needle)) return 10
  const terms = extractKeyTerms(needle)
  if (!terms.length) return 0
  let hits = 0
  for (const t of terms) {
    if (haystack.includes(t)) hits += 1
  }
  const ratio = hits / terms.length
  return hits >= 2 || ratio >= 0.35 ? hits + ratio * 3 : 0
}

export interface StudyPlanProgressEvent {
  kind: 'chat' | 'quiz'
  userText?: string
  assistantText?: string
  question?: string
  point?: string
  explicitPointId?: string
  correct?: boolean
  verdict?: string | null
}

/** 实时监测学习对话与做题提交，按命中知识点真实计入学习进度。 */
export function trackStudyPlanProgress(dataDir: string, event: StudyPlanProgressEvent): StudyPlan | null {
  const plan = getActivePlan(dataDir)
  if (!plan || !plan.stages.length) return null
  const activeStage = plan.stages[plan.activeStageIndex] ?? plan.stages[0]
  if (!activeStage || !activeStage.keyPoints.length) return null

  const combinedText = [event?.userText, event?.assistantText, event?.question, event?.point]
    .filter(Boolean)
    .join('\n')
  const now = new Date().toISOString()

  let targets: StageKeyPoint[] = []
  if (event?.explicitPointId) {
    const hit = activeStage.keyPoints.find((k) => k.id === event.explicitPointId)
    if (hit) targets = [hit]
  }
  if (!targets.length) {
    const scored = activeStage.keyPoints
      .map((kp) => ({ kp, score: scoreKeyPointMatch(kp.name, combinedText) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
    if (scored.length) {
      const topScore = scored[0].score
      targets = scored
        .filter((x) => x.score >= Math.max(1.2, topScore * 0.65))
        .slice(0, 2)
        .map((x) => x.kp)
    } else if (event?.kind === 'quiz') {
      const stageScore = scoreKeyPointMatch(activeStage.title + ' ' + activeStage.goal, combinedText)
      if (stageScore > 0) {
        const candidate =
          activeStage.keyPoints
            .filter((k) => (k.progress ?? 0) < 100)
            .sort((a, b) => (b.lastStudiedAt || '').localeCompare(a.lastStudiedAt || ''))[0] ??
          activeStage.keyPoints[0]
        if (candidate) targets = [candidate]
      }
    }
  }
  if (!targets.length) return null

  let changed = false
  for (const kp of targets) {
    if (event?.kind === 'quiz') {
      kp.quizTotal = (kp.quizTotal || 0) + 1
      if (event.correct) {
        kp.quizCorrect = (kp.quizCorrect || 0) + 1
        kp.masteryBonus = Math.min(25, (kp.masteryBonus || 0) + 6)
      }
      if ((kp.studyTurns || 0) === 0) kp.studyTurns = 1
      kp.lastStudiedAt = now
      changed = true
    } else {
      const trimmedUser = String(event?.userText ?? '').trim()
      const isSubstantive =
        trimmedUser.length >= 4 && !/^(你好|嗨|hi|hello|在吗|谢谢|好的|ok|嗯)$/i.test(trimmedUser)
      if (isSubstantive) {
        kp.studyTurns = (kp.studyTurns || 0) + 1
        kp.lastStudiedAt = now
        changed = true
      }
      if (event?.verdict === 'correct') {
        kp.quizTotal = (kp.quizTotal || 0) + 1
        kp.quizCorrect = (kp.quizCorrect || 0) + 1
        kp.masteryBonus = Math.min(25, (kp.masteryBonus || 0) + 10)
        changed = true
      } else if (event?.verdict === 'partial') {
        kp.quizTotal = (kp.quizTotal || 0) + 1
        kp.masteryBonus = Math.min(25, (kp.masteryBonus || 0) + 4)
        changed = true
      } else if (event?.verdict === 'wrong') {
        kp.quizTotal = (kp.quizTotal || 0) + 1
        changed = true
      }
    }
    if (changed) {
      kp.progress = computeKeyPointProgress(kp)
      kp.done = kp.progress >= 100
      kp.mastery = Math.round(kp.progress) / 100
      try {
        upsertPoint(dataDir, {
          name: kp.name,
          subject: plan.course,
          stage: plan.stage,
          mastery: kp.mastery,
          source: plan.id,
        })
      } catch {
        /* 单点同步失败不阻断进度更新 */
      }
    }
  }
  if (!changed) return null

  const allDone = activeStage.keyPoints.every((k) => (k.progress ?? 0) >= 100)
  if (allDone && activeStage.status !== 'completed') {
    activeStage.status = 'completed'
    activeStage.completedAt = now
    try {
      appendMemory(
        dataDir,
        'experiences',
        `全部掌握了《${plan.title}》的「${activeStage.title}」（${activeStage.keyPoints.length} 个知识点均达 100%）`,
        plan.id,
      )
    } catch {
      /* ignore */
    }
  }
  return savePlan(dataDir, plan, undefined, false)
}

export function setActiveStage(dataDir: string, planId: string, stageId: string): StudyPlan | null {
  const plan = readPlanById(dataDir, planId)
  if (!plan) return null
  const targetIdx = plan.stages.findIndex((s) => s.id === stageId)
  if (targetIdx < 0) return null
  const now = new Date().toISOString()
  plan.stages.forEach((s, idx) => {
    if (idx === targetIdx) {
      if (s.status !== 'completed') s.status = 'active'
      s.startedAt = s.startedAt || now
    } else if (s.status === 'active') {
      s.status = 'pending'
    }
  })
  plan.activeStageIndex = targetIdx
  return savePlan(dataDir, plan, undefined, true)
}

export function previewStageSources(
  dataDir: string,
  planId: string,
  stageId: string,
): { title: string; refs: string[]; chunks: MaterialChunk[] } | null {
  const plan = readPlanById(dataDir, planId)
  if (!plan) return null
  const stage = plan.stages.find((s) => s.id === stageId)
  if (!stage) return null
  const all = readPlanSources(dataDir, planId)
  const idSet = new Set(stage.chunkIds)
  const matched = idSet.size ? all.filter((c) => idSet.has(c.id)) : all.slice(0, 4)
  return {
    title: stage.title,
    refs: stage.sourceRefs,
    chunks: matched.slice(0, 8),
  }
}

/**
 * 拼装伴学系统提示词中的「教材学习方案与当前阶段原文」块。
 * 放在记忆层之后、安全准则之前，不破坏角色卡前缀缓存。
 */
export function buildStudyPlanPromptBlock(dataDir: string, userMessage: string): string {
  const plan = getActivePlan(dataDir)
  if (!plan || !plan.stages.length) return ''
  const stage = plan.stages[plan.activeStageIndex] ?? plan.stages[0]
  if (!stage) return ''

  const prog = calcPlanProgress(plan)
  const pendingPoints = stage.keyPoints
    .filter((k) => (k.progress ?? 0) < 100)
    .map((k) => `${k.name}（${k.progress ?? 0}%）`)
  const donePoints = stage.keyPoints.filter((k) => (k.progress ?? 0) >= 100).map((k) => k.name)
  const nextStage = plan.stages[plan.activeStageIndex + 1]

  const allChunks = readPlanSources(dataDir, plan.id)
  const query = [
    userMessage,
    stage.title,
    stage.goal,
    ...stage.keyPoints
      .filter((k) => (k.progress ?? 0) < 100)
      .map((k) => k.name)
      .slice(0, 2),
  ].join(' ')
  const hits = retrieveMaterialChunks(allChunks, query, stage.chunkIds, 3)

  const lines: string[] = [
    '===== 当前教材学习方案（必须紧扣当前阶段推进） =====',
    `教材方案：《${plan.title}》（${plan.course || '综合学科'} · 总体掌握进度 ${prog.progressPercent}%，已完成 ${prog.completedStages}/${prog.totalStages} 阶段）`,
    `当前阶段：第 ${stage.index + 1}/${plan.stages.length} 阶段 · ${stage.title}`,
    `阶段目标：${stage.goal}`,
    stage.sourceRefs.length ? `对应教材出处：${stage.sourceRefs.join(' / ')}` : '',
    donePoints.length ? `本阶段已完全掌握（100%）：${donePoints.join('、')}` : '',
    pendingPoints.length
      ? `本阶段待提升知识点：${pendingPoints.join('、')}`
      : '本阶段所有知识点均已达到 100% 掌握，可引导进入下一阶段！',
    nextStage ? `下一阶段预告：第 ${nextStage.index + 1} 阶段 · ${nextStage.title}` : '当前已是最后一个学习阶段。',
    '教学要求：优先基于下面提供的教材原文片段讲解、举例和出题；讲完关键概念后主动用 costudy-quiz 出针对性练习题检验掌握度，帮助学习者把未达 100% 的知识点稳步练到 100%；保持你的角色性格与口吻。',
  ]

  if (hits.length) {
    lines.push('', '【本阶段相关教材原文片段（只作教学依据，勿原样照搬大段粘贴）】')
    for (const c of hits) {
      const loc = c.page ? `${c.fileName} p.${c.page} · ${c.sectionTitle}` : `${c.fileName} · ${c.sectionTitle}`
      lines.push(`--- [${loc}] ---`, c.text.slice(0, 750))
    }
  }

  return lines.filter(Boolean).join('\n')
}
