import { privateText, materialText } from '../privacy'
/**
 * DeepTutor 风格「分阶段学习方案（Mastery Path）」生成器。
 *
 * 特点：
 *   1. 优先调用用户已配置的 LLM，基于教材目录 + 抽样原文 + 学段 + 节奏拆解 3~8 个有序阶段；
 *   2. 强容错 JSON 提取（支持 ```json 围栏、推理标签剥离、首尾大括号截取）；
 *   3. 未配置 API Key 或网络异常时，自动退回到「按教材章节结构确定性拆解」的零 Key 兜底模式，
 *      确保离线/首次体验也能立即生成可用方案。
 */
import type { LlmClient } from '../llm/client'
import type {
  MaterialChunk,
  ParsedMaterialFile,
  StudyPace,
  StudyPlan,
  StudyPlanDraftRequest,
  StudyPlanDraftResult,
  StudyStage,
} from '../../shared/study-plan'

const PACE_LABEL: Record<StudyPace, string> = {
  relaxed: '轻松稳扎（小步多阶段，每阶段约 20 分钟，重理解与铺垫）',
  standard: '标准推进（循序渐进，每阶段约 30 分钟，讲练结合）',
  intensive: '考前速通（直击高频考点与题型，每阶段约 25 分钟）',
}

function uid(prefix: string): string {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
}

function mergeMaterials(materials: ParsedMaterialFile[]): {
  allChunks: MaterialChunk[]
  sourceFiles: StudyPlan['sourceFiles']
} {
  const allChunks: MaterialChunk[] = []
  let seq = 0
  const sourceFiles: StudyPlan['sourceFiles'] = []
  for (const m of materials) {
    const fileChunks = (m.chunks ?? []).map((c) => ({
      ...c,
      id: 'ck-' + String(++seq),
    }))
    allChunks.push(...fileChunks)
    sourceFiles.push({
      fileName: m.fileName,
      ext: m.ext,
      chars: m.chars,
      pages: m.pages,
      chunks: fileChunks.length,
    })
  }
  return { allChunks, sourceFiles }
}

/** 构造给大模型的教材目录与抽样摘要（控制 token 预算在 ~6000 字内） */
function buildMaterialDigest(materials: ParsedMaterialFile[], chunks: MaterialChunk[]): string {
  const labels = new Map(materials.map((m, i) => [m.fileName, '资料' + (i + 1)]))
  const lines = ['【资料分块大纲与摘录】']
  const maxSample = Math.min(chunks.length, 32)
  const step = chunks.length > maxSample ? chunks.length / maxSample : 1
  const pickedIndices = new Set<number>()
  for (let i = 0; i < maxSample; i++) {
    pickedIndices.add(Math.min(chunks.length - 1, Math.floor(i * step)))
  }
  let budget = 5800
  for (const idx of pickedIndices) {
    const c = chunks[idx]
    const loc = (labels.get(c.fileName) || '资料') + (c.page ? ' p.' + c.page : '')
    const snippet = privateText(c.text).replace(/\s+/g, ' ').slice(0, 180)
    const row = `[${c.id}] (${loc} · ${privateText(c.sectionTitle.replaceAll(c.fileName, loc))}) ${snippet}`
    if (budget - row.length < 0) break
    lines.push(row)
    budget -= row.length
  }
  return lines.join('\n')
}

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

/** 从文本块里按规则提取关键词/知识点标题（离线兜底用） */
function inferPointsFromChunks(chunks: MaterialChunk[], fallbackTitle: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const push = (t: string): void => {
    const clean = t.replace(/^[#*\-\d、.\s]+/, '').replace(/[：:。；;]+$/, '').trim()
    if (clean.length >= 2 && clean.length <= 26 && !seen.has(clean)) {
      seen.add(clean)
      out.push(clean)
    }
  }
  for (const c of chunks) {
    if (c.sectionTitle && c.sectionTitle !== '正文' && !/第\s*\d+\s*页/.test(c.sectionTitle)) {
      push(c.sectionTitle)
    }
    const lines = c.text.split('\n')
    for (const line of lines) {
      const m = line.trim().match(/^(?:[一二三四五六七八九十\d]+[、.)）]\s*|[-•·]\s*|#{1,4}\s*)(.{2,24})/)
      if (m && m[1]) push(m[1])
      if (out.length >= 4) break
    }
    if (out.length >= 4) break
  }
  if (!out.length) {
    push(`${fallbackTitle}核心概念`)
    push(`${fallbackTitle}关键方法与应用`)
    push(`${fallbackTitle}常见易错点辨析`)
  }
  return out.slice(0, 4)
}

/** 零 API Key 兜底：按资料章节顺序合理切分为 3~6 个阶段 */
export function buildOfflineDraft(
  req: StudyPlanDraftRequest,
  allChunks: MaterialChunk[],
  sourceFiles: StudyPlan['sourceFiles'],
): StudyPlan {
  const primaryName = (sourceFiles[0]?.fileName ?? '学习资料').replace(/\.[^.]+$/, '')
  const targetCount =
    req.pace === 'relaxed'
      ? Math.min(6, Math.max(3, Math.ceil(allChunks.length / 2)))
      : req.pace === 'intensive'
        ? Math.min(4, Math.max(2, Math.ceil(allChunks.length / 4)))
        : Math.min(5, Math.max(3, Math.ceil(allChunks.length / 3)))

  const stageCount = Math.max(1, Math.min(targetCount, Math.max(1, allChunks.length)))
  const per = Math.ceil(allChunks.length / stageCount)
  const now = new Date().toISOString()

  const stages: StudyStage[] = []
  for (let i = 0; i < stageCount; i++) {
    const slice = allChunks.slice(i * per, (i + 1) * per)
    if (!slice.length) continue
    const titles = Array.from(
      new Set(
        slice
          .map((c) => c.sectionTitle)
          .filter((t) => t && t !== '正文' && !/第\s*\d+\s*页/.test(t)),
      ),
    )
    const stageTopic = titles[0] || `核心内容模块 ${i + 1}`
    const pages = slice.map((c) => c.page).filter((p): p is number => typeof p === 'number')
    const refLabel = pages.length
      ? `${slice[0].fileName} p.${Math.min(...pages)}-${Math.max(...pages)}`
      : `${slice[0].fileName} · ${stageTopic}`
    const pts = inferPointsFromChunks(slice, stageTopic)

    stages.push({
      id: uid('st'),
      index: stages.length,
      title: `第 ${stages.length + 1} 阶段：${stageTopic.slice(0, 26)}`,
      goal: `理解并掌握「${stageTopic.slice(0, 22)}」的核心概念与典型解题思路，能独立完成阶段检验。`,
      estimatedMinutes: req.pace === 'relaxed' ? 20 : req.pace === 'intensive' ? 25 : 30,
      sourceRefs: [refLabel],
      chunkIds: slice.map((c) => c.id),
      keyPoints: pts.map((name, ki) => ({
        id: `kp-${stages.length + 1}-${ki + 1}`,
        name,
        done: false,
        mastery: 0,
        progress: 0,
      })),
      status: stages.length === 0 ? 'active' : 'pending',
      startedAt: stages.length === 0 ? now : undefined,
    })
  }

  return {
    id: uid('plan'),
    title: `${primaryName} · 分阶段学习方案`,
    course: primaryName,
    stage: req.stage || '不限',
    pace: req.pace,
    focusNote: req.focusNote?.trim() || undefined,
    sourceFiles,
    createdAt: now,
    updatedAt: now,
    activeStageIndex: 0,
    stages,
  }
}

export async function generateStudyPlanDraft(
  client: LlmClient | null,
  req: StudyPlanDraftRequest,
): Promise<StudyPlanDraftResult> {
  if (!req.materials?.length) {
    return { ok: false, error: '请先添加至少一份教材或教学文件。' }
  }
  const { allChunks, sourceFiles } = mergeMaterials(req.materials)
  if (!allChunks.length) {
    return {
      ok: false,
      error: req.materials[0]?.warning || '未能从所选文件中提取有效文字内容，请更换可提取文本的教材文件。',
    }
  }

  if (!client) {
    const offline = buildOfflineDraft(req, allChunks, sourceFiles)
    return {
      ok: true,
      plan: offline,
      chunks: allChunks,
      usedModel: false,
      note: '当前未配置模型 API Key，已按教材章节结构自动生成离线学习方案（配置模型后可重新生成更精准的方案）。',
    }
  }

  const digest = buildMaterialDigest(req.materials, allChunks)
  const chunkIdSet = new Set(allChunks.map((c) => c.id))
  const system = [
    '你是 DeepTutor 风格的资深课程设计师。请根据用户上传的教材/教学资料，设计一份结构清晰、由浅入深的「分阶段学习方案（Mastery Path）」。',
    '输出要求（必须严格遵守）：',
    '1. 只输出一个合法 JSON 对象，不要附加任何解释或前后缀。',
    '2. 阶段数量控制在 3 到 7 个之间（资料很短时可 2 到 3 个），按知识前置依赖顺序排列。',
    '3. 每个阶段必须包含 3 到 5 个具体可检验的知识点（keyPoints），以及关联的原文分块编号（chunkIds，只能从输入中出现的 ck-N 选择）。',
    '4. JSON 结构如下：',
    '{',
    '  "title": "方案总标题（简洁明了）",',
    '  "course": "学科 · 主题（如：高等数学 · 极限与导数）",',
    '  "stages": [',
    '    {',
    '      "title": "阶段标题（不含「第1阶段」前缀也可以，简短清晰）",',
    '      "goal": "本阶段学完后能做到什么（一句话验收标准）",',
    '      "estimatedMinutes": 30,',
    '      "sourceRefs": ["文件名 第1章 或 p.1-12"],',
    '      "chunkIds": ["ck-1", "ck-2"],',
    '      "keyPoints": ["知识点1", "知识点2", "知识点3"]',
    '    }',
    '  ]',
    '}',
  ].join('\n')

  const user = [
    `学习者学段：${req.stage || '不限'}`,
    `学习节奏：${PACE_LABEL[req.pace] || PACE_LABEL.standard}`,
    req.focusNote?.trim() ? `学习者补充要求：${req.focusNote.trim()}` : '',
    '',
    digest,
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const raw = await client.complete(
      [
        { role: 'system', content: system },
        { role: 'user', content: materialText(user, req.materials) },
      ],
      { maxTokens: 2400, temperature: 0.35 },
    )
    const obj = extractJsonObject(raw)
    const rawStages = Array.isArray(obj?.stages) ? (obj.stages as Array<Record<string, unknown>>) : []
    if (!obj || !rawStages.length) {
      const fallback = buildOfflineDraft(req, allChunks, sourceFiles)
      return {
        ok: true,
        plan: fallback,
        chunks: allChunks,
        usedModel: false,
        note: '模型返回格式未通过校验，已自动采用章节拆解方案，你可在下方直接微调。',
      }
    }

    const now = new Date().toISOString()
    const perFallback = Math.max(1, Math.ceil(allChunks.length / rawStages.length))
    const stages: StudyStage[] = rawStages.slice(0, 8).map((rs, idx) => {
      const rawTitle = String(rs.title ?? '').trim() || `学习阶段 ${idx + 1}`
      const title = /^第\s*[\d一二三四五六七八九十]+\s*阶段/.test(rawTitle) ? rawTitle : `第 ${idx + 1} 阶段：${rawTitle}`
      const goal = String(rs.goal ?? '').trim() || `掌握本阶段核心知识并通过练习检验。`
      const mins = Number(rs.estimatedMinutes)
      const rawCids = Array.isArray(rs.chunkIds)
        ? rs.chunkIds.map((x) => String(x ?? '').trim()).filter((id) => chunkIdSet.has(id))
        : []
      const fallbackCids = allChunks
        .slice(idx * perFallback, (idx + 1) * perFallback)
        .map((c) => c.id)
      const chunkIds = rawCids.length ? rawCids : fallbackCids
      // Source labels come from parsed files, never model-provided page numbers.
      const selected = new Set(chunkIds)
      const refs = [...new Set(allChunks.filter(c => selected.has(c.id)).map(c =>
        c.fileName + (c.page ? ' p.' + c.page : '') + ' · ' + c.sectionTitle))].slice(0, 4)
      const rawKps = Array.isArray(rs.keyPoints)
        ? rs.keyPoints.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, 6)
        : []
      const kps = rawKps.length ? rawKps : [`${rawTitle}核心要点`]

      return {
        id: uid('st'),
        index: idx,
        title,
        goal,
        estimatedMinutes: Number.isFinite(mins) && mins >= 10 && mins <= 240 ? Math.round(mins) : 30,
        sourceRefs: refs,
        chunkIds,
        keyPoints: kps.map((name, ki) => ({
          id: `kp-${idx + 1}-${ki + 1}`,
          name,
          done: false,
          mastery: 0,
          progress: 0,
        })),
        status: idx === 0 ? 'active' : 'pending',
        startedAt: idx === 0 ? now : undefined,
      }
    })

    const primaryName = (sourceFiles[0]?.fileName ?? '学习资料').replace(/\.[^.]+$/, '')
    const plan: StudyPlan = {
      id: uid('plan'),
      title: String(obj.title ?? '').trim() || `${primaryName} · 学习方案`,
      course: String(obj.course ?? '').trim() || primaryName,
      stage: req.stage || '不限',
      pace: req.pace,
      focusNote: req.focusNote?.trim() || undefined,
      sourceFiles,
      createdAt: now,
      updatedAt: now,
      activeStageIndex: 0,
      stages,
    }
    return { ok: true, plan, chunks: allChunks, usedModel: true }
  } catch (err) {
    const fallback = buildOfflineDraft(req, allChunks, sourceFiles)
    return {
      ok: true,
      plan: fallback,
      chunks: allChunks,
      usedModel: false,
      note:
        '调用模型超时或失败（' +
        (err instanceof Error ? err.message : String(err)) +
        '），已自动生成本地章节拆解方案。',
    }
  }
}
