import { readUser, writeUser } from './account-ui'
import './onboarding.css'

const KEY = 'costudy.onboarding'
const stages = ['小学', '初中', '高中', '大学', '成人自学', '不限']

export function showOnboarding(force = false): void {
  const api = window.costudy
  if (!api || document.querySelector('.set-mask,.welcome-flow')) return
  try { if (!force && localStorage.getItem(KEY) === 'done') return } catch { /* session only */ }
  const root = document.createElement('section')
  root.className = 'welcome-flow'
  root.setAttribute('role','dialog')
  root.setAttribute('aria-modal','true')
  root.setAttribute('aria-labelledby','welcome-title')
  document.body.append(root)
  const page = document.createElement('div')
  root.innerHTML = '<nav><button data-back>‹　上一步</button><button data-ob-skip>跳过</button></nav>'
  root.append(page)
  const back = root.querySelector<HTMLButtonElement>('[data-back]')!
  const skip = root.querySelector<HTMLButtonElement>('[data-ob-skip]')!
  const account = readUser()
  let nickname = account?.name ?? ''
  let stage = ''
  let brief = ''
  let epoch = 0
  let saving = false
  let step = 0
  const focus = (target: HTMLElement) => requestAnimationFrame(() => {
    if (target.isConnected && !root.hidden) target.focus({ preventScroll:true })
  })
  function finish() {
    if (saving) return
    epoch++
    root.remove()
    try { localStorage.setItem(KEY,'done') } catch { /* session only */ }
    window.dispatchEvent(new CustomEvent('costudy:card-changed'))
  }
  skip.onclick = finish
  root.onkeydown = event => {
    if (event.key === 'Escape') finish()
    if (event.key !== 'Tab') return
    const items = [...root.querySelectorAll<HTMLElement>('button:enabled,input:enabled,textarea:enabled')].filter(e => e.offsetWidth)
    const first = items[0], last = items.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
  function paint(index: number, markup: string) {
    step = index
    epoch++
    skip.setAttribute('data-ob-skip','')
    root.hidden = false
    back.hidden = index === 0
    skip.textContent = index === 3 ? '稍后创建' : '跳过'
    page.innerHTML = '<main class="welcome-step">' + markup + '</main><footer aria-label="第 ' + (index+1) + ' 步，共 4 步">' +
      [0,1,2,3].map((_,i) => i === index ? '<i class="current"></i>' : '<i></i>').join('') + '</footer>'
    root.scrollTop = 0
  }
  function welcome() {
    paint(0,`
      <h1 id="welcome-title" class="welcome-wordmark">CoStudy</h1>
      <p class="welcome-line">你的专属学习搭子</p>
      <button class="welcome-primary" data-welcome-start>开始　→</button>`)
    focus(page.querySelector('button')!)
  }
  function identity() {
    paint(1,`
      <h1 id="welcome-title">怎么称呼你？</h1>
      <form>
        <input aria-label="昵称" maxlength="20" autocomplete="off" placeholder="同学" data-welcome-name>
        <fieldset><legend>学习阶段</legend><div class="welcome-stages">${stages.map(s => '<button type="button" aria-pressed="'+(s === stage)+'">'+s+'</button>').join('')}</div></fieldset>
        <button class="welcome-primary" type="submit">继续　→</button>
      </form>`)
    const name = page.querySelector('input')!
    name.value = nickname
    name.oninput = () => { nickname = name.value }
    focus(name)
    const choices = page.querySelectorAll<HTMLButtonElement>('fieldset button')
    choices.forEach(btn => btn.onclick = () => {
      stage = stage === btn.textContent ? '' : btn.textContent!
      choices.forEach(b => b.setAttribute('aria-pressed', String(b.textContent === stage)))
    })
    page.querySelector('form')!.onsubmit = async event => {
      event.preventDefault()
      nickname = name.value.trim()
      if (nickname && readUser()?.name !== nickname) writeUser({name:nickname,at:Date.now()})
      if (stage && !force) {
        try {
          const updated = await api!.learnTopicSet({stage})
          window.dispatchEvent(new CustomEvent('costudy:topic-changed', {detail:updated}))
        } catch { window.__toast?.('学习阶段暂时未保存') }
      }
      if (root.isConnected && step === 1) await connect()
    }
  }
  async function connect() {
    const id = ++epoch
    step = 2
    skip.removeAttribute('data-ob-skip')
    root.hidden = true
    try {
      const { openSettings } = await import('./settings-ui')
      if (id !== epoch) return
      await openSettings(ok => ok ? customize() : finish(), identity)
    } catch {
      if (id === epoch) { identity(); window.__toast?.('暂时无法打开模型设置，请重试。') }
    }
  }
  function customize() {
    paint(3,`
      <h1 id="welcome-title">创造你的学习搭子</h1>
      <textarea data-welcome-brief rows="3" maxlength="800" aria-label="描述你的学习搭子" placeholder="比如，一位爱用生活中的例子讲物理的老师。答错时，先问我怎么想的。"></textarea>
      <div class="welcome-draft" hidden>
        <input aria-label="角色名" maxlength="24" placeholder="角色名">
        <small></small><p></p>
      </div>
      <div role="status"></div>
      <div class="welcome-buttons"><button data-redraft hidden>重新生成</button><button class="welcome-primary" data-generate>生成预览</button></div>`)
    const field = page.querySelector('textarea')!
    field.value = brief
    focus(field)
    const preview = page.querySelector<HTMLElement>('.welcome-draft')!
    const name = preview.querySelector('input')!
    const status = page.querySelector<HTMLElement>('[role=status]')!
    const submit = page.querySelector<HTMLButtonElement>('[data-generate]')!
    const redo = page.querySelector<HTMLButtonElement>('[data-redraft]')!
    let result: Awaited<ReturnType<NonNullable<Window['costudy']>['cardChatDraft']>> | undefined
    field.oninput = () => {
      brief = field.value
      result = undefined
      preview.hidden = redo.hidden = true
      status.textContent = ''
      submit.textContent = '生成预览'
    }
    const run = async (regenerate = false) => {
      if (submit.disabled) return
      if (!brief.trim()) { status.textContent = '写下你希望搭子怎么陪你学。'; field.focus(); return }
      const id = epoch
      const draft = regenerate ? undefined : result?.draft
      if (draft && !name.value.trim()) { name.focus(); status.textContent = '给搭子取个名字'; return }
      saving = !!draft
      back.disabled = skip.disabled = saving
      submit.disabled = redo.disabled = field.disabled = name.disabled = true
      status.textContent = draft ? '正在保存…' : '正在准备角色和讲解示例…'
      try {
        if (!draft) {
          const response = await api!.cardChatDraft({ brief:brief.trim(), create:true, stage,
            context: nickname ? '请称呼学习者为「' + nickname + '」。' : '' })
          if (id !== epoch) return
          if (!response.ok || !response.draft) { status.textContent = response.error || '生成失败，请重试。'; return }
          result = response
          name.value = String(response.draft.name || '').slice(0,24)
          preview.querySelector('small')!.textContent = response.question || '讲解示例'
          preview.querySelector('p')!.textContent = String(response.sample || response.draft.firstMes || response.draft.personality || '')
          preview.hidden = redo.hidden = false
          status.textContent = ''
          submit.textContent = '保存并进入 CoStudy'
          focus(submit)
        } else {
          const applied = await api!.cardChatApply({draft, draftId:result?.draftId, name:name.value.trim(),create:true,stage,address:nickname || '同学'})
          if (!applied.ok) { status.textContent = applied.error || '保存失败，请重试。'; return }
          saving = false
          finish()
          window.__costudySetActive?.(3, {animate:false})
        }
      } catch { if (id === epoch) status.textContent = draft ? '保存失败，请重试。' : '生成失败，请检查模型连接后重试。' }
      finally {
        if (id === epoch) {
          saving = false
          back.disabled = skip.disabled = submit.disabled = redo.disabled = field.disabled = name.disabled = false
        }
      }
    }
    submit.onclick = () => void run()
    redo.onclick = () => void run(true)
  }
  root.addEventListener('click', event => {
    if ((event.target as HTMLElement).closest('[data-welcome-start]')) identity()
  })
  back.onclick = () => { if (step === 1) welcome(); else if (step === 3) void connect() }
  welcome()
}
