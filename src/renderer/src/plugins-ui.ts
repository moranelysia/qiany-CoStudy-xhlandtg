/**
 * 插件页（灵动岛第二屏）。
 *
 * 原来是「新手引导」那一屏，现在换成插件列表：教法开关 + 能力插件，
 * 每一项都是可开关的。开关状态存主进程的 `记忆/plugins.json`。
 *
 * 为什么教法开关也放这儿：它们本质上就是"换一种教法"的插件，
 * 放同一栏才好讲"这个应用的能力都是可插拔的"。
 *
 * 【2026-11-02】页面顶部加权限模式条。原来"插件开着但跑不了代码"的死结在于：
 * 用户在**这一页**打开「代码执行」，却没有任何地方提示它还需要「工作模式」，
 * 而唯一的模式开关藏在伴学页右上角。现在开关就在能力列表上方，
 * 并且在聊天模式下给可执行插件挂一条「需切到工作模式」的提示。
 */
import { getMode, mountModeBar } from './mode-ui'
import { mountLabPreview } from './lab-preview-ui'
const STYLE_ID = 'plugins-ui-style'

const CSS = `
.pl-wrap { max-width: 720px; margin: 0 auto; padding: 8px 4px 40px; }
.pl-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 4px; }
.pl-title { font-size: 22px; font-weight: 700; letter-spacing: -.02em; }
.pl-sub { font-size: 12.5px; color: var(--label-2); margin: 0 0 18px; line-height: 1.7; }
.pl-group { margin-bottom: 22px; }
.pl-group-title { font-size: 11.5px; font-weight: 600; color: var(--label-2); letter-spacing: .06em; margin-bottom: 8px; }
.pl-row {
  display: flex; align-items: center; gap: 14px;
  padding: 13px 4px; border-top: .5px solid rgba(120,148,178,.2);
}
.pl-row:first-of-type { border-top: 0; }
.pl-main { flex: 1; min-width: 0; }
.pl-name { font-size: 14px; font-weight: 600; color: var(--ink, #10151c); }
.pl-desc { margin-top: 3px; font-size: 12px; color: var(--label-2); line-height: 1.5; }
.pl-badge {
  display: inline-block; margin-left: 6px; padding: 1px 7px; border-radius: 999px;
  font-size: 10.5px; font-weight: 600; vertical-align: 2px;
}
.pl-badge.read { color: #0a5cc4; background: rgba(10,132,255,.12); }
.pl-badge.write { color: #8a5a00; background: rgba(214,158,46,.16); }
.pl-badge.exec { color: #b42318; background: rgba(180,35,24,.12); }
.pl-badge.off { color: #6b7a8a; background: rgba(120,148,178,.16); }
.pl-badge.on { color: #0b7d5b; background: rgba(16,168,122,.14); }
.pl-badge.need { color: #8a5a00; background: rgba(214,158,46,.18); }
.pl-switch {
  flex: none; position: relative; width: 46px; height: 27px; border: 0; padding: 0;
  border-radius: 999px; cursor: pointer; background: rgba(120,148,178,.34);
  transition: background-color .18s ease;
}
.pl-switch::after {
  content: ''; position: absolute; top: 3px; left: 3px; width: 21px; height: 21px;
  border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(16,21,28,.28);
  transition: transform .18s ease;
}
.pl-switch[data-on] { background: #34c759; }
.pl-switch[data-on]::after { transform: translateX(19px); }
.pl-switch[disabled] { cursor: not-allowed; opacity: .45; }
.pl-try { flex: none; }
.lab-preview {
  box-sizing: border-box; width: min(860px, calc(100% - 28px)); max-height: calc(100% - 28px);
  padding: clamp(14px, 3vw, 28px); border: 1px solid #d7e1f0; border-radius: 24px;
  color: #172338; background: #f6f9fe; color-scheme: light; box-shadow: 0 24px 70px #14243c3d;
}
.lab-preview::backdrop { background: #13203a55; }
.lab-preview header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.lab-preview h2 { margin: 0; font-size: clamp(22px, 3vw, 28px); }
.lab-preview p { margin: 6px 0 0; color: #44546e; line-height: 1.55; }
.lab-preview button { appearance: none; cursor: pointer; padding: 7px 13px; border: 1px solid #cedaec; border-radius: 10px; background: white; color: #183353; font: inherit; }
.lab-preview [aria-pressed="true"] { background: #dceaff; border-color: #8bb6f6; color: #114993; font-weight: 650; }
.lab-switcher { display: flex; gap: 8px; flex-wrap: wrap; margin: 16px 0; }
.lab-controls { margin-bottom: 12px; line-height: 1.5; }
.lab-controls label { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 8px; font-weight: 600; }
.lab-controls output { min-width: 3ch; font-variant-numeric: tabular-nums; }
.lab-controls input { width: min(300px, 52vw); accent-color: #1664cc; }
.lab-controls select { font: inherit; max-width: 100%; padding: 4px 8px; }
.lab-preview img { width: 100%; height: auto; max-height: 52vh; object-fit: contain; border-radius: 12px; background: white; }
.lab-preview [data-lab-status] { min-height: 1.55em; margin-top: 10px; }
`

const LAB_DIALOG = [
  '<dialog class="lab-preview" aria-labelledby="lab-preview-title">',
  '<header><div><h2 id="lab-preview-title">物理实验</h2><p>用本地插件生成和校验图示，无需连接模型。</p></div>',
  '<form method="dialog"><button autofocus>关闭</button></form></header>',
  '<div class="lab-switcher" role="group" aria-label="实验类型">',
  '<button type="button" data-lab-kind="forces" aria-pressed="true">斜面受力</button>',
  '<button type="button" data-lab-kind="circuit" aria-pressed="false">伏安法测电阻</button></div>',
  '<div class="lab-controls" data-lab-forces><label>倾角 <input type="range" min="0" max="80" step="1" value="20"><output>20°</output></label><p>质量 2 kg，摩擦系数 0.5。改变倾角，观察物块何时开始滑动。</p></div>',
  '<div class="lab-controls" data-lab-circuit hidden><label>电压表接法 <select>',
  '<option value="parallel">并联在待测电阻两端</option><option value="series">串联在干路中</option>',
  '</select></label><p>试着换一种接法，查看电路引擎给出的反馈。</p></div>',
  '<img hidden><p data-lab-status role="status"></p><button type="button" data-lab-retry hidden>重试</button>',
  '</dialog>',
].join('')

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const el = document.createElement('style')
  el.dataset.harness = 'persistent'
  el.id = STYLE_ID
  el.textContent = CSS
  document.head.appendChild(el)
}

interface PluginItem {
  id: string
  name: string
  desc: string
  kind: 'teaching' | 'capability'
  enabled: boolean
  permission: 'read' | 'write' | 'exec'
  status?: string
  installed?: boolean
}

const labels: Record<string, [string, string]> = {
  'mcp-jsxgraph': ['数学绘图', '绘制函数和几何图形'],
  'mcp-easy-english': ['英语练习', '核对拼写、句子和动词变化'],
  'mcp-open-lab': ['实验演示', '绘制电路、光路和受力图'],
  'mcp-yuancode': ['运行代码', '运行 JavaScript，查看实际输出'],
  socratic: ['启发式提问', '用问题引导你独立思考'],
  'diagnose-first': ['先了解基础', '根据已有知识调整讲解难度'],
  'review-prompt': ['主动复习', '适时回顾还没弄懂的内容'],
}
labels.diagnose = labels['diagnose-first']
labels.review = labels['review-prompt']

function esc(text: string): string {
  return String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
}

export function mountPlugins(stage: HTMLElement, teaching = false): void {
  ensureStyle()
  const web = document.documentElement.dataset.platform === 'web'
  const api = window.costudy as unknown as {
    pluginsGet?: () => Promise<PluginItem[]>
    pluginsSet?: (id: string, enabled: boolean) => Promise<PluginItem[]>
    labPreview?: NonNullable<typeof window.costudy>['labPreview']
  } | undefined
  const preview = web ? undefined : api?.labPreview

  stage.innerHTML = teaching
    ? '<details class="pl-teaching"><summary>通用教法 · 所有角色</summary><div data-pl-list></div></details>'
    : '<div class="app v-plugins" style="display:block"><div class="pl-wrap">' +
      '<div class="pl-head"><h1 class="pl-title">能力与权限</h1></div>' +
      '<div data-mode-slot></div><div data-pl-list></div>' +
      (preview ? LAB_DIALOG : '') + '</div></div>'

  const host = stage.querySelector<HTMLElement>('[data-pl-list]')
  if (!host) return
  const labDialog = stage.querySelector<HTMLDialogElement>('.lab-preview')
  const openLab = labDialog && preview ? mountLabPreview(labDialog, preview) : undefined

  let last: PluginItem[] = []

  const paint = (list: PluginItem[]): void => {
    last = list
    const mode = getMode()
    const groups = [{ title: teaching ? '' : '学习工具', items: list.filter(p => p.kind === (teaching ? 'teaching' : 'capability')) }]
    host.innerHTML = groups
      .map(
        (g) =>
          '<div class="pl-group"><div class="pl-group-title">' +
          esc(g.title) +
          '</div>' +
          g.items
            .map(
              (p) =>
                '<div class="pl-row">' +
                '<div class="pl-main"><div class="pl-name">' +
                esc(labels[p.id]?.[0] ?? p.name) +
                (p.installed === false ? '<span class="pl-badge off">暂不可用</span>' :
                  p.enabled && p.permission === 'exec' && mode === 'chat'
                    ? '<span class="pl-badge need">需要工作模式</span>' : '') +
                '</div><div class="pl-desc">' +
                esc(labels[p.id]?.[1] ?? p.desc) +
                '</div></div>' +
                (openLab && p.id === 'mcp-open-lab'
                  ? '<button type="button" class="btn ghost pl-try" data-lab-open' +
                    (p.enabled && p.installed !== false ? '' : ' disabled') +
                    '>试做实验</button>'
                  : '') +
                '<button class="pl-switch" data-pl-id="' +
                esc(p.id) +
                '"' +
                (p.enabled ? ' data-on' : '') +
                (p.installed === false ? ' disabled' : '') +
                ' aria-label="' + esc(labels[p.id]?.[0] ?? p.name) + '"' +
                ' aria-pressed="' + (p.enabled ? 'true' : 'false') + '"></button>' +
                '</div>',
            )
            .join('') +
          '</div>',
      )
      .join('')
  }

  // 权限条挂在能力列表正上方：用户在这一页打开「代码执行」，就得在这一页看见它还缺什么
  const modeSlot = stage.querySelector<HTMLElement>('[data-mode-slot]')
  if (modeSlot && !web) mountModeBar(modeSlot, () => { if (last.length) paint(last) })

  const load = async (): Promise<void> => {
    if (!api?.pluginsGet) {
      host.innerHTML = '<div class="pl-sub">暂时无法读取设置</div>'
      return
    }
    try {
      paint(await api.pluginsGet())
    } catch (err) {
      host.innerHTML = '<div class="pl-sub">读取失败：' + esc(err instanceof Error ? err.message : String(err)) + '</div>'
    }
  }

  host.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-lab-open]')) {
      openLab?.()
      return
    }
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pl-id]')
    if (!btn || btn.disabled || !api?.pluginsSet) return
    const id = btn.dataset.plId ?? ''
    const next = !btn.hasAttribute('data-on')
    btn.disabled = true
    btn.toggleAttribute('data-on', next)
    btn.setAttribute('aria-pressed', next ? 'true' : 'false')
    void api
      .pluginsSet(id, next)
      .then(items => { paint(items); if (teaching) stage.dispatchEvent(new Event('costudy:role-fields-loaded', {bubbles:true})) })
      .catch(() => {
        btn.disabled = false
        btn.setAttribute('aria-pressed', String(!next))
        btn.toggleAttribute('data-on', !next)
        window.__toast?.('保存失败')
      })
  })

  void load()
}
