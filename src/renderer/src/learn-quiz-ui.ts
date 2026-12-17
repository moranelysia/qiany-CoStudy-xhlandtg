import { quizOptionLabel, type LearnQuiz, type AnswerMode } from '../../shared/learn-quiz'
import { setMathContent } from './math-ui'

type Submit = (option: number, mode?: AnswerMode) => Promise<{ ok: boolean; error?: string; warning?: string }>

function lessonContent(target: HTMLElement, text: string): void {
  setMathContent(target, text)
  for (const link of target.querySelectorAll('a')) link.replaceWith(...link.childNodes)
}

export function renderLearnQuiz(quiz: LearnQuiz, submit?: Submit, saved?: number): HTMLElement {
  const form = document.createElement('form')
  form.className = 'learn-quiz'
  form.dataset.quizId = quiz.id
  form.innerHTML = [
    '<fieldset><legend>单选题</legend><div class="quiz-question"></div><div class="quiz-options"></div></fieldset>',
    '<div class="quiz-actions"><button class="btn primary" type="submit">提交答案</button></div>',
    '<div class="quiz-status" role="status"></div><div class="quiz-explanation" hidden></div>',
  ].join('')

  const fieldset = form.querySelector('fieldset')!
  const question = form.querySelector<HTMLElement>('.quiz-question')!
  question.id = 'quiz-question-' + quiz.id
  fieldset.setAttribute('aria-describedby', question.id)
  lessonContent(question, quiz.question)
  const options = form.querySelector<HTMLElement>('.quiz-options')!
  const button = form.querySelector('button')!
  const mode = document.createElement('select')
  mode.setAttribute('aria-label','作答方式（可选）')
  mode.style.cssText = 'border:0;background:transparent;color:inherit;font:inherit;font-size:13px;max-width:100%'
  for (const label of ['作答方式（可选）','独立作答','看过提示','猜测']) mode.add(new Option(label,mode.length ? label : ''))
  if (submit && saved === undefined && document.documentElement.dataset.platform !== 'web') button.before(mode)
  const feedback = form.querySelector<HTMLElement>('.quiz-status')!
  const explanation = form.querySelector<HTMLElement>('.quiz-explanation')!

  const rows = quiz.options.map((option, index) => {
    const row = document.createElement('label')
    row.className = 'quiz-option'
    const input = document.createElement('input')
    input.type = 'radio'
    input.name = quiz.id
    input.value = String(index)
    const letter = document.createElement('span')
    letter.className = 'quiz-letter'
    letter.textContent = quizOptionLabel(index)
    const content = document.createElement('span')
    lessonContent(content, option)
    row.append(input, letter, content)
    options.append(row)
    return { row, input }
  })

  const lock = (): void => {
    form.removeAttribute('data-quiz-pending')
    fieldset.disabled = true
    button.hidden = true
    mode.hidden = true
  }

  const reveal = (index: number, warning?: string): void => {
    lock()
    rows[index].input.checked = true
    const correct = index === quiz.correctIndex
    form.dataset.quizState = correct ? 'correct' : 'wrong'
    rows[quiz.correctIndex].row.dataset.result = 'correct'
    if (!correct) rows[index].row.dataset.result = 'wrong'
    feedback.textContent = correct
      ? '回答正确 · ' + quizOptionLabel(index)
      : '你选了 ' + quizOptionLabel(index) + ' · 答案为 ' + quizOptionLabel(quiz.correctIndex)
    feedback.textContent = (quiz.verified ? '本地核验 · ' : '模型参考 · ') + feedback.textContent
    if (warning) feedback.textContent += '。' + warning
    lessonContent(explanation, quiz.explanation)
    explanation.hidden = false
  }

  if (saved !== undefined && rows[saved]) {
    reveal(saved)
  } else if (!submit) {
    lock()
    feedback.textContent = '已继续对话，这道题已结束。'
  } else {
    form.dataset.quizPending = ''
    button.disabled = true
    let submitting = false
    form.addEventListener('change', () => { button.disabled = submitting })
    form.addEventListener('costudy:quiz-expired', () => {
      lock()
      feedback.textContent = '已继续对话，这道题已结束。'
    })
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (submitting || fieldset.disabled) return
      const index = rows.findIndex(({ input }) => input.checked)
      if (index < 0) return
      submitting = true
      button.disabled = true
      fieldset.disabled = true
      feedback.textContent = '正在保存作答…'
      const result = await submit(index, (mode.value || undefined) as AnswerMode | undefined).catch(() => ({ ok: false, error: '提交失败，请重试。' }))
      if (result.ok) {
        reveal(index, 'warning' in result ? result.warning : undefined)
        feedback.tabIndex = -1
        feedback.focus({ preventScroll: true })
      } else {
        feedback.textContent = result.error ?? '提交失败，请重试。'
        submitting = false
        fieldset.disabled = false
        button.disabled = false
      }
    })
  }

  return form
}
