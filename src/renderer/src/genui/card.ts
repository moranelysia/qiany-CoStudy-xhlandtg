import { UI_LIMITS, VOCABULARY, validState, type ControlTrace, type ExperimentSlot, type ActivityAction, type ActivityRecord, type GeneratedActivity, type UiInput, type UiRepair } from '../../../shared/generative-ui'
import { openActivityFrame } from './frame'
import './style.css'

let flushActive: (() => Promise<void>) | undefined
export function flushInteraction() { return flushActive?.() }

let stopActive: (() => void) | undefined

function button(text: string, primary = false): HTMLButtonElement {
  const result = document.createElement('button')
  result.className = 'btn ' + (primary ? 'primary' : 'ghost')
  result.type = 'button'
  result.textContent = text
  return result
}

export function renderGeneratedActivity(
  activity: GeneratedActivity,
  session: string,
  regenerate: (repair?: UiRepair) => void,
  autoOpen = false,
  continueLesson?: (text: string) => void,
): HTMLElement {
  const card = document.createElement('section')
  card.className = 'learn-generated'
  const title = document.createElement('h2')
  const status = document.createElement('div')
  status.className = 'generated-status'
  status.setAttribute('role', 'status')
  const actions = document.createElement('div')
  actions.className = 'generated-actions'
  const retry = button('重试')
  let repair: UiRepair | undefined
  retry.addEventListener('click', () => regenerate(repair))
  if (activity.status === 'invalid') {
    title.textContent = activity.expectedQuestions ? '小测题数不足或格式有误' : activity.trialFailed ? '演示未通过运行检查' : '交互卡片暂不可用'
    status.textContent = activity.expectedQuestions
      ? '需要完整的 ' + activity.expectedQuestions + ' 道题。请重试整套小测。'
      : activity.trialFailed ? '可以重试，也可以继续用文字讨论。' : '模型返回的卡片不完整。可以重试或继续对话。'
    actions.append(retry)
    card.append(title, status, actions)
    return card
  }

  const module = activity.module
  card.dataset.generatedId = module.id
  title.textContent = module.title
  const instruction = document.createElement('p')
  instruction.textContent = module.instruction
  const preview = document.createElement('div')
  preview.className = 'generated-frame'
  const launch = button('运行演示', true)
  const restart = button('重新开始')
  const close = button('暂停并收起')
  const finish = button('完成练习')
  const review = document.createElement('div')
  review.className = 'generated-review'
  const submit = button('确认并记录成绩', true)
  const output = document.createElement('div')
  output.setAttribute('aria-live', 'polite')
  actions.append(launch, restart, close, finish, retry)
  card.append(title, instruction, preview, status, actions, review, output)
  const next = document.createElement('div')
  next.className = 'generated-next'
  next.setAttribute('aria-live', 'polite')
  card.append(next)
  const api = window.costudy?.learnActivity
  let record: ActivityRecord | undefined
  let worker: Worker | undefined
  let frame: ReturnType<typeof openActivityFrame> | undefined
  let observer: MutationObserver | undefined
  let themeObserver: MutationObserver | undefined
  let watchdog: number | undefined
  let lifespan: number | undefined
  let stateTimer: number | undefined
  let latestState: string | undefined
  let unsaved = false
  let stateSent: string | undefined
  const pending = new Map<string, ControlTrace>()
  const experiment = !module.assessment && !module.questionCount
  const compare = document.createElement('details')
  compare.className = 'generated-compare'
  const heading = document.createElement('summary')
  heading.textContent = '对照实验'
  const hint = document.createElement('p')
  hint.textContent = '保存 A，改变一个参数再保存 B。切换两组，观察哪里变了。'
  compare.append(heading, hint)
  const slots = (['A', 'B'] as const).map(slot => {
    const row = document.createElement('div')
    const label = document.createElement('span')
    const pin = button('保存 ' + slot)
    const load = button('切回 ' + slot)
    pin.onclick = async () => {
      if (!ready || !running || pin.disabled) return
      const id = token
      pin.disabled = true
      try {
        await flushActive?.()
        if (!running || token !== id) return
        if (inFlight) { status.textContent = '请等当前步骤完成后再保存。'; return }
        if (unsaved) { status.textContent = '当前状态尚未保存，请调整参数后重试。'; return }
        const saved = await storage({ type: 'pin', slot })
        if (saved && id === token) status.textContent = '已保存实验 ' + slot
      } finally { pin.disabled = false }
    }
    load.onclick = () => { if (ready && running) void start(false, false, slot) }
    row.append(label, pin, load)
    compare.append(row)
    return { slot, label, pin, load }
  })
  if (experiment) {
    compare.hidden = true
    actions.before(compare)
  }
  function paintSlots() {
    if (!experiment) return
    compare.hidden = !running || !ready
    const { A, B } = record?.snapshots ?? {}
    const changes = A?.samples.flatMap(a => {
      const b = B?.samples.find(item => item.action === a.action)
      return a.to !== undefined && b?.to !== undefined && a.to !== b.to
        ? [a.action + '  ' + a.to + ' → ' + b.to] : []
    }) ?? []
    if (A && B) {
      hint.textContent = changes.length ? '滑块变化　' + changes.join(' · ') +
        (changes.length > 1 ? '。试试每次只改变一个量。' : '') :
        A.state === B.state ? '两组保存的状态相同，试着调整一个参数。' : '切换两组，比较实验结果。'
    }
    for (const { slot, label, pin, load } of slots) {
      const saved = record?.snapshots?.[slot]
      const values = saved?.samples.map(s => s.action + (s.to !== undefined ? ' = ' + s.to : ' × ' + s.clicks)).join(' · ')
      label.textContent = slot + '　' + (saved ? (values ? '操作记录　' + values : '已保存') : '未保存')
      pin.textContent = (saved ? '覆盖 ' : '保存 ') + slot
      load.disabled = !saved
    }
  }
  // Learner-authored observations live outside the generated frame and never award points.
  const reflection = document.createElement('details')
  const note = document.createElement('textarea')
  const saveNote = button('保存观察')
  const verify = button('请搭子验证')
  const noteStatus = document.createElement('span')
  if (experiment && document.documentElement.dataset.platform !== 'web') {
    const summary = document.createElement('summary')
    summary.textContent = '记录实验观察'
    reflection.hidden = true
    note.maxLength = 300
    note.rows = 2
    note.setAttribute('aria-label','实验观察')
    note.placeholder = '改变了什么？观察到什么变化？为什么？'
    note.style.cssText = 'display:block;width:100%;font:inherit;margin:8px 0;padding:8px;border-radius:10px;border:1px solid #d5dad6'
    noteStatus.setAttribute('role','status')
    verify.hidden = !continueLesson
    reflection.append(summary,note,saveNote,verify,noteStatus)
    actions.after(reflection)
    note.oninput = () => { noteStatus.textContent = '' }
    const saveObservation = async (ask:boolean) => {
      const text = note.value.trim()
      if (!text) { note.focus(); return }
      saveNote.disabled = verify.disabled = true
      try {
        await flushActive?.()
        if (inFlight || unsaved) { noteStatus.textContent = '请等参数保存后重试'; return }
        const saved = await storage({type:'reflect', text})
        if (!saved?.reflection || !card.isConnected) return
        noteStatus.textContent = '已保存到学习成果'
        if (ask) continueLesson?.('刚才的实验「' + module.title + '」，我的观察是：' + text +
          '。操作记录：' + (saved.reflection.controls || '未记录参数') +
          '。请检查我的解释，用一个改变条件的问题验证我是否理解，先不要给答案。')
      } finally { saveNote.disabled = verify.disabled = false }
    }
    saveNote.onclick = () => void saveObservation(false)
    verify.onclick = () => void saveObservation(true)
  }
  let offering = false
  let token = 0
  let running = false
  let framed = false
  let ready = false
  let inFlight = false
  let queuedInput: UiInput | undefined
  let html = module.html
  let lastSignal = 0
  let sentAt = 0
  let saving = Promise.resolve()

  function storage(action: ActivityAction): Promise<ActivityRecord | undefined> {
    const reading = saving.then(async () => {
      const result = await api?.(session, module.id, action)
      if (!result?.ok) {
        if (card.isConnected) status.textContent = result?.error ?? '暂时无法保存交互记录。'
        return undefined
      }
      const move = result.move
      if (move && continueLesson) {
        const why = document.createElement('span')
        why.textContent = move.reason
        const go = button(move.label)
        go.title = move.request
        go.addEventListener('click', () => continueLesson(move.request))
        next.replaceChildren(why, go)
      } else if (action.type === 'start' && action.restart) next.replaceChildren()
      record = result.record
      paintRecord()
      return record
    })
    saving = reading.then(result => {
      if (action.type === 'save') unsaved = !result
    }, () => { if (action.type === 'save') unsaved = true })
    return reading.catch(() => {
      if (card.isConnected) status.textContent = '暂时无法保存交互记录。'
      return undefined
    })
  }

  function paintRecord(): void {
    if (!record) return
    paintSlots()
    reflection.hidden = !record.attempts
    if (!note.dataset.loaded) {
      note.dataset.loaded = '1'
      note.value = record.reflection?.text ?? ''
    }
    restart.hidden = record.attempts === 0 || Boolean(repair)
    launch.textContent = record.attempts ? '继续演示' : '运行演示'
    finish.hidden = !running || Boolean(module.assessment || module.questionCount || record.completedAt)
    if (record.completedAt) {
      if (output.dataset.completed !== record.completedAt) {
        output.dataset.completed = record.completedAt
        output.textContent = record.score === undefined ? '已记录完成情况。' : '首次有效成绩 ' + record.score + ' / 5'
        if (module.assessment && record.answers) {
          const details = document.createElement('details')
          const summary = document.createElement('summary')
          summary.textContent = '查看核验结果'
          const list = document.createElement('ul')
          module.assessment.forEach((item, index) => {
            const row = document.createElement('li')
            const correct = VOCABULARY[item.word]
            const selected = item.options[record?.answers?.[index] ?? -1]
            row.textContent = item.word + ' · ' + (selected === correct ? '答对' : '你选了 ' + selected) + ' · 释义 ' + correct
            list.append(row)
          })
          details.append(summary, list)
          output.append(details)
        }
      }
      review.hidden = true
    } else if (running && record.pendingAnswers && review.hidden) {
      paintReview(record.pendingAnswers)
    }
  }

  function flushState(): void {
    window.clearTimeout(stateTimer)
    stateTimer = undefined
    if (latestState !== undefined || pending.size) {
      const state = latestState ?? stateSent ?? record?.state ?? module.data
      stateSent = state
      latestState = undefined
      void storage({ type: 'save', state, samples: [...pending.values()] })
      pending.clear()
    }
  }

  function stop(): void {
    token += 1
    if (!running) return
    running = false
    paintSlots()
    worker?.terminate()
    worker = undefined
    frame?.dispose()
    frame = undefined
    observer?.disconnect()
    themeObserver?.disconnect()
    window.clearInterval(watchdog)
    window.clearTimeout(lifespan)
    launch.hidden = false
    launch.disabled = false
    close.hidden = true
    finish.hidden = true
    review.hidden = true
    ready = false
    framed = false
    inFlight = false
    queuedInput = undefined
    if (stopActive === stop) { stopActive = undefined; flushActive = undefined }
    flushState()
    void storage({ type: 'pause' })
  }

  function fail(message: string): void {
    stop()
    status.textContent = message
  }

  function send(input: UiInput): void {
    if (!running || !ready) return
    if (inFlight) {
      if (input.type !== 'input' || queuedInput?.type !== 'click') queuedInput = input
      return
    }
    if (!module.questionCount && !module.assessment) {
      const action = input.action
      const trace = pending.get(action)
      const prior = trace ?? record?.samples?.find(s => s.action === action)
      let sample: ControlTrace | undefined
      if (input.range && input.value && Number.isFinite(Number(input.value))) {
        const to = Number(input.value)
        const from = trace?.action === action ? trace.from : prior?.action === action ? prior.to : undefined
        sample = { action, from: from ?? input.initial ?? to, to }
      } else if (input.type === 'click') {
        sample = { action, clicks: 1 + (prior?.action === action ? prior.clicks ?? 0 : 0) }
      }
      if (sample) {
        pending.delete(action)
        pending.set(action, sample)
        stateTimer ??= window.setTimeout(flushState, 400)
      }
    }
    inFlight = true
    sentAt = performance.now()
    worker?.postMessage({ id: module.id, type: 'event', event: { action: input.action, type: input.type, value: input.value } })
  }

  function paintReview(candidate: number[]): void {
    if (!module.assessment) return
    const list = document.createElement('ul')
    module.assessment.forEach((item, i) => {
      const row = document.createElement('li')
      row.textContent = item.word + ' · ' + item.options[candidate[i]]
      list.append(row)
    })
    const label = document.createElement('p')
    label.textContent = '确认以下首次作答后，系统将独立评分。重新练习不会覆盖这次作答。'
    review.replaceChildren(label, list, submit)
    review.hidden = false
  }

  async function start(restarting: boolean, scrollIntoView = true, restore?: ExperimentSlot): Promise<void> {
    if (!api || (running && !restarting && !restore)) return
    stopActive?.()
    stopActive = stop
    flushActive = async () => {
      // Serialize a last slider update ahead of the follow-up chat IPC.
      for (let i = 0; i < 12 && inFlight; i++) await new Promise(resolve => setTimeout(resolve, 16))
      flushState()
      await saving
    }
    running = true
    const runId = ++token
    launch.disabled = true
    launch.hidden = true
    close.hidden = false
    review.hidden = true
    html = module.html
    status.textContent = '正在启动隔离演示…'
    const stillRunning = (): boolean => runId === token && running && card.isConnected
    observer = new MutationObserver(() => { if (!card.isConnected) stop() })
    observer.observe(document.body, { childList: true, subtree: true })
    const opened = await storage({ type: 'start', restart: restarting, restore })
    if (!stillRunning()) return
    if (!opened) {
      fail('无法开始这次练习，请重试。')
      return
    }
    stateSent = opened.state
    unsaved = false
    try {
      const { createActivityWorker } = await import('./worker-entry')
      if (!stillRunning()) return
      frame = openActivityFrame(module.id, module.title, send, () => {
        framed = true
        frame?.view(html, module.css)
        if (ready) status.textContent = ''
        if (scrollIntoView) preview.scrollIntoView({ block: 'nearest' })
      })
      preview.append(frame.element)
      themeObserver = new MutationObserver(() => { if (framed) frame?.view(html) })
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
      worker = createActivityWorker()
      lastSignal = performance.now()
      const startup = lastSignal
      worker.onmessage = ({ data }: MessageEvent): void => {
        if (!stillRunning() || data?.id !== module.id) return
        lastSignal = performance.now()
        if (data.type === 'error') {
          if (data.repair === 'browser-api') {
            repair = 'browser-api'
            fail('这张卡片使用了不受支持的浏览器接口。重新生成会尝试修正交互代码。')
            launch.hidden = true
            restart.hidden = true
            retry.textContent = '重新生成'
          } else {
            const message = typeof data.message === 'string' ? data.message.slice(0, 180) : ''
            fail('交互已停止。' + message + ' 可以重新开始或重新生成。')
          }
        } else if (data.type === 'ready') {
          ready = true
          paintSlots()
          if (framed) status.textContent = ''
        } else if (data.type === 'ack') {
          inFlight = false
          const waiting = queuedInput
          queuedInput = undefined
          if (waiting) send(waiting)
        } else if (data.type === 'update') {
          if (typeof data.html === 'string' && data.html.length <= UI_LIMITS.html) {
            html = data.html
            if (framed) frame?.view(html)
          }
          if (validState(data.state)) {
            latestState = data.state
            // A follow-up can be sent immediately after the score appears.
            if (module.questionCount && JSON.parse(data.state)?.submitted === true) flushState()
            else stateTimer ??= window.setTimeout(flushState, 900)
          }
          if (module.assessment && !record?.completedAt && !record?.pendingAnswers && !offering &&
              Array.isArray(data.answers) && data.answers.length === 5 &&
              data.answers.every((n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) < 4)) {
            offering = true
            void storage({ type: 'offer', answers: data.answers }).finally(() => { offering = false })
          }
        }
      }
      worker.onerror = () => { if (stillRunning()) fail('无法运行这个演示。可以重新开始或重新生成。') }
      worker.postMessage({ id: module.id, type: 'start', js: module.js, state: opened.state })
      watchdog = window.setInterval(() => {
        if (!stillRunning()) return
        const time = performance.now()
        if (((!framed || !ready) && time - startup > 6500) || (inFlight && time - sentAt > 4500)) {
          fail('交互运行超时，已停止。')
        } else if (time - lastSignal > 6500) fail('交互运行失去响应，已停止。')
      }, 1000)
      lifespan = window.setTimeout(() => { if (stillRunning()) fail('本次演示已暂停，可以继续。') }, 12 * 60 * 1000)
    } catch {
      if (stillRunning()) fail('隔离运行环境未能启动，请重试。')
    }
  }

  function complete(): void {
    submit.disabled = true
    finish.disabled = true
    flushState()
    void storage({ type: 'finish' }).finally(() => {
      submit.disabled = false
      finish.disabled = false
    })
  }

  restart.hidden = true
  close.hidden = true
  finish.hidden = true
  review.hidden = true
  launch.addEventListener('click', () => void start(false))
  restart.addEventListener('click', () => void start(true))
  close.addEventListener('click', () => { stop(); status.textContent = ''; launch.focus() })
  finish.addEventListener('click', complete)
  submit.addEventListener('click', complete)
  void storage({ type: 'read' })
  if (autoOpen) queueMicrotask(() => {
    if (card.isConnected) void start(false, false)
  })
  return card
}
