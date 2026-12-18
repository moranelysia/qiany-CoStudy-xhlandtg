import { openStudyPlanDialog } from './study-plan/dialog'
import { openSettings } from './settings-ui'
import { openOverview } from './overview'
import { openModelsPanel } from './models-ui'
import { openVoiceSettings } from './voice-ui'
import { openMemoryLibrary } from './memory-ui'
import { fmtCny, openBillingModal } from './billing-ui'

interface LocalAccount {
  name: string
  at: number
}

const STORE_KEY = 'costudy.account.v1'

export function readUser(): LocalAccount | null {
  try {
    const raw = window.localStorage.getItem(STORE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LocalAccount>
    return parsed && typeof parsed.name === 'string' && parsed.name.trim()
      ? { name: parsed.name.trim(), at: Number(parsed.at) || Date.now() }
      : null
  } catch {
    return null
  }
}

export function writeUser(user: LocalAccount | null): void {
  try {
    if (user) window.localStorage.setItem(STORE_KEY, JSON.stringify(user))
    else window.localStorage.removeItem(STORE_KEY)
  } catch {
    /* ignore storage failures */
  }
  const nick = user?.name?.trim() || '同学'
  document.querySelectorAll('[data-hm-title]').forEach((el) => {
    el.textContent = `欢迎回来，${nick}，今天也一起进步`
  })
  window.dispatchEvent(new CustomEvent('costudy:account-changed', { detail: user }))
}

function esc(value: string): string {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  })[ch] ?? ch)
}

/**
 * 全局左上角「登录」入口与账号/配置浮层（全四大模块常驻）。
 * 面板内置：本地账号登录、API Key、学习者画像、模型、语音。
 */
export function installAccountEntry(): void {
  if (document.querySelector('[data-acc-trigger]')) return

  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'acc-trigger'
  trigger.setAttribute('data-acc-trigger', '')
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-expanded', 'false')
  ;(document.querySelector('.app-titlebar') ?? document.body).prepend(trigger)

  let hasApiKey = false
  let billTotalText = '¥0.00'
  let mask: HTMLDivElement | null = null

  const renderTrigger = (): void => {
    const user = readUser()
    const avatarHtml = user
      ? `<span class="acc-avatar is-in">${esc(user.name.slice(0, 1).toUpperCase())}</span>`
      : '<span class="acc-avatar"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></span>'
    const label = user ? esc(user.name) : '设置'
    trigger.innerHTML = `${avatarHtml}<span class="acc-trigger-label">${label}</span><span class="acc-trigger-dot${hasApiKey ? ' is-on' : ''}"></span>`
  }

  const syncKeyStatus = async (): Promise<void> => {
    try {
      const info = await window.costudy?.settingsGet?.()
      hasApiKey = Boolean(info?.hasKey)
    } catch {
      hasApiKey = false
    }
    try {
      const b = await window.costudy?.billingSummary?.()
      if (b && typeof b.totalCostCny === 'number') billTotalText = fmtCny(b.totalCostCny)
    } catch {
      /* ignore */
    }
    renderTrigger()
    const dot = mask?.querySelector<HTMLElement>('[data-acc-api-dot]')
    const stateText = mask?.querySelector<HTMLElement>('[data-acc-api-state]')
    const billBadge = mask?.querySelector<HTMLElement>('[data-acc-bill-state]')
    if (dot) dot.classList.toggle('is-on', hasApiKey)
    if (stateText) stateText.textContent = hasApiKey ? '已配置' : '未配置'
    if (billBadge) billBadge.textContent = billTotalText
  }

  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') closeMenu()
  }

  const closeMenu = (): void => {
    if (!mask) return
    mask.remove()
    mask = null
    trigger.setAttribute('aria-expanded', 'false')
    document.removeEventListener('keydown', onKey)
  }

  const showPrivacy = (): void => {
    const panel = mask?.querySelector<HTMLElement>('.acc-panel')
    if (!panel) return
    const row = (action: string, label: string, verb: string) =>
      `<button type="button" class="acc-item" data-local="${action}"><span class="acc-item-body acc-item-title">${label}</span><span class="acc-item-desc">${verb} →</span></button>`
    panel.innerHTML = `
      <div class="acc-auth">
        <div class="acc-user-row">
          <button class="acc-logout" type="button" data-local="back">← 返回</button>
          <strong>数据与隐私</strong>
        </div>
        <p class="acc-item-desc">本机昵称共用学习数据，退出登录不会删除记录。</p>
      </div>
      <div class="acc-list">
        ${row('chat', '聊天记录', '管理')}
        ${row('profile', '学习记录', '查看成果')}
        ${row('plans', '教材与学习方案', '管理')}
        ${row('memory', '长期记忆', '管理')}
        ${row('notes', '学习笔记', '打开目录')}
        ${row('data', '本机数据', '打开目录')}
      </div>
      <p class="acc-item-desc">使用 AI 时，消息、所选附件和相关教材片段、记忆及学习记录可能发送至当前模型服务。云端语音功能会发送音频或朗读文本。</p>
      <button type="button" class="acc-logout acc-clear-data" data-local="clear">清除本机学习数据</button>
      <div hidden data-clear-scope>
        <div hidden data-chat-scope>
          <button type="button" class="acc-logout" data-local="folder">打开聊天目录</button>
          <p class="acc-item-desc">清除全部聊天、输入草稿、待发送消息、图片、图表及交互状态。学习成果、方案和长期记忆中仍可能保留对话摘录。</p>
        </div>
        <p class="acc-item-desc" data-all-scope>将清除所有对话、输入草稿、待发送消息、图片和图表、学情、练习、方案、教材摘录及长期记忆。保留原始教材、笔记、角色、账单和设置。</p>
        <button class="acc-logout" data-local="cancel" type="button">取消</button>
        <button class="acc-logout acc-clear-data" data-local="confirm" type="button">继续清除</button>
      </div>`
    panel.scrollTop = 0
    const clear = panel.querySelector<HTMLButtonElement>('[data-local="clear"]')!
    let chatOnly = false
    const scope = panel.querySelector<HTMLElement>('[data-clear-scope]')!
    panel.querySelector<HTMLButtonElement>('[data-local="back"]')?.focus()
    panel.querySelectorAll<HTMLButtonElement>('[data-local]').forEach(btn => {
      btn.onclick = async () => {
        const action = btn.dataset.local
        if (action === 'back') {
          renderPanel()
          panel.querySelector<HTMLButtonElement>('[data-acc-act="privacy"]')?.focus()
        } else if (action === 'chat' || action === 'clear' || action === 'cancel') {
          chatOnly = action === 'chat'
          scope.querySelector<HTMLElement>('[data-chat-scope]')!.hidden = !chatOnly
          scope.querySelector<HTMLElement>('[data-all-scope]')!.hidden = chatOnly
          scope.querySelector<HTMLButtonElement>('[data-local="confirm"]')!.textContent = chatOnly ? '清除聊天记录' : '继续清除'
          clear.hidden = action !== 'cancel'
          scope.hidden = !clear.hidden
          const focus = clear.hidden ? scope.querySelector<HTMLButtonElement>('[data-local="cancel"]') : clear
          focus?.focus()
          if (clear.hidden) scope.scrollIntoView({ block: 'nearest' })
        } else if (action === 'confirm') {
          btn.disabled = true
          try {
            const error = await window.costudy!.privacyClear!(chatOnly ? 'chat' : 'all')
            if (error) window.__toast?.(error)
          } catch { window.__toast?.('清理未完成，请重试。') }
          finally { btn.disabled = false; showPrivacy() }
        } else if (action === 'folder' || action === 'data' || action === 'notes') {
          if (!await window.costudy?.privacyOpen?.(action === 'folder' ? 'chat' : action)) window.__toast?.('目录无法打开，请检查访问权限。')
        } else {
          closeMenu()
          if (action === 'plans') void openStudyPlanDialog()
          else if (action === 'profile') void openOverview()
          else if (action === 'memory') void openMemoryLibrary()
        }
      }
    })
  }

  const renderPanel = (): void => {
    if (!mask) return
    const user = readUser()
    const authHtml = user
      ? `
      <div class="acc-user-row">
        <span class="acc-user-avatar">${esc(user.name.slice(0, 1).toUpperCase())}</span>
        <div class="acc-user-meta">
          <div class="acc-user-name">${esc(user.name)}</div>
        </div>
        <button type="button" class="acc-logout" data-acc-logout>退出登录</button>
      </div>`
      : `
      <form class="acc-login-form" data-acc-form>
        <input class="acc-input" type="text" data-acc-name placeholder="请输入昵称" maxlength="24" autocomplete="off" />
        <button type="submit" class="acc-submit">保存</button>
      </form>`

    const panel = mask.querySelector<HTMLElement>('.acc-panel')
    if (!panel) return
    panel.innerHTML = `
      <div class="acc-auth">${authHtml}</div>
      <div class="acc-sec-label">账号与配置</div>
      <div class="acc-list">
        <button type="button" class="acc-item" data-acc-act="api">
          <span class="acc-item-ico"><span class="acc-api-dot${hasApiKey ? ' is-on' : ''}" data-acc-api-dot></span></span>
          <span class="acc-item-body">
            <span class="acc-item-title">API Key</span>
            <span class="acc-item-desc">配置模型接口密钥</span>
          </span>
          <span class="acc-item-badge" data-acc-api-state>${hasApiKey ? '已配置' : '未配置'}</span>
          <span class="acc-item-arr">→</span>
        </button>
        <button type="button" class="acc-item" data-acc-act="profile">
          <span class="acc-item-ico acc-ico-blue"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5.5" r="2.5"/><path d="M3 13c1-2.1 2.7-3 5-3s4 .9 5 3"/></svg></span>
          <span class="acc-item-body">
            <span class="acc-item-title">学习成果</span>
            <span class="acc-item-desc">查看学习进度、薄弱点与错题本</span>
          </span>
          <span class="acc-item-arr">→</span>
        </button>
        <button type="button" class="acc-item" data-acc-act="memory">
          <span class="acc-item-ico"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="8" cy="4.2" rx="4.8" ry="1.8"/><path d="M3.2 4.2v3.6c0 1 2.15 1.8 4.8 1.8s4.8-.8 4.8-1.8V4.2"/><path d="M3.2 7.8v3.6c0 1 2.15 1.8 4.8 1.8s4.8-.8 4.8-1.8V7.8"/></svg></span>
          <span class="acc-item-body">
            <span class="acc-item-title">记忆库</span>
            <span class="acc-item-desc">检索与管理长期记忆记录</span>
          </span>
          <span class="acc-item-arr">→</span>
        </button>
        ${window.costudy?.billingSummary ? `        <button type="button" class="acc-item" data-acc-act="billing">
          <span class="acc-item-ico"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 2.5h9.6v11l-1.6-1.1-1.6 1.1L8 12.4l-1.6 1.1-1.6-1.1-1.6 1.1v-11z"/><path d="M5.5 6h5M5.5 8.8h3.5"/></svg></span>
          <span class="acc-item-body">
            <span class="acc-item-title">账单</span>
            <span class="acc-item-desc">查看 API 用量与费用估算</span>
          </span>
          <span class="acc-item-badge" data-acc-bill-state>${esc(billTotalText)}</span>
          <span class="acc-item-arr">→</span>
        </button>` : ''}
        ${document.documentElement.dataset.platform === 'web' ? '' : '<button type="button" class="acc-item" data-acc-act="permissions"><span class="acc-item-ico" aria-hidden="true">⚙</span><span class="acc-item-body"><span class="acc-item-title">能力与权限</span></span><span class="acc-item-arr">→</span></button>'}
        ${window.costudy?.privacyClear ? '<button type="button" class="acc-item" data-acc-act="privacy"><span class="acc-item-ico" aria-hidden="true"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="7" width="10" height="7" rx="2"/><path d="M5 7V5a3 3 0 0 1 6 0v2M8 10v1"/></svg></span><span class="acc-item-body"><span class="acc-item-title">数据与隐私</span></span><span class="acc-item-arr">→</span></button>' : ''}
        <button type="button" class="acc-item" data-acc-act="models">
          <span class="acc-item-ico"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><path d="M6 6h4v4H6z"/></svg></span>
          <span class="acc-item-body">
            <span class="acc-item-title">模型</span>
            <span class="acc-item-desc">切换与管理多模型配置</span>
          </span>
          <span class="acc-item-arr">→</span>
        </button>
        <button type="button" class="acc-item" data-acc-act="voice">
          <span class="acc-item-ico"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5.8" y="2" width="4.4" height="7.2" rx="2.2"/><path d="M3.5 7.8a4.5 4.5 0 0 0 9 0M8 12.3V14.5"/></svg></span>
          <span class="acc-item-body">
            <span class="acc-item-title">语音</span>
            <span class="acc-item-desc">配置朗读（TTS）与语音输入</span>
          </span>
          <span class="acc-item-arr">→</span>
        </button>
        ${typeof __COSTUDY_VERSION__ === 'string' ? `<details class="acc-item-desc" style="padding:12px"><summary style="cursor:pointer">CoStudy v${__COSTUDY_VERSION__} · ${__COSTUDY_REVISION__} · 更新记录</summary>
          <p>伴学会根据作答给出分步提示、换一种演示方式或补讲基础。提交题组后可按建议继续，也可以在学习成果查看下一步。</p></details>` : ''}
      </div>`

    panel.querySelector<HTMLFormElement>('[data-acc-form]')?.addEventListener('submit', (ev) => {
      ev.preventDefault()
      const input = panel.querySelector<HTMLInputElement>('[data-acc-name]')
      const name = input?.value?.trim() ?? ''
      if (!name) {
        input?.focus()
        window.__toast?.('请输入昵称')
        return
      }
      writeUser({ name, at: Date.now() })
      renderTrigger()
      renderPanel()
      window.__toast?.('欢迎回来，' + name)
    })

    panel.querySelector('[data-acc-logout]')?.addEventListener('click', () => {
      writeUser(null)
      renderTrigger()
      renderPanel()
      window.__toast?.('已退出登录，学习记录保留在本机。')
    })

    panel.querySelectorAll<HTMLButtonElement>('[data-acc-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.accAct
        if (act === 'privacy') return showPrivacy()
        closeMenu()
        if (act === 'api') void openSettings()
        else if (act === 'profile') void openOverview()
        else if (act === 'memory') void openMemoryLibrary()
        else if (act === 'billing') void openBillingModal()
        else if (act === 'permissions') window.__costudySetActive?.(1)
        else if (act === 'models') void openModelsPanel()
        else if (act === 'voice') void openVoiceSettings()
      })
    })
  }

  const openMenu = (): void => {
    if (mask) {
      closeMenu()
      return
    }
    mask = document.createElement('div')
    mask.className = 'acc-mask'
    mask.innerHTML = '<div class="acc-panel" role="dialog" aria-label="账号与配置"></div>'
    mask.addEventListener('click', (ev) => {
      if (ev.target === mask) closeMenu()
    })
    document.body.appendChild(mask)
    trigger.setAttribute('aria-expanded', 'true')
    document.addEventListener('keydown', onKey)
    renderPanel()
    void syncKeyStatus()
  }

  window.addEventListener('costudy:account-changed', renderTrigger)
  trigger.addEventListener('click', openMenu)
  renderTrigger()
  void syncKeyStatus()
}
