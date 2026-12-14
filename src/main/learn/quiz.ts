import { OBJECTIVE_GUIDE, resolveObjective } from '../../shared/objective'
import { randomUUID } from 'node:crypto'
import type { LearnQuiz } from '../../shared/learn-quiz'
import type { GeneratedActivity } from '../../shared/generative-ui'
import { parseGeneratedUi, splitActivityFences } from '../../shared/genui-protocol'
import { arrangeChoices, parseQuizSet } from '../../shared/quiz-set'

export const QUIZ_GUIDE = [
  OBJECTIVE_GUIDE,
  '【单道选择题】只有学习者要一道题、明确要求逐题作答，或当前教学步骤只需一道题时，才使用 costudy-quiz。整套小测和一次出多题按 costudy-quiz-set 提供。',
  '用 point 写简短具体的知识点名称，同类题沿用相同名称。选项将随机排序，解析只引用选项内容，不写位置或字母。使用完整的 costudy-quiz 围栏代码块和合法 JSON。question 写题干，options 是 2 到 6 项不带字母的不同选项，correctIndex 是从 0 开始的正确选项下标，explanation 是提交后才显示的简短解析。只出有一个明确答案的题。',
  '单选题字段使用文本和 LaTeX，不放 HTML 或脚本。题干或选项中的 LaTeX 用 $...$、$$...$$，JSON 内的反斜杠要写成双反斜杠。',
  '示例格式（出题时换成不同题目）：',
  '```costudy-quiz',
  '{"question":"方程 $x^2-5x+6=0$ 的两个根是什么？","options":["2 和 3","1 和 6","−2 和 −3","−1 和 −6"],"correctIndex":0,"explanation":"左边可以写成 $(x-2)(x-3)$。令两个因式分别为零，得到 2 和 3。"}',
  '```',
  '答案和解析只能放进 JSON。不要在围栏外重复题目、说出答案或提示解法。普通讲解、批改与编程代码保持原格式。',
].join('\n')

function parseQuiz(input: string): LearnQuiz | undefined {
  if (input.length > 7000) return
  try {
    const data = JSON.parse(input) as Partial<LearnQuiz> | null
    const text = (value: unknown, max: number): value is string =>
      typeof value === 'string' && value.length <= max && Boolean(value.trim())
    if (!data || !text(data.question, 800) || !text(data.explanation, 1200) || !Array.isArray(data.options)) return
    const { correctIndex = -1, options } = data
    if (options.length < 2 || options.length > 6 || !options.every((option) => text(option, 400))) return
    const trimmed = options.map((option) => option.trim())
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length ||
        new Set(trimmed.map((option) => option.replace(/\s+/g, '').toLowerCase())).size !== options.length) return

    const quiz = resolveObjective({ id: randomUUID(), point: text(data.point, 48) ? data.point.trim() : undefined, question: data.question.trim(), options: trimmed, correctIndex, explanation: data.explanation.trim() })
    if (!quiz) return
    arrangeChoices([quiz])
    return quiz
  } catch {
    return undefined
  }
}

export function takeLearnActivities(reply: string): { text: string; quiz?: LearnQuiz; generated?: GeneratedActivity } {
  const { text, blocks } = splitActivityFences(reply, ['costudy-ui', 'costudy-quiz', 'costudy-quiz-set'])
  let quiz: LearnQuiz | undefined
  let seen = false
  const set = blocks.find((block) => block.tag === 'costudy-quiz-set')
  let generated: GeneratedActivity | undefined = set ? parseQuizSet(set.wire ?? '') : undefined

  for (const block of blocks) {
    if (block.tag === 'costudy-quiz') {
      seen = true
      if (!quiz && block.wire !== undefined) quiz = parseQuiz(block.wire)
    } else if (!generated) {
      generated = parseGeneratedUi(block.wire ?? '')
    }
  }
  return { text: seen && !quiz && !generated ? [text, '这道选择题没生成完整，请让我再出一道。'].filter(Boolean).join('\n\n') : text,
    quiz: generated ? undefined : quiz, generated }
}
