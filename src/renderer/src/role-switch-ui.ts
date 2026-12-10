/**
 * 伴学角色切换选择弹窗与交接横幅样式。
 *
 * 切换角色时避免不同角色上下文串台：
 *   - 若当前角色已有对话，弹出轻量选择：
 *     1. 恢复目标角色上次对话（若目标有历史）
 *     2. 带着当前学习进度新开对话（提取中立客观摘要，剥离旧角色语气）
 *     3. 开启全新对话
 *   - 注册到 window.__costudySwitchRole 供角色工坊侧栏调用。
 */
import type { RoleSwitchInfo, RoleSwitchMode } from '../../shared/role-switch'

const ROLE_SWITCH_STYLE_ID = 'role-switch-style'

const ROLE_SWITCH_CSS = `
.rs-mask {
  position: fixed; inset: 0; z-index: 145;
  display: grid; place-items: center; padding: 20px;
  background: rgba(28, 27, 25, 0.28);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  -webkit-app-region: no-drag;
}
.rs-panel {
  width: min(448px, calc(100vw - 40px));
  background: #ffffff;
  border: 1px solid #e6e2da;
  border-radius: 22px;
  padding: 22px 24px 20px;
  box-shadow: 0 24px 64px rgba(28, 27, 25, 0.16);
  color: #1f1e1b;
}
.rs-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  margin-bottom: 14px;
}
.rs-title { font-size: 17px; font-weight: 700; color: #1f1e1b; line-height: 1.35; }
.rs-sub { margin-top: 4px; font-size: 12.5px; color: #6e6a63; line-height: 1.55; }
.rs-close {
  flex: none; width: 30px; height: 30px; border: 0; border-radius: 999px;
  background: transparent; color: #6e6a63; cursor: pointer;
  display: grid; place-items: center; font-size: 15px;
}
.rs-close:hover { background: #f3f1ec; color: #1f1e1b; }
.rs-opts { display: flex; flex-direction: column; gap: 10px; }
.rs-opt {
  width: 100%; text-align: left; cursor: pointer;
  padding: 13px 15px; border-radius: 15px;
  border: 1px solid #e6e2da; background: #faf9f6;
  transition: border-color .15s ease, background-color .15s ease, transform .12s ease;
  font: inherit; color: inherit;
}
.rs-opt:hover { border-color: #2f4d41; background: #f3f7f5; transform: translateY(-1px); }
.rs-opt.is-primary { border-color: rgba(47, 77, 65, 0.35); background: #f4f8f6; }
.rs-opt-top { display: flex; align-items: center; gap: 8px; }
.rs-opt-title { font-size: 14px; font-weight: 600; color: #1f1e1b; }
.rs-opt-badge {
  font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 999px;
  background: #2f4d41; color: #ffffff;
}
.rs-opt-desc { margin-top: 4px; font-size: 12.5px; color: #66625b; line-height: 1.5; }
.rs-handoff-banner {
  margin: 0 auto 12px; padding: 10px 14px; border-radius: 14px;
  background: #f5f3ee; border: 1px solid #e6e2da;
  font-size: 12.5px; color: #54514b; max-width: 680px;
}
.rs-handoff-head { display: flex; align-items: center; gap: 8px; font-weight: 500; color: #2f4d41; }
.rs-handoff-dot { width: 7px; height: 7px; border-radius: 999px; background: #2f4d41; flex: none; }
.rs-handoff-details { margin-top: 6px; }
.rs-handoff-details summary { cursor: pointer; font-size: 12px; color: #6e6a63; user-select: none; }
.rs-handoff-body {
  margin-top: 6px; padding-top: 6px; border-top: 1px solid #e6e2da;
  white-space: pre-wrap; line-height: 1.55; color: #4a4741; font-size: 12px;
}
`

export function ensureRoleSwitchStyle(): void {
  if (document.getElementById(ROLE_SWITCH_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = ROLE_SWITCH_STYLE_ID
  style.dataset.harness = 'persistent'
  style.textContent = ROLE_SWITCH_CSS
  document.head.appendChild(style)
}

function escTxt(s: string): string {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  })[c] ?? c)
}

export function openRoleSwitchDialog(info: RoleSwitchInfo): Promise<RoleSwitchMode | null> {
  ensureRoleSwitchStyle()
  return new Promise((resolve) => {
    const targetName = info.targetCardName || '目标角色'
    const handoffDescription = document.documentElement.dataset.platform === 'web'
      ? '只交接当前课程、学习目标和已完成的问答轮数。'
      : '仅提取刚才的题目与卡点（剔除旧角色语气）。'
    const mask = document.createElement('div')
    mask.className = 'rs-mask'
    const options: Array<{
      mode: RoleSwitchMode
      primary: boolean
      badge: string
      title: string
      desc: string
    }> = info.targetHasHistory
      ? [
          {
            mode: 'resume',
            primary: true,
            badge: '推荐',
            title: '恢复「' + targetName + '」上次的对话',
            desc:
              '回到之前与「' +
              targetName +
              '」的 ' +
              (info.targetMessageCount ?? 0) +
              ' 条聊天记录，上下文互不串台。',
          },
          {
            mode: 'handoff',
            primary: false,
            badge: '',
            title: '带着当前学习进度新开对话',
            desc: handoffDescription,
          },
          {
            mode: 'fresh',
            primary: false,
            badge: '',
            title: '开启全新对话',
            desc: '不带入刚才的对话上下文，直接从头开始。',
          },
        ]
      : [
          {
            mode: 'handoff',
            primary: true,
            badge: '推荐',
            title: '接续当前学习进度',
            desc: handoffDescription,
          },
          {
            mode: 'fresh',
            primary: false,
            badge: '',
            title: '开启全新对话',
            desc: '不带入刚才的对话上下文，直接从头开始。',
          },
        ]

    mask.innerHTML = `
      <div class="rs-panel" role="dialog" aria-modal="true" aria-label="切换角色">
        <div class="rs-head">
          <div>
            <div class="rs-title">切换到「${escTxt(targetName)}」</div>
            <div class="rs-sub">不同角色的对话上下文相互独立，避免语气和人设串台。</div>
          </div>
          <button type="button" class="rs-close" data-rs-cancel aria-label="取消">✕</button>
        </div>
        <div class="rs-opts">
          ${options
            .map(
              (o) => `
            <button type="button" class="rs-opt${o.primary ? ' is-primary' : ''}" data-rs-mode="${o.mode}">
              <div class="rs-opt-top">
                <span class="rs-opt-title">${escTxt(o.title)}</span>
                ${o.badge ? `<span class="rs-opt-badge">${o.badge}</span>` : ''}
              </div>
              <div class="rs-opt-desc">${escTxt(o.desc)}</div>
            </button>
          `,
            )
            .join('')}
        </div>
      </div>`

    let done = false
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') finish(null)
    }
    const finish = (choice: RoleSwitchMode | null): void => {
      if (done) return
      done = true
      document.removeEventListener('keydown', onKey)
      mask.remove()
      resolve(choice)
    }
    document.addEventListener('keydown', onKey)
    mask.addEventListener('click', (ev) => {
      if (ev.target === mask) finish(null)
    })
    mask.querySelector('[data-rs-cancel]')?.addEventListener('click', () => finish(null))
    mask.querySelectorAll<HTMLButtonElement>('[data-rs-mode]').forEach((btn) => {
      btn.addEventListener('click', () => finish((btn.dataset.rsMode as RoleSwitchMode) || 'fresh'))
    })
    document.body.appendChild(mask)
  })
}

export async function switchRoleWithChoice(targetCardId: string): Promise<boolean> {
  const api = window.costudy
  if (!api?.cards) return false
  if ((await window.__costudyFlushCardAutoSave?.()) === false) {
    window.__toast?.('请先保存当前角色的修改。')
    return false
  }
  if (!api.sessionRoleSwitchInfo || !api.sessionSwitchRole) {
    if (!(await api.cards.setActive(targetCardId))) return false
    window.__costudyResetCompanionView?.()
    window.dispatchEvent(new CustomEvent('costudy:card-changed'))
    window.dispatchEvent(new Event('costudy:session-updated'))
    return true
  }
  const info = await api.sessionRoleSwitchInfo(targetCardId)
  if (!info?.ok) {
    window.__toast?.(info?.error || '切换角色失败')
    return false
  }
  if (info.same) return true
  let mode: RoleSwitchMode = info.targetHasHistory ? 'resume' : 'fresh'
  if (info.fromHasMessages) {
    const picked = await openRoleSwitchDialog(info)
    if (!picked) return false
    mode = picked
  }
  if (mode === 'handoff') window.__toast?.('正在整理学习进度并切换角色…')
  const res = await api.sessionSwitchRole({ targetCardId, mode })
  if (!res?.ok) {
    window.__toast?.(res?.error || '切换角色失败')
    return false
  }
  window.__costudyResetCompanionView?.()
  window.dispatchEvent(new CustomEvent('costudy:card-changed'))
  window.dispatchEvent(new Event('costudy:session-updated'))
  const targetName = info.targetCardName || '目标角色'
  if (mode === 'resume' && info.targetHasHistory) {
    window.__toast?.('已切回「' + targetName + '」并恢复上次对话')
  } else if (mode === 'handoff') {
    window.__toast?.('已切换为「' + targetName + '」，已接续学习进度')
  } else {
    window.__toast?.('已切换为「' + targetName + '」')
  }
  return true
}

export function installRoleSwitch(): void {
  let switching = false
  window.__costudySwitchRole = async (id) => {
    if (switching) return false
    switching = true
    try {
      return await switchRoleWithChoice(id)
    } catch {
      window.__toast?.('切换角色失败，请重试。')
      return false
    } finally {
      switching = false
    }
  }
}
