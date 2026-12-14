/** 首次连接和日常设置共用同一份表单，已存密钥始终只显示占位符。 */
import { showOnboarding } from './onboarding'

const STYLE_ID = 'settings-ui-style'

const CSS = `
.set-entry-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: #2f4d41;
  background: #edf3f0;
  transition: transform 160ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1)),
    background-color 160ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1));
}
.set-entry-btn:hover { background: #e1ece6; }
.set-entry-btn:active { transform: scale(0.96); }
.footer-pair { display: inline-flex; align-items: center; gap: 8px; flex: none; }
.set-entry-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #d70015;
  box-shadow: 0 0 0 2px rgba(215, 0, 21, 0.14);
}
.set-entry-dot[data-on] { background: #4f6e61; box-shadow: 0 0 0 2px rgba(79, 110, 97, 0.18); }
.set-entry-note {
  font-size: 11px;
  font-weight: 400;
  color: #78736c;
}

.set-mask {
  position: fixed;
  inset: 0;
  z-index: 95;
  display: grid;
  place-items: center;
  background: rgba(28, 25, 23, 0.22);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  opacity: 1;
  transition: opacity 180ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1));
}
@starting-style { .set-mask { opacity: 0; } }

.set-panel {
  box-sizing: border-box;
  width: min(500px, calc(100vw - 28px));
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 26px 28px 22px;
  border-radius: 22px;
  border: 1px solid #e8e5df;
  color: #1c1917;
  background: #ffffff;
  font-family: "Noto Sans SC", "Segoe UI Variable Display", "PingFang SC", "Microsoft YaHei UI", sans-serif;
  box-shadow: 0 22px 60px -12px rgba(28, 25, 23, 0.16), 0 4px 16px -4px rgba(28, 25, 23, 0.06);
  -webkit-app-region: no-drag;
  transform: scale(1);
  transition: transform 220ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1)),
    opacity 220ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1));
}
@starting-style { .set-panel { opacity: 0; transform: scale(0.96); } }

.set-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.set-head-l { min-width: 0; }
.set-title {
  display: block;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: #1c1917;
}
.set-sub {
  margin: 5px 0 0;
  font-size: 12px;
  color: #78736c;
  line-height: 1.5;
}
.set-close {
  width: 32px;
  height: 32px;
  flex: none;
  border: 0;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: #f5f3ee;
  color: #78736c;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.set-close:hover { background: #ebe8e1; color: #1c1917; }

.set-field { display: block; margin-bottom: 14px; }
.set-label {
  display: block;
  font-size: 12.5px;
  font-weight: 600;
  color: #57534e;
  margin-bottom: 6px;
}
.set-key-wrap { position: relative; display: flex; align-items: center; }
.set-input {
  width: 100%;
  box-sizing: border-box;
  height: 40px;
  padding: 0 14px;
  border: 1px solid #efece6;
  border-radius: 10px;
  font: inherit;
  font-size: 13.5px;
  color: #1c1917;
  background: #f6f4ef;
  box-shadow: none;
  outline: none;
  transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}
.set-key-wrap .set-input { padding-right: 76px; }
.set-input:hover { border-color: #dfdcd6; }
.set-input:focus {
  background: #ffffff;
  border-color: #2f4d41;
  box-shadow: 0 0 0 3px rgba(47, 77, 65, 0.12);
}
.set-input::placeholder { color: #9c968e; }
.set-key-badge {
  position: absolute;
  right: 10px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  background: #edf3f0;
  color: #2f4d41;
  pointer-events: none;
}
.set-key-badge[hidden] { display: none; }

.set-row { display: flex; gap: 8px; align-items: center; }
.set-row .set-input { flex: 1; min-width: 0; }
.set-pick-btn {
  flex: none;
  height: 40px;
  padding: 0 15px;
  border: 1px solid #dfdcd6;
  border-radius: 10px;
  background: #ffffff;
  color: #1c1917;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}
.set-pick-btn:hover { background: #f8f7f4; border-color: #cfcbc2; }

.set-status {
  min-height: 0;
  margin: 0;
  font-size: 12px;
  color: #78736c;
  line-height: 1.5;
}
.set-status:not(:empty) { margin: 4px 0 12px; }
.set-status[data-tone='ok'] { color: #2f4d41; font-weight: 500; }
.set-status[data-tone='err'] { color: #b42318; font-weight: 500; }

.set-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid #f1efe9;
}
.set-btn {
  height: 34px;
  padding: 0 14px;
  border: 1px solid #dfdcd6;
  border-radius: 999px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  color: #1c1917;
  background: #ffffff;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 120ms ease;
}
.set-btn:hover { background: #f8f7f4; border-color: #cfcbc2; }
.set-btn:active { transform: scale(0.97); }
.set-btn.ghost {
  border-color: transparent;
  background: transparent;
  color: #78736c;
  font-weight: 500;
  padding: 0 10px;
}
.set-btn.ghost:hover { background: #f5f3ee; color: #1c1917; border-color: transparent; }
.set-btn.ghost-danger:hover { background: #fef2f2; color: #b42318; border-color: transparent; }
.set-btn.primary {
  border-color: #2f4d41;
  color: #ffffff;
  background: #2f4d41;
  padding: 0 20px;
  font-weight: 700;
}
.set-btn.primary:hover { background: #243d33; border-color: #243d33; }
.set-btn:disabled { opacity: 0.5; cursor: default; }
.set-mask.ob-mask { z-index: 120; }
.set-intro { color: #2f4d41; font-size: 13px; font-weight: 650; margin-bottom: 7px; }
.set-actions [data-ob-skip] { margin-right: auto; }
.set-status, .set-sub { overflow-wrap: anywhere; }
@media (max-width: 480px), (max-height: 560px) {
  .set-panel { padding: 18px; border-radius: 18px; }
  .set-head, .set-field { margin-bottom: 12px; }
  .set-actions { gap: 5px; padding-top: 12px; margin-top: 12px; }
  .set-actions .set-btn { padding: 0 9px; }
}
`

interface SettingsInfo {
  baseUrl: string
  model: string
  hasKey: boolean
  source: 'env' | 'stored' | 'none'
  encryption: { available: boolean; backend: string }
}

function esc(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
}

function ensureStyle(): void {
  const existing = document.getElementById(STYLE_ID)
  if (existing) {
    existing.textContent = CSS
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
}

let mask: HTMLElement | null = null

export function closeSettings(): void {
  mask?.remove()
  mask = null
}

export async function openSettings(onFinish?: (connected: boolean) => void, onBack?: () => void): Promise<void> {
  if (onFinish && mask?.isConnected) return
  closeSettings()
  ensureStyle()

  const api = window.costudy
  if (!api?.settingsGet) {
    window.__toast?.('设置接口没接上')
    return
  }

  const info = (await api.settingsGet()) as SettingsInfo
  if (mask?.isConnected) return
  const isWeb = document.documentElement.dataset.platform === 'web'
  const subText = (source: SettingsInfo['source']) => {
    if (source === 'env') return '当前使用环境变量中的密钥（优先级最高），界面不会显示明文'
    if (source === 'stored') {
      return isWeb
        ? '当前使用浏览器内保存的密钥，连接时会发给下方 Base URL'
        : `当前使用系统加密保存的密钥（${info.encryption.backend}），界面不会显示明文`
    }
    return isWeb
      ? '尚未配置密钥，可使用允许浏览器访问的模型接口'
      : `尚未配置密钥，保存后将使用系统加密存储（${info.encryption.backend}）`
  }

  const wrap = document.createElement('div')
  wrap.className = onFinish ? 'set-mask ob-mask' : 'set-mask'
  wrap.innerHTML = `
    <div class="set-panel" role="dialog" aria-modal="true" aria-labelledby="set-title">
      <div class="set-head">
        <div class="set-head-l">
          ${onBack ? '<button class="set-btn ghost" type="button" data-welcome-back>‹　上一步</button>' : ''}
          <span id="set-title" class="set-title">${onFinish ? '连接你的模型' : '模型设置'}</span>
          <p class="set-sub" data-set-source>${esc(onFinish && !info.hasKey ? (isWeb ? '密钥保存在当前浏览器。' : '密钥将加密保存在本机。') + '测试连接时会将密钥发送至下方服务地址。' : subText(info.source))}</p>
        </div>
        <button class="set-close" type="button" data-set-close aria-label="关闭">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
        </button>
      </div>

      <label class="set-field">
        <span class="set-label" data-set-key-label>API Key</span>
        <div class="set-key-wrap">
          <input class="set-input" type="password" data-set-key
                 placeholder="${info.hasKey ? '••••••••••••' : 'sk-...'}" autocomplete="off" spellcheck="false" />
          <span class="set-key-badge" data-set-key-badge${info.hasKey ? '' : ' hidden'}>已配置</span>
        </div>
      </label>

      <label class="set-field">
        <span class="set-label">Base URL</span>
        <input class="set-input" data-set-base value="${esc(info.baseUrl)}" spellcheck="false" />
      </label>

      <label class="set-field">
        <span class="set-label" title="可手填，服务端改了 id 也不用等更新">模型</span>
        <input class="set-input" data-set-model list="set-model-list" spellcheck="false" />
        <datalist id="set-model-list">
          <option value="deepseek-flash"></option>
          <option value="deepseek-v4-pro"></option>
        </datalist>
      </label>

      ${isWeb || onFinish ? '' : `<div class="set-field">
        <span class="set-label" title="模型跑代码时，只有这个目录里的写入不需要确认">代码工作区</span>
        <div class="set-row">
          <input class="set-input" data-set-ws readonly title="用右边的按钮选择目录" />
          <button class="set-pick-btn" type="button" data-set-ws-pick>选择…</button>
        </div>
      </div>`}

      <div class="set-status" role="status" data-set-status></div>

      <div class="set-actions">
        ${onFinish ? '<button class="set-btn ghost" type="button" data-ob-skip>先跳过</button>' : `
          <button class="set-btn ghost" type="button" data-set-replay>重看引导</button>
          <button class="set-btn ghost ghost-danger" type="button" data-set-clear>清除密钥</button>`}
        <button class="set-btn" type="button" data-set-test>测试连接</button>
        <button class="set-btn primary" type="button" data-set-save>${onFinish ? '保存并继续' : '保存'}</button>
      </div>
    </div>
  `
  if (onBack) wrap.insertAdjacentHTML('beforeend','<footer aria-label="第 3 步，共 4 步"><i></i><i></i><i class="current"></i><i></i></footer>')
  document.body.appendChild(wrap)
  mask = wrap

  const keyInput = wrap.querySelector<HTMLInputElement>('[data-set-key]')!
  const keyBadge = wrap.querySelector<HTMLElement>('[data-set-key-badge]')
  const baseInput = wrap.querySelector<HTMLInputElement>('[data-set-base]')!
  const modelInput = wrap.querySelector<HTMLInputElement>('[data-set-model]')!
  const wsInput = wrap.querySelector<HTMLInputElement>('[data-set-ws]')
  const status = wrap.querySelector<HTMLElement>('[data-set-status]')!
  const source = wrap.querySelector<HTMLElement>('[data-set-source]')!
  modelInput.value = info.model

  const refreshKeyStatus = async (): Promise<void> => {
    const current = await api.settingsGet()
    source.textContent = subText(current.source)
    if (keyBadge) keyBadge.hidden = !current.hasKey
    keyInput.placeholder = current.hasKey ? '••••••••••••' : 'sk-...'
  }

  // 工作区：异步取，取不到就留空（不挡住面板打开）
  if (wsInput && api.workspaceGet) {
    void api
      .workspaceGet()
      .then((ws) => {
        wsInput.value = ws.root
        wsInput.title = ws.root === ws.fallback ? '默认位置：' + ws.fallback : ws.root
      })
      .catch(() => {
        wsInput.value = '（读不到）'
      })
    wrap.querySelector('[data-set-ws-pick]')?.addEventListener('click', () => {
      void (async () => {
        try {
          const res = await api.workspacePick?.()
          if (!res) return
          if (res.canceled) return
          wsInput.value = res.root
          say('工作区已改为：' + res.root, 'ok')
        } catch (err) {
          say('改工作区失败：' + (err instanceof Error ? err.message : String(err)), 'err')
        }
      })()
    })
  } else if (wsInput) {
    wsInput.value = '（接口不可用）'
  }

  const say = (text: string, tone: 'ok' | 'err' | '' = ''): void => {
    status.textContent = text
    status.dataset['tone'] = tone
  }

  if (!isWeb && !info.encryption.available) {
    say('这台机器上系统加密不可用，将无法保存密钥', 'err')
  }

  let saving = false
  const dismiss = () => {
    if (saving || mask !== wrap) return
    closeSettings()
    onFinish?.(false)
  }
  wrap.querySelector('[data-welcome-back]')?.addEventListener('click', () => {
    if (saving || mask !== wrap) return
    closeSettings()
    onBack?.()
  })
  wrap.querySelector('[data-set-close]')?.addEventListener('click', dismiss)
  wrap.querySelector('[data-ob-skip]')?.addEventListener('click', dismiss)
  wrap.addEventListener('click', e => {
    if (!onFinish && e.target === wrap) dismiss()
  })
  wrap.addEventListener('keydown', e => {
    if (e.key === 'Escape') dismiss()
  })
  if (!info.hasKey) keyInput.focus()
  else if (onFinish) modelInput.focus()

  wrap.querySelector('[data-set-replay]')?.addEventListener('click', () => {
    closeSettings()
    showOnboarding(true)
  })

  wrap.querySelector('[data-set-clear]')?.addEventListener('click', () => {
    void (async () => {
      await api.settingsClear()
      keyInput.value = ''
      await refreshKeyStatus()
      say(isWeb ? '已清除此浏览器里保存的密钥。' : '已清除本机保存的密钥。', '')
    })()
  })

  const testButton = wrap.querySelector<HTMLButtonElement>('[data-set-test]')!
  const saveButton = wrap.querySelector<HTMLButtonElement>('[data-set-save]')!
  const controls = wrap.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
    'input, [data-set-save], [data-set-test], [data-set-clear], [data-set-replay]')
  const connect = async (persist: boolean) => {
    if (testButton.disabled) return
    const key = keyInput.value.trim()
    if (onFinish && !key && !info.hasKey) {
      say('请填写 API Key，或选择「先跳过」。', 'err')
      keyInput.focus()
      return
    }
    const patch = {
      ...(key ? { apiKey: key } : {}),
      baseUrl: baseInput.value.trim(),
      model: modelInput.value.trim() || info.model,
    }
    controls.forEach(control => { control.disabled = true })
    try {
      // 首启先验证当前表单。测试期间仍可跳过，关闭后不再写入配置。
      if (!persist || onFinish) {
        say('正在连接…')
        const test = await api.settingsTest(patch)
        if (mask !== wrap) return
        if (!test.ok) {
          say(test.error ?? '连接失败，请检查模型设置。', 'err')
          return
        }
        if (!persist) {
          say('连接正常 · ' + test.ms + 'ms · ' + test.client, 'ok')
          return
        }
      }
      saving = true
      say('正在保存…')
      const result = await api.settingsSave(patch)
      if (mask !== wrap) return
      if (!result.ok) {
        say(result.error ?? '保存失败，请重试。', 'err')
        return
      }
      keyInput.value = ''
      if (onFinish) {
        closeSettings()
        onFinish(true)
      } else {
        await refreshKeyStatus()
        say('已保存。可以点「测试连接」确认能否连接。', 'ok')
      }
    } catch {
      say(saving ? '暂时无法保存设置，请重试。' : '暂时无法连接模型，请重试。', 'err')
    } finally {
      saving = false
      controls.forEach(control => { control.disabled = false })
    }
  }
  testButton.addEventListener('click', () => void connect(false))
  saveButton.addEventListener('click', () => void connect(true))
}

/**
 * 入口按钮：放在 Studio 预览栏底部的「去学习 →」右边。
 *
 * 为什么不做成角落里的齿轮：齿轮太隐蔽，用户根本不知道有设置。
 * 这里明确写「API Key」，并用一个红/绿点表示"配没配"，
 * 让人一眼看见、一眼知道状态。
 *
 * 变体重建 DOM 会把它冲掉，所以用 MutationObserver 补挂。
 */
export function installSettingsEntry(): void {
  ensureStyle()

  const paint = (): void => {
    const foot = document.querySelector<HTMLElement>('.v-studio .rail-foot')
    if (!foot) return
    if (foot.querySelector('.set-entry-btn')) return

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'set-entry-btn'
    btn.dataset.apiEntry = ''
    btn.title = '配置模型 API Key'
    btn.innerHTML = '<span class="set-entry-dot"></span>API Key'

    btn.addEventListener('click', () => void openSettings())
    const prof = foot.querySelector('[data-profile]')
    if (prof) foot.insertBefore(btn, prof)
    else foot.appendChild(btn)

    // 顺手把状态点刷成真实的"配没配"
    void (async () => {
      const info = await window.costudy?.settingsGet?.()
      const dot = btn.querySelector<HTMLElement>('.set-entry-dot')
      if (dot) dot.toggleAttribute('data-on', Boolean(info?.hasKey))
      btn.title = info?.hasKey ? 'API Key 已配置，点这里修改' : '还没有配置 API Key，点这里设置'
    })()
  }

  window.setTimeout(() => {
    paint()
    const observer = new MutationObserver(() => paint())
    observer.observe(document.body, { childList: true, subtree: true })
  }, 350)
}
