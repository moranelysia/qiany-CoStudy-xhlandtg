import { UI_LIMITS, type GeneratedActivity } from './generative-ui'

const MAX_QUESTIONS = 20
const digits = '零一二三四五六七八九'

export function requestedQuizSize(text: string): number {
  if (/(?:逐题|一次一道|一题一题|核验词库|已核验成绩)|(?:为什么|什么是|怎么)(?:出|做)?(?:小测|测验)/.test(text)) return 0
  const topic = /小测|测验|测试题|选择题|练习题|词汇题|单词题|题目/
  const request = /出|来|给|生成|安排|做|整套|考/
  const quantity = /(?:^|[^\d])([0-9]{1,3}|[一二两三四五六七八九十]{1,3})\s*(?:道|题)/.exec(text)?.[1]
  if (quantity && request.test(text) && (topic.test(text) || /(?:出|来|给)\s*[0-9一二两三四五六七八九十]+\s*道题/.test(text))) {
    const chinese = quantity.replace('两', '二')
    const [tens, ones] = chinese.split('十')
    const count = /^\d+$/.test(quantity) ? Number(quantity)
      : ones !== undefined ? 10 * (tens ? digits.indexOf(tens) : 1) + (ones ? digits.indexOf(ones) : 0)
        : digits.indexOf(chinese)
    return count >= 2 && count <= MAX_QUESTIONS ? count : 0
  }
  return request.test(text) && /小测|测验|一套.*(?:选择题|练习题|测试题)/.test(text) ? 5 : 0
}

export function quizSetGuide(count: number): string {
  return count ? '【本轮测验】一次提供完整的 ' + count +
    ' 道题。必用一个 costudy-quiz-set 围栏，questions 数组必须恰好有 ' + count +
    ' 项。由应用渲染、收集作答并给出解析。本轮不要用 costudy-quiz 或 costudy-ui，也不要在正文声称已经出完。' : ''
}

const text = (value: unknown, length: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= length

interface QuizItem {
  question: string
  options: string[]
  correctIndex: number
  explanation: string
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
      if (new Set(options).size !== options.length || questions.some((known) => known.question === question)) return { status: 'invalid' }
      questions.push({ question, options, correctIndex: item.correctIndex, explanation: item.explanation.trim() })
    }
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
          (state.submitted ? '<p>' + (state.answers[i] === item.correctIndex ? '回答正确' : '参考答案 ' + escape(item.options[item.correctIndex])) +
            '。' + escape(item.explanation) + '</p>' : '') + '</fieldset>').join('');
        ui.render('<p role="status">' + (state.submitted ? '自测得分 ' + score : '已作答 ' + progress) + ' / ' + questions.length + '</p>' + items +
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
