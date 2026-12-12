/**
 * P0：模式选择页（把 10 个按钮收成 1 个入口）。
 *
 * 在角色工坊右上角提供「＋ 新建角色」入口，打开简洁的双卡片选择弹层：
 *   1. 自己调参数（就地弹出分步向导）
 *   2. 让 AI 写（打开 M3 对话起草）
 */
import { openTemplateForm } from './template-ui'
import { openM3Chat } from './m3-ui'

const STYLE_ID = 'mode-home-style'

const CSS = `
/* footer 只留：保存 / 去学习 / API Key / ＋新建角色 */
.v-studio .footer-bar .pf-entry,
.v-studio .footer-bar .pol-entry,
.v-studio .footer-bar [data-ai] { display: none !important; }

.mh-entry {
  display: inline-flex; align-items: center; gap: 6px;
  height: 36px; padding: 0 16px; border: 0; border-radius: 999px;
  cursor: pointer; font: inherit; font-size: 14px; font-weight: 600;
  color: #ffffff; background: #2f4d41;
  box-shadow: 0 1px 3px rgba(28, 25, 23, 0.12);
  -webkit-app-region: no-drag;
  transition: background-color 150ms ease, transform 160ms var(--ease-out, cubic-bezier(0.23,1,0.32,1));
}
.mh-entry:hover { background: #243d33; }
.mh-entry:active { transform: scale(0.96); }
.v-studio.studio-editor .rail .mh-entry-top {
  order: 9;
  margin-left: auto;
}

.mh-mask {
  position: fixed; inset: 0; z-index: 119; display: grid; place-items: center;
  padding: 20px;
  background: rgba(28, 25, 23, 0.24);
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
}
.mh-panel {
  width: min(620px, calc(100vw - 44px));
  padding: 24px 26px 26px;
  border-radius: 22px;
  color: #1c1917;
  background: #ffffff;
  border: 1px solid #e8e5df;
  box-shadow: 0 28px 72px rgba(28, 25, 23, 0.14);
  -webkit-app-region: no-drag;
}
.mh-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 14px;
  margin-bottom: 18px;
}
.mh-title { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; color: #1c1917; margin: 0; }
.mh-sub { margin: 5px 0 0; font-size: 13.5px; line-height: 1.55; color: #78736c; }
.mh-close {
  width: 34px; height: 34px; flex: none; border-radius: 999px;
  border: 1px solid #e8e5df; background: #faf9f6; color: #57534e;
  cursor: pointer; font-size: 16px; line-height: 1;
  display: grid; place-items: center;
  transition: background-color 140ms ease, color 140ms ease;
}
.mh-close:hover { background: #f0ede8; color: #1c1917; }

.mh-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.mh-card {
  text-align: left; cursor: pointer; font: inherit;
  padding: 20px 20px 18px; border-radius: 16px; color: #1c1917;
  background: #faf9f6;
  border: 1px solid #ece8e0;
  display: flex; flex-direction: column; gap: 10px;
  min-height: 174px;
  transition: transform 160ms ease, background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease;
}
.mh-card:hover {
  background: #f4f8f6;
  border-color: #2f4d41;
  box-shadow: 0 10px 26px rgba(47, 77, 65, 0.08);
  transform: translateY(-2px);
}
.mh-card:active { transform: translateY(0) scale(0.99); }
.mh-card-icon {
  width: 38px; height: 38px; border-radius: 12px;
  display: grid; place-items: center; flex: none;
}
.mh-card-icon.pine { background: #e8f0ec; color: #2f4d41; }
.mh-card-icon.blush { background: #f6ecea; color: #8e6a72; }
.mh-card-name { display: block; font-size: 16px; font-weight: 800; color: #1c1917; letter-spacing: -0.01em; }
.mh-card-desc { display: block; font-size: 13.5px; line-height: 1.6; color: #6e6a64; flex: 1; }
.mh-card-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  margin-top: 4px; padding-top: 10px; border-top: 1px solid #efede8;
}
.mh-card-tag {
  display: inline-flex; align-items: center; padding: 3px 10px; border-radius: 999px;
  font-size: 12px; font-weight: 600;
  color: #2f4d41; background: #e8f0ec;
}
.mh-card-tag.warm { color: #7c5840; background: #f3eae0; }
.mh-card-arrow { font-size: 15px; font-weight: 700; color: #2f4d41; opacity: 0.72; transition: transform 160ms ease, opacity 160ms ease; }
.mh-card:hover .mh-card-arrow { transform: translateX(3px); opacity: 1; }
@media (max-width: 560px) { .mh-grid { grid-template-columns: 1fr; } }

/* 「自己调参数」：把新手引导那套分步界面直接开在当前界面上，不切变体。 */
.mh-wizard {
  position: relative;
  width: min(1020px, calc(100vw - 64px));
  max-height: calc(100vh - 64px);
  overflow: auto;
  padding: 28px 30px 24px;
  background: #ffffff;
  border: 1px solid #e6e2da;
  border-radius: 26px;
  box-shadow: 0 28px 72px rgba(28, 27, 25, 0.18);
}
.mh-wizard > .mh-close {
  position: absolute;
  top: 20px;
  right: 20px;
  z-index: 6;
}
.mh-wizard .nav { display: none; }
.mh-wizard .v-wiz {
  padding: 0;
  grid-template-columns: 236px minmax(0, 1fr);
  gap: 26px;
}
.mh-wizard .v-wiz .steps { position: static; }
`

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.dataset.harness = 'persistent'
  el.textContent = CSS
  document.head.appendChild(el)
}

function clickHidden(text: string): boolean {
  const footer = document.querySelector<HTMLElement>('.v-studio .footer-bar')
  if (!footer) return false
  const btn = Array.from(footer.querySelectorAll<HTMLElement>('button')).find(
    (b) => (b.textContent ?? '').trim() === text,
  )
  if (!btn) return false
  btn.click()
  return true
}

interface ModeSpec {
  name: string
  desc: string
  tag: string
  tone: 'pine' | 'blush'
  warmTag?: boolean
  icon: string
  action: () => void
}

/** 把「新手引导」那套分步界面当作对话框开在当前界面上。 */
async function openWizardPanel(): Promise<void> {
  ensureStyle()
  const mask = document.createElement('div')
  mask.className = 'mh-mask'
  const panel = document.createElement('div')
  panel.className = 'mh-panel mh-wizard'
  panel.innerHTML =
    '<button class="mh-close" data-wz-close aria-label="关闭">✕</button>' + '<div data-wz-host></div>'
  mask.appendChild(panel)
  document.body.appendChild(mask)

  const host = panel.querySelector<HTMLElement>('[data-wz-host]')
  if (!host) return

  let closed = false
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close()
  }
  const close = (): void => {
    if (closed) return
    closed = true
    window.removeEventListener('costudy:card-changed', close)
    document.removeEventListener('keydown', onKey)
    mask.remove()
  }

  panel.querySelector('[data-wz-close]')?.addEventListener('click', close)
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
  document.addEventListener('keydown', onKey)
  window.addEventListener('costudy:card-changed', close)

  const { mount } = await import('./app/wizard.js')
  mount(host)
}

function modes(): ModeSpec[] {
  return [
    {
      name: '自己调参数',
      desc: '12 维性格滑条与教学取向逐项微调，适合清楚自己想要什么风格的人。',
      tag: '不需要 API',
      tone: 'pine',
      icon:
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/>' +
        '<line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/>' +
        '<line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>' +
        '<line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>' +
        '</svg>',
      action: () => {
        void openWizardPanel()
      },
    },
    {
      name: '让 AI 写',
      desc: '一句话描述想要的角色，AI 自动生成完整角色卡与一段伴学试讲示例。',
      tag: '需要 API Key',
      tone: 'blush',
      warmTag: true,
      icon:
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7L12 3z"/>' +
        '<path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>' +
        '</svg>',
      action: () => openM3Chat({ create: true }),
    },
  ]
}

export function openModeHome(): void {
  ensureStyle()
  const mask = document.createElement('div')
  mask.className = 'mh-mask'
  mask.innerHTML =
    '<div class="mh-panel" role="dialog" aria-label="选择造角色方式">' +
    '<div class="mh-head">' +
    '<div><h2 class="mh-title">怎么造这个角色？</h2>' +
    '<p class="mh-sub">两种方式随时可切换，创建的都会保存到角色工坊中继续微调。</p></div>' +
    '<button class="mh-close" data-mh-close aria-label="关闭">✕</button>' +
    '</div>' +
    '<div class="mh-grid" data-mh-grid></div>' +
    '<div style="display:flex;justify-content:center;gap:16px;margin-top:14px"><button class="btn" data-fill>填一张卡</button><button class="btn" data-profile>学情画像</button></div>' +
    '</div>'
  document.body.appendChild(mask)

  mask.querySelector('[data-fill]')?.addEventListener('click', () => { close(); void openTemplateForm({ create: true }) })
  mask.querySelector('[data-profile]')?.addEventListener('click', () => { close(); clickHidden('学情') })
  const grid = mask.querySelector<HTMLElement>('[data-mh-grid]')!
  for (const mode of modes()) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'mh-card'
    btn.innerHTML =
      '<span class="mh-card-icon ' + mode.tone + '">' + mode.icon + '</span>' +
      '<div><span class="mh-card-name">' + mode.name + '</span>' +
      '<span class="mh-card-desc">' + mode.desc + '</span></div>' +
      '<div class="mh-card-foot">' +
      '<span class="mh-card-tag' + (mode.warmTag ? ' warm' : '') + '">' + mode.tag + '</span>' +
      '<span class="mh-card-arrow">→</span>' +
      '</div>'
    btn.addEventListener('click', () => {
      close()
      mode.action()
    })
    grid.appendChild(btn)
  }

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close()
  }
  const close = (): void => {
    document.removeEventListener('keydown', onKey)
    mask.remove()
  }
  document.addEventListener('keydown', onKey)
  mask.querySelector('[data-mh-close]')?.addEventListener('click', close)
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
}

export function installModeHomeEntry(): void {
  ensureStyle()
  const paint = (): void => {
    const rail = document.querySelector<HTMLElement>('.v-studio.studio-editor .rail')
    if (rail && !rail.querySelector('.mh-entry-top')) {
      const topBtn = document.createElement('button')
      topBtn.type = 'button'
      topBtn.className = 'mh-entry mh-entry-top'
      topBtn.textContent = '＋ 新建角色'
      topBtn.title = '选择造角色方式：调参数 / 让 AI 写'
      topBtn.addEventListener('click', openModeHome)
      rail.appendChild(topBtn)
    }
    const footer = document.querySelector<HTMLElement>('.v-studio .footer-bar')
    if (!footer || footer.querySelector('.mh-entry')) return
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'mh-entry'
    btn.textContent = '＋ 新建角色'
    btn.title = '选择造角色方式：调参数 / 让 AI 写'
    btn.addEventListener('click', openModeHome)
    footer.prepend(btn)
  }
  window.setTimeout(() => {
    paint()
    new MutationObserver(() => paint()).observe(document.body, { childList: true, subtree: true })
  }, 120)
}
