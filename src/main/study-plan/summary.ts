/**
 * 阶段实时学习报告（严格基于系统监测到的真实学习进度与做题数据生成）。
 *
 * 规则：
 *   - 绝不强制将未掌握阶段标为 completed；
 *   - 从未学习的知识点严格显示 0%；
 *   - 进度 < 100% 的知识点生成具体 improvementPlan 与 boostAction（支持一键「开始提升」）；
 *   - 进度 = 100% 的知识点不生成提升方案，只给鼓励语。
 */
import type { LlmClient } from '../llm/client'
import type { CharacterCard } from '../character'
import type {
  PointBoostAction,
  StageKeyPoint,
  StagePointEvaluation,
  StageSummary,
  StudyPlan,
  StudyPlanCompleteResult,
  StudyStage,
} from '../../shared/study-plan'
import { lessonEvidence } from '../learn/evidence'
import { appendMemory } from '../memory/store'
import { upsertPoint } from '../learn/points'
import { calcStageProgress, getActivePlan, readPlanById, savePlan } from './store'

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fence ? fence[1] : cleaned).trim()
  const first = candidate.indexOf('{')
  const last = candidate.lastIndexOf('}')
  if (first < 0 || last <= first) return null
  try {
    const parsed = JSON.parse(candidate.slice(first, last + 1)) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function defaultImprovementForKp(kp: StageKeyPoint): {
  status: 'unstudied' | 'in_progress' | 'mastered'
  comment: string
  improvementPlan: string
  encouragement: string
  boostAction: PointBoostAction
} {
  const p = Math.max(0, Math.min(100, Math.round(Number(kp.progress) || 0)))
  if (p >= 100) {
    return {
      status: 'mastered',
      comment: `已完成系统学习与练习校验（对话 ${kp.studyTurns || 0} 轮，做题 ${kp.quizCorrect || 0}/${kp.quizTotal || 0}）。建议隔天再独立复测。`,
      improvementPlan: '',
      encouragement: `太棒了！「${kp.name}」的练习进度已满，建议用一道新题检验能否独立完成。`,
      boostAction: 'none',
    }
  }
  if (p === 0 && !kp.studyTurns) {
    return {
      status: 'unstudied',
      comment: kp.done ? '已在方案中勾选，暂无新的练习记录。' : '暂无可计入的练习记录。',
      improvementPlan: `先系统讲解「${kp.name}」的核心概念、适用条件与标准步骤，再通过 2 道基础例题带你上手。`,
      encouragement: '',
      boostAction: 'teach',
    }
  }
  const qTotal = kp.quizTotal || 0
  const qCorrect = kp.quizCorrect || 0
  const acc = qTotal > 0 ? Math.round((qCorrect / qTotal) * 100) : 0
  if (qTotal === 0) {
    return {
      status: 'in_progress',
      comment: `已进行 ${kp.studyTurns || 0} 轮概念学习，但尚未通过做题验证掌握度。`,
      improvementPlan: `概念已初步接触，接下来通过 2~3 道由浅入深的针对性练习题检验「${kp.name}」，把理解转化为稳定得分能力。`,
      encouragement: '',
      boostAction: 'quiz',
    }
  }
  if (acc < 80) {
    return {
      status: 'in_progress',
      comment: `已学习 ${kp.studyTurns || 0} 轮，做题 ${qTotal} 题、正确 ${qCorrect} 题（正确率 ${acc}%），关键步骤仍需巩固。`,
      improvementPlan: `先拆解「${kp.name}」的易错环节与关键公式变形，再加练 2~3 道同类变式题把正确率提升到 85% 以上。`,
      encouragement: '',
      boostAction: 'both',
    }
  }
  return {
    status: 'in_progress',
    comment: `已学习 ${kp.studyTurns || 0} 轮，做题正确率 ${acc}%（${qCorrect}/${qTotal}），还需独立完成新题来验证掌握情况。`,
    improvementPlan: `补充「${kp.name}」的高阶公式/综合变式思路，再挑战 1~2 道进阶题检验能否独立完成。`,
    encouragement: '',
    boostAction: 'quiz',
  }
}

function buildSummaryMarkdown(
  plan: StudyPlan,
  stage: StudyStage,
  summary: Omit<StageSummary, 'markdown'>,
): string {
  const stagePct = summary.stageProgressPercent ?? calcStageProgress(stage)
  const lines: string[] = [
    `# ${summary.stageCompleted ? '阶段通关学习报告' : '阶段实时学习报告'} · ${stage.title}`,
    `> 所属方案：《${plan.title}》 · 生成时间：${summary.generatedAt.slice(0, 16).replace('T', ' ')} · 本阶段核验练习进度：${stagePct}%`,
    '',
    '## 一、当前阶段进展',
    ...summary.takeaways.map((t) => `- ${t}`),
    '',
    '## 二、各知识点练习情况与提升建议',
    ...summary.pointEvaluations.map((p) => {
      const pct =
        p.progress !== undefined && Number.isFinite(Number(p.progress))
          ? Math.round(Number(p.progress))
          : Math.round((p.mastery || 0) * 100)
      const extra =
        pct >= 100
          ? `鼓励：${p.encouragement || '已完全掌握！'}`
          : `提升方案：${p.improvementPlan || '继续针对性学习与练习。'}`
      return `- **${p.name}**（核验练习进度 ${pct}%）：${p.comment} | ${extra}`
    }),
    '',
    '## 三、薄弱点与避坑提醒',
    ...(summary.weaknesses.length
      ? summary.weaknesses.map((w) => `- ${w}`)
      : ['- 暂无已记录错题，先针对未满 100% 的知识点展开学习与刷题即可。']),
    '',
    '## 四、后续学习建议',
    summary.reviewAdvice,
    '',
    '## 五、伴学寄语',
    summary.companionNote,
  ]
  return lines.filter((l) => l !== undefined).join('\n').trim()
}

function buildFallbackSummary(
  plan: StudyPlan,
  stage: StudyStage,
  nextStage: StudyStage | null,
  card: CharacterCard,
  recentMistakes: string[],
): StageSummary {
  const now = new Date().toISOString()
  const stagePct = calcStageProgress(stage)
  const stageCompleted = stage.keyPoints.length > 0 && stage.keyPoints.every((k) => (k.progress || 0) >= 100)
  const isGraduation = stageCompleted && !nextStage
  const studiedCount = stage.keyPoints.filter((k) => (k.progress || 0) > 0).length
  const masteredCount = stage.keyPoints.filter((k) => (k.progress || 0) >= 100).length

  const takeaways =
    studiedCount === 0
      ? [
          `「${stage.title}」暂无可核验的作答。对话和任务勾选单独记录。`,
          `本阶段共包含 ${stage.keyPoints.length} 个核心知识点，建议点击下方任意知识点的「开始提升」从零起步。`,
        ]
      : [
          `「${stage.title}」当前核验练习进度为 ${stagePct}%（已开始 ${studiedCount}/${stage.keyPoints.length} 个知识点，练习进度满分 ${masteredCount} 个）。`,
          ...stage.keyPoints
            .filter((k) => (k.progress || 0) > 0)
            .slice(0, 3)
            .map(
              (k) =>
                `「${k.name}」当前练习进度 ${k.progress ?? 0}%（对话 ${k.studyTurns || 0} 轮，做题 ${k.quizCorrect || 0}/${k.quizTotal || 0}）`,
            ),
        ]

  const pointEvaluations: StagePointEvaluation[] = stage.keyPoints.map((k) => {
    const def = defaultImprovementForKp(k)
    const pct = Math.max(0, Math.min(100, Math.round(Number(k.progress) || 0)))
    return {
      pointId: k.id,
      name: k.name,
      progress: pct,
      mastery: k.quizTotal ? k.mastery : 0,
      status: def.status,
      studyTurns: k.studyTurns || 0,
      quizTotal: k.quizTotal || 0,
      quizCorrect: k.quizCorrect || 0,
      comment: def.comment,
      improvementPlan: def.improvementPlan,
      encouragement: def.encouragement,
      boostAction: def.boostAction,
    }
  })

  const weaknesses = recentMistakes.slice(0, 3)
  const address = card.cosplay.address || '同学'
  const reviewAdvice = stageCompleted
    ? '本阶段练习进度已满，建议间隔一天后独立复测。'
    : studiedCount === 0
      ? '本阶段还没有核验作答。可以选择一个知识点，点击「开始提升」练习。'
      : '优先攻克进度较低的知识点，点击对应卡片上的「开始提升」，系统会直接带你补讲核心思路或出题刷准确率。'

  const base: Omit<StageSummary, 'markdown'> = {
    generatedAt: now,
    usedModel: false,
    stageCompleted,
    stageProgressPercent: stagePct,
    takeaways,
    pointEvaluations,
    weaknesses,
    reviewAdvice,
    companionNote: stageCompleted
      ? `${address}，这一阶段的每个知识点都实打实练到了 100%，太稳了！`
      : studiedCount === 0
        ? `${address}，我们还没正式开启「${stage.title}」的实战呢，选下面第一个知识点点「开始提升」，现在就带你拆开讲！`
        : `${address}，当前本阶段进度已经走到 ${stagePct}% 了，照着下面每个未满 100% 知识点的提升方案逐个击破，很快就能全部拉满！`,
    nextPreview:
      stageCompleted && nextStage
        ? `${nextStage.title} —— ${nextStage.goal}`
        : stageCompleted
          ? '本阶段练习已完成，建议隔天再次独立作答。'
          : '在学习方案中结束本阶段后进入下一阶段。',
    isGraduation,
  }
  return { ...base, markdown: buildSummaryMarkdown(plan, stage, base) }
}

export async function completeStageWithSummary(options: {
  dataDir: string
  planId: string
  stageId: string
  reportOnly?: boolean
  client: LlmClient | null
  card: CharacterCard
  recentMessages: Array<{ role: string; text: string }>
}): Promise<StudyPlanCompleteResult> {
  const { dataDir, planId, stageId, client, card, recentMessages } = options
  const plan = readPlanById(dataDir, planId)
  if (!plan) return { ok: false, error: '找不到指定的学习方案。' }
  const idx = plan.stages.findIndex((s) => s.id === stageId)
  if (idx < 0) return { ok: false, error: '找不到指定的学习阶段。' }

  const stage = plan.stages[idx]
  const reportOnly = options.reportOnly === true
  const nextStage = plan.stages[idx + 1] ?? null
  const stagePct = calcStageProgress(stage)
  const stageCompleted = stage.keyPoints.length > 0 && stage.keyPoints.every((k) => (k.progress || 0) >= 100)
  const isGraduation = stageCompleted && !nextStage
  const mistakes = lessonEvidence(dataDir, undefined, { planId, stageId }).evidence.filter(p => p.pending).slice(0, 6).map(p => p.name + "（待订正 " + p.pending + " 题）")

  let summary: StageSummary | null = null
  if (client) {
    const dialogDigest = recentMessages
      .slice(-14)
      .map((m) => `${m.role === 'user' ? '学习者' : card.name}：${m.text.replace(/\s+/g, ' ').slice(0, 220)}`)
      .join('\n')

    const kpFacts = stage.keyPoints
      .map((k) => {
        const p = Math.max(0, Math.min(100, Math.round(Number(k.progress) || 0)))
        return `- [id=${k.id}] ${k.name} | 系统监测核验练习进度=${p}% | 对话轮次=${k.studyTurns || 0} | 做题=${k.quizCorrect || 0}/${k.quizTotal || 0}`
      })
      .join('\n')

    const sys = [
      `你是伴学角色「${card.name}」（称呼对方「${card.cosplay.address || '同学'}」）。`,
      '请严格基于系统监测到的【真实学习进度与做题数据】生成一份「阶段实时学习报告」。',
      '练习进度与独立掌握程度不同，不要把手动完成或对话次数当作掌握证据。',
      '1. 严禁虚构学习进度！每个知识点的 progress 必须严格等于系统给出的核验练习进度，从未学习过的知识点进度就是 0%，评语必须如实说明尚未学习。',
      '2. 对于核验练习进度 < 100% 的知识点：必须给出具体、可执行的 improvementPlan（说明要提升到 100% 还需要掌握哪些更高级的公式/思路、多做哪类题、如何提高准确率），并指定 boostAction（"teach"=先讲思路与公式，"quiz"=直接出题练习提准确率，"both"=先补讲再出题），encouragement 留空串。',
      '3. 对于核验练习进度 = 100% 的知识点：不再生成提升方案（improvementPlan 必须为空串，boostAction 为 "none"），只需在 encouragement 里给出真诚的鼓励语。',
      '必须严格输出合法 JSON 对象，不要有任何额外说明：',
      '{',
      '  "takeaways": ["基于核验练习进度的客观小结1", "小结2"],',
      '  "pointEvaluations": [{"pointId": "kp-1-1", "name": "知识点名", "comment": "基于真实数据的简短评语", "improvementPlan": "未满100%时的具体提升方案（100%留空）", "encouragement": "满100%时的鼓励语（未满留空）", "boostAction": "teach|quiz|both|none"}],',
      '  "weaknesses": ["真实暴露的薄弱点（若无学习记录则写明尚未开始练习）"],',
      '  "reviewAdvice": "结合核验练习进度的下一步行动建议（1-2句）",',
      '  "companionNote": "用你的角色口吻写一段真诚简短的寄语（2句）"',
      '}',
    ].join('\n')

    const userPrompt = [
      `学习方案：《${plan.title}》（${plan.course} · ${plan.stage}）`,
      `当前阶段：${stage.title}（核验练习进度：${stagePct}%）`,
      `阶段目标：${stage.goal}`,
      `【系统监测到的各知识点真实数据】\n${kpFacts}`,
      mistakes.length ? `近期错题记录：\n${mistakes.join('\n')}` : '近期错题记录：暂无',
      dialogDigest ? `\n【最近伴学对话摘录】\n${dialogDigest}` : '\n【最近伴学对话摘录】无',
    ]
      .filter(Boolean)
      .join('\n')

    try {
      const raw = await client.complete(
        [
          { role: 'system', content: sys },
          { role: 'user', content: userPrompt },
        ],
        { maxTokens: 1600, temperature: 0.35 },
      )
      const obj = extractJsonObject(raw)
      if (obj) {
        const rawEvals = Array.isArray(obj.pointEvaluations)
          ? (obj.pointEvaluations as Array<Record<string, unknown>>)
          : []
        const pointEvaluations: StagePointEvaluation[] = stage.keyPoints.map((kp) => {
          const pct = Math.max(0, Math.min(100, Math.round(Number(kp.progress) || 0)))
          const def = defaultImprovementForKp(kp)
          const matched = rawEvals.find(
            (e) => String(e?.pointId ?? '') === kp.id || String(e?.name ?? '').trim() === kp.name,
          )
          if (pct >= 100) {
            return {
              pointId: kp.id,
              name: kp.name,
              progress: 100,
              mastery: kp.quizTotal ? kp.mastery : 0,
              status: 'mastered',
              studyTurns: kp.studyTurns || 0,
              quizTotal: kp.quizTotal || 0,
              quizCorrect: kp.quizCorrect || 0,
              comment: String(matched?.comment ?? '').trim() || def.comment,
              improvementPlan: '',
              encouragement: String(matched?.encouragement ?? '').trim() || def.encouragement,
              boostAction: 'none',
            }
          }
          const actRaw = String(matched?.boostAction ?? '').trim()
          const boostAction: PointBoostAction =
            actRaw === 'teach' || actRaw === 'quiz' || actRaw === 'both' ? actRaw : def.boostAction
          return {
            pointId: kp.id,
            name: kp.name,
            progress: pct,
            mastery: kp.quizTotal ? kp.mastery : 0,
            status: pct === 0 ? 'unstudied' : 'in_progress',
            studyTurns: kp.studyTurns || 0,
            quizTotal: kp.quizTotal || 0,
            quizCorrect: kp.quizCorrect || 0,
            comment:
              pct === 0
                ? def.comment
                : String(matched?.comment ?? '').trim() || def.comment,
            improvementPlan: String(matched?.improvementPlan ?? '').trim() || def.improvementPlan,
            encouragement: '',
            boostAction,
          }
        })

        const takeaways = Array.isArray(obj.takeaways)
          ? obj.takeaways.map((t) => String(t ?? '').trim()).filter(Boolean).slice(0, 5)
          : []
        const weaknesses = Array.isArray(obj.weaknesses)
          ? obj.weaknesses.map((w) => String(w ?? '').trim()).filter(Boolean).slice(0, 5)
          : []
        const reviewAdvice =
          String(obj.reviewAdvice ?? '').trim() ||
          (stageCompleted
            ? '本阶段已全部掌握，可以进入下一阶段！'
            : '点击下方未满 100% 知识点的「开始提升」，按方案定向补讲与练习。')
        const companionNote =
          String(obj.companionNote ?? '').trim() ||
          `${card.cosplay.address || '同学'}，一步一个脚印把进度扎扎实实练上去！`

        const base: Omit<StageSummary, 'markdown'> = {
          generatedAt: new Date().toISOString(),
          usedModel: true,
          stageCompleted,
          stageProgressPercent: stagePct,
          takeaways: takeaways.length ? takeaways : [`「${stage.title}」当前核验练习进度为 ${stagePct}%。`],
          pointEvaluations,
          weaknesses,
          reviewAdvice,
          companionNote,
          nextPreview:
            stageCompleted && nextStage
              ? `${nextStage.title} —— ${nextStage.goal}`
              : stageCompleted
                ? '本阶段知识点已全部达 100%！'
                : '完成练习后，可在学习方案中结束本阶段。',
          isGraduation,
        }
        summary = { ...base, markdown: buildSummaryMarkdown(plan, stage, base) }
      }
    } catch {
      /* 失败时走本地诚实兜底 */
    }
  }

  if (!summary) {
    summary = buildFallbackSummary(plan, stage, nextStage, card, mistakes)
  }

  // Read again after awaiting the model. Only patch this stage on the current on-disk plan.
  const current = readPlanById(dataDir, planId)
  const currentStage = current?.stages.find((item) => item.id === stageId)
  if (!current || !currentStage) return { ok: false, error: '学习方案或阶段已删除。' }
  const activePlan = getActivePlan(dataDir)
  const next = current.stages[currentStage.index + 1] ?? null
  if (JSON.stringify(stage.keyPoints) !== JSON.stringify(currentStage.keyPoints)) {
    summary = buildFallbackSummary(current, currentStage, next, card, mistakes)
  }

  // Snapshot evidence at report time. Later answers must not alter older reports.
  const updatedReport = {
    ...summary,
    pointEvaluations: summary.pointEvaluations.map(ev => ({
      ...ev, delayedCheck: currentStage.keyPoints.find(k => k.id === ev.pointId)?.delayedCheck,
    })),
  }
  if (reportOnly) currentStage.progressReport = updatedReport
  else currentStage.summary = updatedReport
  const now = new Date().toISOString()
  if (!reportOnly && currentStage.status !== 'completed') {
    currentStage.status = 'completed'
    currentStage.completedAt = currentStage.completedAt ?? now
    for (const kp of currentStage.keyPoints) {
      kp.done = true
      if (!kp.quizTotal) continue
      try {
        upsertPoint(dataDir, { name: kp.name, subject: current.course, stage: current.stage, mastery: kp.mastery, source: current.id })
      } catch {
        // The plan is still saved if the review queue is unavailable.
      }
    }
    try {
      appendMemory(dataDir, 'experiences', '完成了《' + current.title + '》的「' + currentStage.title + '」', current.id)
    } catch {
      // A memory write must not prevent saving the plan.
    }
    if (activePlan?.id === current.id && current.activeStageIndex === currentStage.index) {
      const nextPending = current.stages.find((item) => item.index > currentStage.index && item.status !== 'completed')
      if (nextPending) {
        current.stages.forEach((item) => { if (item.status === 'active') item.status = 'pending' })
        nextPending.status = 'active'
        nextPending.startedAt = nextPending.startedAt ?? now
        current.activeStageIndex = nextPending.index
      }
    }
  }
  const saved = savePlan(dataDir, current, undefined, false)
  return {
    ok: true,
    plan: saved,
    completedStage: saved.stages[currentStage.index],
    summary: updatedReport,
    stageCompleted: currentStage.status === 'completed',
    nextStage: !reportOnly && saved.activeStageIndex !== currentStage.index && activePlan?.id === current.id
      ? saved.stages[saved.activeStageIndex] ?? null : null,
  }
}
