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
        <button type="button" class="acc-logout" data-acc-logout>注销</button>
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
            <span class="acc-item-title">学习者画像</span>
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
          <p>伴学会根据作答给出分步提示、换一种演示方式或补讲基础。提交题组后可按建议继续，也可以在学习者画像查看下一步。</p></details>` : ''}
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
      window.__toast?.('已注销')
    })

    panel.querySelectorAll<HTMLButtonElement>('[data-acc-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.accAct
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
