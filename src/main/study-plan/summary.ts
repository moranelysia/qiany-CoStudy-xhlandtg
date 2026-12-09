/**
 * 阶段完成 → 自动生成结构化学习总结（StageSummary）并联动间隔复习 & 长期记忆。
 */
import type { LlmClient } from '../llm/client'
import type { CharacterCard } from '../character'
import type { StageSummary, StudyPlan, StudyPlanCompleteResult, StudyStage } from '../../shared/study-plan'
import { openMistakes } from '../learn/mistakes'
import { upsertPoint } from '../learn/points'
import { appendMemory } from '../memory/store'
import { readPlanById, savePlan } from './store'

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

function buildSummaryMarkdown(plan: StudyPlan, stage: StudyStage, summary: Omit<StageSummary, 'markdown'>): string {
  const lines: string[] = [
    `# ${summary.isGraduation ? '结业学习总结' : '阶段学习总结'} · ${stage.title}`,
    `> 所属方案：《${plan.title}》 · 完成时间：${summary.generatedAt.slice(0, 16).replace('T', ' ')}`,
    '',
    '## 一、本阶段核心收获',
    ...summary.takeaways.map((t) => `- ${t}`),
    '',
    '## 二、知识点掌握情况',
    ...summary.pointEvaluations.map(
      (p) => `- **${p.name}**（掌握度 ${Math.round(p.mastery * 100)}%）：${p.comment}`,
    ),
    '',
    '## 三、薄弱点与避坑提醒',
    ...(summary.weaknesses.length
      ? summary.weaknesses.map((w) => `- ${w}`)
      : ['- 本阶段未记录明显错题，保持节奏继续巩固即可。']),
    '',
    '## 四、复习建议',
    summary.reviewAdvice,
    '',
    '## 五、伴学寄语与下阶段预告',
    summary.companionNote,
    summary.nextPreview ? `\n**下一阶段**：${summary.nextPreview}` : '',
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
  const isGraduation = !nextStage
  const takeaways = [
    `完成了「${stage.title}」的核心学习目标：${stage.goal}`,
    ...stage.keyPoints.slice(0, 3).map((k) => `系统梳理了「${k.name}」的要点与常见考法`),
  ]
  const pointEvaluations = stage.keyPoints.map((k) => ({
    name: k.name,
    mastery: Math.max(k.mastery, k.done ? 0.8 : 0.65),
    comment: k.done ? '已完成本阶段学习，建议按复习提醒定期回顾。' : '已纳入本阶段总结，后续复习时可重点再练一题。',
  }))
  const weaknesses = recentMistakes.slice(0, 3)
  const reviewAdvice =
    '本阶段全部知识点已自动加入「接下来要复习」间隔复习队列（1→3→7→15→30天），明天花 5 分钟快速复盘即可大幅降低遗忘率。'
  const address = card.cosplay.address || '同学'
  const companionNote = isGraduation
    ? `${address}，恭喜你把《${plan.title}》的最后一个阶段也稳稳拿下了！一路坚持下来真的很不容易，记得跟着复习计划偶尔回头看看。`
    : `${address}，这一阶段收尾得很扎实！休息一下喝口水，我们随时准备一起攻克下一阶段。`
  const nextPreview = nextStage
    ? `${nextStage.title} —— ${nextStage.goal}`
    : '整份资料的全部阶段均已完成，可以去首页查看复习安排或导入下一份学习资料！'

  const base = {
    generatedAt: now,
    usedModel: false,
    takeaways,
    pointEvaluations,
    weaknesses,
    reviewAdvice,
    companionNote,
    nextPreview,
    isGraduation,
  }
  return { ...base, markdown: buildSummaryMarkdown(plan, stage, base) }
}

export async function completeStageWithSummary(options: {
  dataDir: string
  planId: string
  stageId: string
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
  const nextStage = plan.stages[idx + 1] ?? null
  const isGraduation = !nextStage
  const mistakes = openMistakes(dataDir, 6).map((m) => `${m.point}（${m.errorType}：${m.wrongStep}）`)

  let summary: StageSummary | null = null
  if (client) {
    const dialogDigest = recentMessages
      .slice(-14)
      .map((m) => `${m.role === 'user' ? '学习者' : card.name}：${m.text.replace(/\s+/g, ' ').slice(0, 220)}`)
      .join('\n')

    const sys = [
      `你是伴学角色「${card.name}」（称呼对方「${card.cosplay.address || '同学'}」）。`,
      '学习者刚刚完成了一个阶段的学习计划，请基于真实学习证据生成一份清晰、真诚、有干货的「阶段学习总结」。',
      '必须严格输出一个合法 JSON 对象，不要有任何额外说明：',
      '{',
      '  "takeaways": ["核心收获1（精炼具体）", "核心收获2", "核心收获3"],',
      '  "pointEvaluations": [{"name": "知识点名", "mastery": 0.85, "comment": "简短评语"}],',
      '  "weaknesses": ["需要注意的易错点或薄弱处（没有则空数组）"],',
      '  "reviewAdvice": "针对本阶段的具体复习建议（1-2句）",',
      '  "companionNote": "用你的角色口吻写一段温暖简短的阶段寄语（2-3句）",',
      '  "nextPreview": "下一阶段内容预告（若是最后阶段则写结业寄语与后续方向）"',
      '}',
    ].join('\n')

    const userPrompt = [
      `学习方案：《${plan.title}》（${plan.course} · ${plan.stage}）`,
      `刚完成的阶段：${stage.title}`,
      `阶段目标：${stage.goal}`,
      `本阶段知识点：${stage.keyPoints.map((k) => `${k.name}(${k.done ? '已勾选' : '待巩固'})`).join('、')}`,
      mistakes.length ? `近期错题记录：\n${mistakes.join('\n')}` : '近期错题记录：暂无',
      nextStage ? `下一阶段：${nextStage.title}（目标：${nextStage.goal}）` : '这是整份资料的最后一个阶段（结业总结）。',
      dialogDigest ? `\n【本阶段最近伴学对话摘录】\n${dialogDigest}` : '',
    ]
      .filter(Boolean)
      .join('\n')

    try {
      const raw = await client.complete(
        [
          { role: 'system', content: sys },
          { role: 'user', content: userPrompt },
        ],
        { maxTokens: 1600, temperature: 0.45 },
      )
      const obj = extractJsonObject(raw)
      if (obj) {
        const takeaways = Array.isArray(obj.takeaways)
          ? obj.takeaways.map((t) => String(t ?? '').trim()).filter(Boolean).slice(0, 6)
          : []
        const rawEvals = Array.isArray(obj.pointEvaluations)
          ? (obj.pointEvaluations as Array<Record<string, unknown>>)
          : []
        const pointEvaluations = rawEvals.length
          ? rawEvals.map((e) => ({
              name: String(e.name ?? '').trim() || '核心知识点',
              mastery: Number.isFinite(Number(e.mastery)) ? Math.max(0.2, Math.min(1, Number(e.mastery))) : 0.8,
              comment: String(e.comment ?? '').trim() || '已完成本阶段学习。',
            }))
          : stage.keyPoints.map((k) => ({
              name: k.name,
              mastery: Math.max(k.mastery, 0.8),
              comment: '已完成本阶段学习。',
            }))
        const weaknesses = Array.isArray(obj.weaknesses)
          ? obj.weaknesses.map((w) => String(w ?? '').trim()).filter(Boolean).slice(0, 5)
          : []
        const reviewAdvice = String(obj.reviewAdvice ?? '').trim() || '已自动加入间隔复习队列，建议明天快速回顾一遍。'
        const companionNote =
          String(obj.companionNote ?? '').trim() ||
          `${card.cosplay.address || '同学'}，这一阶段完成得很棒，继续保持！`
        const nextPreview =
          String(obj.nextPreview ?? '').trim() ||
          (nextStage ? `${nextStage.title} —— ${nextStage.goal}` : '全部阶段已完成！')

        const base = {
          generatedAt: new Date().toISOString(),
          usedModel: true,
          takeaways: takeaways.length ? takeaways : [`完成「${stage.title}」核心学习目标。`],
          pointEvaluations,
          weaknesses,
          reviewAdvice,
          companionNote,
          nextPreview,
          isGraduation,
        }
        summary = { ...base, markdown: buildSummaryMarkdown(plan, stage, base) }
      }
    } catch {
      /* 失败时走本地结构化兜底 */
    }
  }

  if (!summary) {
    summary = buildFallbackSummary(plan, stage, nextStage, card, mistakes)
  }

  // 1. 更新当前阶段状态与知识点掌握度
  const now = new Date().toISOString()
  stage.status = 'completed'
  stage.completedAt = now
  stage.summary = summary
  const evalMap = new Map(summary.pointEvaluations.map((e) => [e.name, e.mastery]))
  for (const kp of stage.keyPoints) {
    kp.done = true
    kp.mastery = Math.max(kp.mastery, evalMap.get(kp.name) ?? 0.8)
    // 2. 自动写入间隔复习队列（points.ts），首页「接下来要复习」立即接管
    try {
      upsertPoint(dataDir, {
        name: kp.name,
        subject: plan.course,
        stage: plan.stage,
        mastery: kp.mastery,
        source: plan.id,
      })
    } catch {
      /* 单点失败不阻断总结 */
    }
  }

  // 3. 写入长期记忆（经历），让伴学角色记得这段里程碑
  try {
    appendMemory(
      dataDir,
      'experiences',
      `完成了《${plan.title}》的「${stage.title}」（掌握 ${stage.keyPoints.length} 个知识点）`,
      plan.id,
    )
  } catch {
    /* 记忆写入失败不阻断总结 */
  }

  // 4. 若有下一阶段，保持待进入状态或自动解锁为 active
  if (nextStage) {
    nextStage.status = 'active'
    nextStage.startedAt = nextStage.startedAt || now
    plan.activeStageIndex = idx + 1
  }

  const saved = savePlan(dataDir, plan, undefined, true)
  return {
    ok: true,
    plan: saved,
    completedStage: saved.stages[idx],
    summary,
    nextStage: nextStage ? saved.stages[idx + 1] ?? null : null,
  }
}
