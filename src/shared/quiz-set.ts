import { resolveObjective } from './objective'
import { UI_LIMITS, type GeneratedActivity, type GeneratedUi } from './generative-ui'

const MAX_QUESTIONS = 20
const digits = '零一二三四五六七八九'

// Older assistant turns may contain only the text used to describe a card to the model.
export function missingQuizSize(text: string): number {
  const count = Number(/【交互演示】[^\n]*?共\s*(\d{1,2})\s*题/.exec(text)?.[1])
  return count >= 2 && count <= MAX_QUESTIONS ? count : 0
}

export function hideActivityNotes(text: string): string {
  return text.replace(/【(?:交互演示|卡片状态)】[^\n]*/g, '').replace(/【(?:交(?:互(?:演示?)?)?|卡(?:片(?:状态?)?)?)?$/, '').trimEnd()
}

// Only explicit requests impose a count. Ambiguous turns stay with the tutor.
export function quizIntent(text: string, previousExercise = false): { count: number; review: boolean } {
  const none = { count: 0, review: false }
  const clauses = text.normalize('NFKC').split(/[，,。！!？?；;\n]/).map(s => s.trim()).filter(Boolean)
  const sequential = /逐题|一次一道|一题一题|一道一道/.test(text)
  for (const clause of clauses.reverse()) {
    if (/(?:不要|不想|不需要|不做|不用|别|不再|先不|取消|停止).{0,10}(?:出题|练习|考我|题|测验|小测|测试|考)|只想听|只讲解|只要讲解|只看解析/.test(clause))
      return { count: 0, review: true }
    if (sequential || /核验词库|已核验成绩/.test(clause)) continue
    if (/做错|答错|错了|答对了|做对了|已经做|做了|讲解一下|分析这|错题解析|怎么做|为什么|什么是|怎么出|怎么考|做过|做完|帮我讲|请讲解|分析一下|讲一讲|讲讲|复盘/.test(clause) && !/再出|再来|再考/.test(clause))
      return { count: 0, review: true }
    if (previousExercise && /(?:不要|不用|不想|别|先不|不再)\s*再?(?:出|来|练|考)/.test(clause)) return { count: 0, review: true }
    const request = /出|来|给|生成|安排|我想做|我要做|^做|练习一下|考我|测测|整套|再练|练一练/.test(clause)
    const topic = /小测|测验|测试题|题|单词|词汇|选择练习/.test(clause)
    const similar = previousExercise && /再来|再出|再练|再考我|类似的|同类的|变式/.test(clause)
    if (!request || !(topic || similar)) continue
    if (/第[零一二三四五六七八九十0-9]+(?:道|题)/.test(clause) && !/再出|再来/.test(clause)) return none
    // Only interpret 到 as a classifier in a short follow-up, never in a range.
    const followup = previousExercise && /^(?:请|麻烦)?再(?:出|来|练|考我)\s*[0-9一二两三四五六七八九十]{1,3}\s*到[吧啊呀呢嘛啦]?$/.test(clause)
    const quantity = /(?:^|[^\d])([0-9]{1,3}|[一二两三四五六七八九十]{1,3})\s*(?:道|题|个|条)/.exec(followup ? clause.replace('到', '道') : clause)?.[1]
    if (quantity && !/(?:一个|1个).{0,10}(?:小测|测验)/.test(clause)) {
      const chinese = quantity.replace('两', '二')
      const [tens, ones] = chinese.split('十')
      const count = /^\d+$/.test(quantity) ? Number(quantity)
        : ones !== undefined ? 10 * (tens ? digits.indexOf(tens) : 1) + (ones ? digits.indexOf(ones) : 0)
          : digits.indexOf(chinese)
      return count >= 2 && count <= MAX_QUESTIONS ? { count, review: false } : none
    }
    if (/小测|测验|一套.*(?:选择题|练习题|测试题)/.test(clause)) return { count: 5, review: false }
  }
  return none
}

export function requestedQuizSize(text: string): number {
  return quizIntent(text).count
}

export function quizSetGuide(count: number): string {
  return count ? '【本轮测验】一次提供完整的 ' + count +
    ' 道题。必用一个 costudy-quiz-set 围栏，questions 数组必须恰好有 ' + count +
    ' 项。结构为 {"title":"标题","questions":[{"point":"具体知识点，同类题沿用相同名称","question":"题干","options":["选项内容","选项内容"],"correctIndex":0,"explanation":"解析"}]}。correctIndex 按实际答案从 0 开始，选项会被打乱，解析请引用内容，不写字母或序号。禁止以文字摘要代替题组。本轮不要用 costudy-quiz 或 costudy-ui，也不要在正文声称已经出完。' : ''
}

const text = (value: unknown, length: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= length

interface QuizItem {
  verified?: boolean
  point?: string
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

// Shuffle once before persistence. Never re-order an existing attempt on reload.
export function arrangeChoices(items: QuizItem[]): void {
  const counts = new Map<number, number[]>()
  let previous = -1
  for (const item of items) {
    const n = item.options.length
    const used = counts.get(n) ?? Array<number>(n).fill(0)
    counts.set(n, used)
    const candidates = item.options.map((_, i) => i).filter(i => i !== previous)
    const min = Math.min(...candidates.map(i => used[i]))
    const least = candidates.filter(i => used[i] === min)
    const slot = least[Math.floor(Math.random() * least.length)]
    const order = item.options.map((_, i) => i).filter(i => i !== item.correctIndex)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    order.splice(slot, 0, item.correctIndex)
    // Keep explicit references such as "选项 A" aligned without rewriting English words.
    item.explanation = item.explanation.replace(/(选项\s*|答案(?:是|为|选|[:：])?\s*|应选\s*|故选\s*)([A-F])(?![a-zA-Z])|(?<![A-Za-z])([A-F])(?=项)/g,
      (full, prefix, letter, before) => {
        const at = order.indexOf((letter || before).charCodeAt(0) - 65)
        return at < 0 ? full : (prefix || '') + String.fromCharCode(65 + at)
      })
    item.options = order.map(i => item.options[i])
    item.correctIndex = slot
    used[slot]++
    previous = slot
  }
}

// The model supplies question data. This renderer owns the controls and can count them before display.
export function parseQuizSet(wire: string): GeneratedActivity {
  if (wire.length > UI_LIMITS.js / 2) return { status: 'invalid' }
  try {
    const raw = JSON.parse(wire)
    if (!text(raw?.title, 90) || !Array.isArray(raw.questions) ||
        raw.questions.length < 2 || raw.questions.length > MAX_QUESTIONS) return { status: 'invalid' }
    const questions: QuizItem[] = []
    for (const item of raw.questions) {
      if (!text(item?.question, 500) || !text(item.explanation, 450) || !Array.isArray(item.options) ||
          item.options.length < 2 || item.options.length > 6 || !item.options.every((option: unknown) => text(option, 160)) ||
          !Number.isInteger(item.correctIndex) || item.correctIndex < 0 || item.correctIndex >= item.options.length) return { status: 'invalid' }
      const options = item.options.map((option: string) => option.trim())
      const question = item.question.trim()
      if (new Set(options.map((value: string) => value.replace(/\s+/g, '').toLowerCase())).size !== options.length || questions.some((known) => known.question === question)) return { status: 'invalid' }
      const resolved = resolveObjective({ point: text(item.point, 48) ? item.point.trim() : undefined, question, options, correctIndex: item.correctIndex, explanation: item.explanation.trim() })
      if (!resolved) return { status: 'invalid' }
      questions.push(resolved)
    }
    arrangeChoices(questions)
    const js = 'const questions = ' + JSON.stringify(questions) + ';\n' + String.raw`
      const escape = (value) => value.replace(/[&<>"]/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[ch]);
      const fresh = () => ({answers: questions.map(() => -1), submitted: false});
      let state = ui.load();
      if (!Array.isArray(state.answers) || state.answers.length !== questions.length) state = fresh();
      function paint() {
        const score = state.answers.filter((answer, i) => answer === questions[i].correctIndex).length;
        const progress = state.answers.filter((answer) => answer >= 0).length;
        const items = questions.map((item, i) => '<fieldset><legend>' + (i+1) + '. ' + escape(item.question) + '</legend><div class="quiz-set-options">' +
          item.options.map((label, j) => '<label><input type="radio" name="q'+i+'" value="'+j+'" data-action="q'+i+'"' +
            (state.answers[i] === j ? ' checked' : '') + (state.submitted ? ' disabled' : '') + '>' + escape(label) + '</label>').join('') + '</div>' +
          (state.submitted ? '<p>' + (item.verified ? '本地核验 · ' : '模型参考 · ') + (state.answers[i] === item.correctIndex ? '回答正确' : '参考答案 ' + escape(item.options[item.correctIndex])) +
            '。' + escape(item.explanation) + '</p>' : '') + '</fieldset>').join('');
        ui.render('<p role="status">' + (state.submitted ? '自测得分 ' + score : '已作答 ' + progress) + ' / ' + questions.length + '</p>' +
          (state.submitted && score < questions.length ? '<p>首答错题可在「学习者画像 → 错题本」中订正、复测。</p>' : '') + items +
          (state.submitted ? '<button data-action="reset">再做一遍</button>' : '<button class="study-primary" data-action="submit"' +
            (progress < questions.length ? ' disabled' : '') + '>提交答案</button>'));
      }
      ui.on((event) => {
        if (event.type === 'change' && /^q\d+$/.test(event.action) && !state.submitted) {
          const i = Number(event.action.slice(1)), j = Number(event.value);
          if (!questions[i] || !Number.isInteger(j) || j < 0 || j >= questions[i].options.length) return;
          state.answers[i] = j;
        } else if (event.type === 'click' && event.action === 'submit' && state.answers.every((answer) => answer >= 0)) {
          state.submitted = true;
        } else if (event.type === 'click' && event.action === 'reset') {
          state = fresh();
        } else return;
        ui.save(state);
        paint();
      });
      paint();
    `
    if (js.length > UI_LIMITS.js) return { status: 'invalid' }
    return { status: 'ready', module: {
      id: crypto.randomUUID(), version: 1, title: raw.title.trim(), topic: raw.title.trim(), questionCount: questions.length,
      instruction: '共 ' + questions.length + ' 题，全部作答后查看自测结果和解析。',
      html: '<p>正在准备题目…</p>', css: '.quiz-set-options{display:grid;gap:4px}.quiz-set-options label{min-width:0}',
      js, data: '{}',
    } }
  } catch {
    return { status: 'invalid' }
  }
}

export function matchesQuizSize(activity: GeneratedActivity | undefined, expected: number): boolean {
  return !expected || (activity?.status === 'ready' && activity.module.questionCount === expected)
}

// Read only the data prefix of a saved native set. Never run the module or trust a reported score.
export function readSubmittedQuiz(module: GeneratedUi, state: string): { items: QuizItem[]; answers: number[]; wrong: number[] } | undefined {
  const prefix = 'const questions = '
  try {
    const n = module.questionCount
    if (!n || n < 2 || n > MAX_QUESTIONS || !module.js.startsWith(prefix) || state.length > UI_LIMITS.state) return undefined
    const { answers, submitted } = JSON.parse(state)
    const items = JSON.parse(module.js.split(';\n', 1)[0].slice(prefix.length))
    if (submitted !== true || !Array.isArray(answers) || answers.length !== n || !Array.isArray(items) || items.length !== n) return undefined
    const wrong: number[] = []
    for (const [i, item] of items.entries()) {
      if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 6 ||
          ![answers[i], item.correctIndex].every(k => Number.isInteger(k) && k >= 0 && k < item.options.length)) return undefined
      if (answers[i] !== item.correctIndex) wrong.push(i + 1)
    }
    return { items, answers, wrong }
  } catch {
    return undefined
  }
}

export function submittedQuizSummary(module: GeneratedUi, state: string): string {
  const result = readSubmittedQuiz(module, state)
  if (!result) return ''
  const { wrong, items: { length: n } } = result
  return '最近一组已提交，按本组参考答案自测 ' + (n - wrong.length) + '/' + n +
    (wrong.length ? '，错题序号为 ' + wrong.join('、') : '') + '。不要再询问是否提交。'
}
