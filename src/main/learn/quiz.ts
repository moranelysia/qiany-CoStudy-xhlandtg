import { randomUUID } from 'node:crypto'
import type { LearnQuiz } from '../../shared/learn-quiz'

export const QUIZ_GUIDE = [
  '【可交互单选题】学生请你出选择题，或当前确实需要用单选题检验一个知识点时，用下列结构。学生明确要做单选题时，即使还没进入阶段检验，也可以直接练习。每次只出一道，等作答再继续。',
  '使用完整的 costudy-quiz 围栏代码块和合法 JSON。question 写题干，options 是 2 到 6 项不带字母的不同选项，correctIndex 是从 0 开始的正确选项下标，explanation 是提交后才显示的简短解析。只出有一个明确答案的题。',
  'JS、HTML 或 CSS 不能用于控件。题干或选项中的 LaTeX 用 $...$、$$...$$，JSON 内的反斜杠要写成双反斜杠。',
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

    return { id: randomUUID(), question: data.question.trim(), options: trimmed, correctIndex, explanation: data.explanation.trim() }
  } catch {
    return undefined
  }
}

export function takeLearnQuiz(reply: string): { text: string; quiz?: LearnQuiz } {
  const lines = reply.split('\n')
  const display: string[] = []
  let quiz: LearnQuiz | undefined
  let seen = false

  for (let index = 0; index < lines.length; index++) {
    const opening = /^ {0,3}(`{3,}|~{3,})([^`~]*)$/.exec(lines[index])
    if (!opening) {
      display.push(lines[index])
      continue
    }
    const fence = opening[1]
    const endFence = new RegExp('^ {0,3}' + fence[0] + '{' + fence.length + ',}[ \\t\\r]*$')
    let end = index + 1
    while (end < lines.length && !endFence.test(lines[end])) end += 1

    if (opening[2].trim().toLowerCase() === 'costudy-quiz') {
      seen = true
      if (!quiz && end < lines.length) quiz = parseQuiz(lines.slice(index + 1, end).join('\n'))
    } else {
      display.push(...lines.slice(index, end + 1))
    }
    index = end
  }

  const text = display.join('\n').trim()
  return { text: seen && !quiz ? [text, '这道选择题没生成完整，请让我再出一道。'].filter(Boolean).join('\n\n') : text, quiz }
}
