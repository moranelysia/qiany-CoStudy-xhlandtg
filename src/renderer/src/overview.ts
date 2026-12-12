/**
 * 学习者画像面板（W2 的「学习者画像」按钮要打开的东西）。
 *
 * 【为什么做成浮层而不是塞进某一栏】
 *   这个面板在三个变体里都会被打开（Studio 侧栏、Wizard 侧栏、学习页抽屉）。
 *   塞进任何一栏都只能在那一个变体里用；浮层是唯一一处实现、到处能用。
 *
 * 【为什么数字全是真数据】
 *   画像的每一行都来自主进程的 `learn:overview`：知识点表、错题本、间隔重复队列。
 *   界面上不出现"演示数据"——这也是方案表 R8 的要求（窗口里没有假数据）。
 */
interface OverviewDue {
  name: string
  subject: string
  nextReview: string
  mastery: number
}

import { renderInlineMarkdown } from './math-ui'

interface OverviewMistake {
  point: string
  errorType: string
  wrongStep: string
  recurrences: number
}

export interface Overview {
  card: { name: string; emoji: string; address: string }
  stage: string
  profile: {
    subjects: Array<{ subject: string; points: number; avgMastery: number }>
    weakPoints: Array<{ name: string; mastery: number }>
    errorTypes: Array<{ type: string; count: number }>
    counts: { points: number; dueToday: number; mistakes: number; openMistakes: number }
  }
  due: OverviewDue[]
  practice?: import('../../shared/practice').PracticeView
  mistakes: OverviewMistake[]
  session: { phase: string; goal: string; taught: number; total: number } | null
}

const PHASE_CN: Record<string, string> = {
  opening: '开场',
  goal: '定目标',
  probe: '水平探测',
  breakdown: '拆解步骤',
  teach: '逐点教学',
  check: '阶段检验',
  wrap: '收尾',
}

let panel: HTMLElement | null = null

function esc(text: unknown): string {
  return String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value * 100)))
}

function pct(value: number): string {
  return clampPct(value) + '%'
}

function practiceList({ rows, firstCorrect, total, verified }: import('../../shared/practice').PracticeView): string {
  const passed = rows.filter(r => r.stage === 'passed').length
  const waiting = rows.filter(r => r.stage === 'retest').length
  return `<li class="ov-summary">按参考答案首答正确 ${firstCorrect} / ${total} · 待订正 ${rows.length - passed - waiting} · 待复测 ${waiting} · 已通过 ${passed}<br>本地核验 ${verified} 题 · 模型参考 ${total - verified} 题</li>` +
    rows.map(r => {
      const test = r.stage === 'retest'
      const done = r.stage === 'passed'
      const label = done ? '复测通过' : test ? '已订正 · 去复测' : '待订正'
      const history = r.history.map(a => `<div>${esc(new Date(a.at).toLocaleDateString())} · ${a.kind} · ${a.variant ? renderInlineMarkdown(a.variant) + " · " : ""}${renderInlineMarkdown(a.answer)}（${a.correct ? '正确' : '错误'}）${a.explanation ? ' · ' + renderInlineMarkdown(a.explanation) : ''}</div>`).join('')
      return `<li class="ov-practice"><details data-practice="${esc(r.id)}">
        <summary><span class="ov-tag">${label}</span> ${renderInlineMarkdown(r.variant || r.question)}</summary>
        <div class="ov-row-sub">${r.variant ? "同类新题 · 模型参考" : r.source === "核验词库" ? "本地核验" : esc(r.source) + " · 模型参考"} · ${esc(r.point)}</div>
        ${test ? (r.variant ? '<p>请独立完成这道同类新题。</p>' : '<p>可直接复测原题，也可以换一道同类题。</p><button type="button" data-variant>换一道同类题</button>') : `<div class="ov-history">${history}</div><p>参考答案 · ${renderInlineMarkdown(r.reference)}<br>${renderInlineMarkdown(r.explanation)}</p>`}
        ${done ? '' : `<form data-version="${r.version}">
          ${r.options.map((o,i) => `<label><input type="radio" name="choice" value="${i}" required> ${renderInlineMarkdown(o)}</label>`).join('')}
          <button type="submit">${test ? '提交复测' : '提交订正'}</button>
        </form>`}
        <div role="status" tabindex="-1"></div>
      </details></li>`
    }).join('')
}

function renderTabBody(data: Overview, tab: 'weak' | 'due' | 'mistakes'): string {
  if (tab === 'weak') {
    if (!data.profile.weakPoints.length) {
      return '<li class="ov-empty">还没有记录过知识点</li>'
    }
    return data.profile.weakPoints
      .map((p) => {
        const v = clampPct(p.mastery)
        return `<li class="ov-row">
          <span class="ov-row-name">${esc(p.name)}</span>
          <span class="ov-row-meter">
            <span class="ov-bar"><i style="width:${v}%"></i></span>
            <span class="ov-pct">${v}%</span>
          </span>
        </li>`
      })
      .join('')
  }

  if (tab === 'due') {
    if (!data.due.length) {
      return '<li class="ov-empty">今天没有到期要复习的</li>'
    }
    return data.due
      .slice(0, 8)
      .map((d) => {
        const v = clampPct(d.mastery)
        const meta = [d.subject || '未分类', d.nextReview].filter(Boolean).join(' · ')
        return `<li class="ov-row">
          <span class="ov-row-main">
            <span class="ov-row-name">${esc(d.name)}</span>
            ${meta ? `<span class="ov-row-sub">${esc(meta)}</span>` : ''}
          </span>
          <span class="ov-row-meter">
            <span class="ov-bar"><i style="width:${v}%"></i></span>
            <span class="ov-pct">${v}%</span>
          </span>
        </li>`
      })
      .join('')
  }

  const practice = data.practice?.total ? practiceList(data.practice) : ''
  if (!data.mistakes.length) return practice || '<li class="ov-empty">没有未纠正的错题</li>'
  return practice + data.mistakes
    .map((m) => {
      const sub = [m.wrongStep, m.recurrences > 0 ? `复发 ${m.recurrences} 次` : ''].filter(Boolean).join(' · ')
      return `<li class="ov-row">
        <span class="ov-row-main">
          <span class="ov-row-name">${esc(m.point)}</span>
          ${sub ? `<span class="ov-row-sub">${esc(sub)}</span>` : ''}
        </span>
        <span class="ov-tag">${esc(m.errorType || '错题')}</span>
      </li>`
    })
    .join('')
}

function render(data: Overview): string {
  const subjects = data.profile.subjects || []
  let avgVal: number | null = null
  let subjLabel = '未分类'
  if (subjects.length === 1) {
    avgVal = clampPct(subjects[0].avgMastery)
    subjLabel = subjects[0].subject || '未分类'
  } else if (subjects.length > 1) {
    const totalW = subjects.reduce((a, s) => a + (s.points || 1), 0)
    const sum = subjects.reduce((a, s) => a + s.avgMastery * (s.points || 1), 0)
    avgVal = totalW > 0 ? clampPct(sum / totalW) : 0
    subjLabel = '综合'
  }
  const subjTip = subjects.map((s) => `${s.subject || '未分类'} ${pct(s.avgMastery)}（${s.points} 点）`).join(' / ')

  const pointsCount = data.profile.counts?.points ?? 0
  const openMistakes = data.profile.counts?.openMistakes ?? data.profile.counts?.mistakes ?? 0
  const weakCount = data.profile.weakPoints?.length ?? 0
  const dueCount = data.due?.length ?? 0
  const mistakeCount = data.mistakes.length + (data.practice?.rows.length ?? 0)

  const phaseText = data.session ? PHASE_CN[data.session.phase] || data.session.phase : ''
  const sessionText = data.session
    ? `当前会话 · ${esc(phaseText)}${data.session.goal ? '：' + esc(data.session.goal) : ''}`
    : '还没有进行中的会话'
  const sessionBadge =
    data.session && data.session.total > 0
      ? `<span class="ov-foot-badge">${data.session.taught} / ${data.session.total}</span>`
      : ''

  const subParts = ['全部来自本机记录', data.card?.name, data.stage].filter(Boolean)

  return `
    <div class="ov-head">
      <div class="ov-head-l">
        <span class="ov-title">学习者画像</span>
        <p class="ov-sub">${esc(subParts.join(' · '))}</p>
      </div>
      <button class="ov-close" type="button" data-ov-close aria-label="关闭">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
      </button>
    </div>

    <div class="ov-summary">
      <div class="ov-stat" title="${esc(subjTip)}">
        <div class="ov-stat-k">各科掌握度（${esc(subjLabel)}）</div>
        <div class="ov-stat-v">${avgVal === null ? '—' : avgVal + '%'}</div>
        <div class="ov-stat-bar"><i style="width:${avgVal ?? 0}%"></i></div>
      </div>
      <div class="ov-stat">
        <div class="ov-stat-k">知识点总数</div>
        <div class="ov-stat-v">${pointsCount}</div>
      </div>
      <div class="ov-stat">
        <div class="ov-stat-k">错题本</div>
        <div class="ov-stat-v" data-open-count>${openMistakes}</div>
        <div class="ov-stat-note" data-open-note>${openMistakes === 0 ? '暂无待处理错题' : `还有 ${openMistakes} 道待处理`}</div>
      </div>
    </div>

    <div class="ov-tabs" role="tablist">
      <button type="button" class="ov-tab is-on" role="tab" aria-selected="true" data-ov-tab="weak">最薄弱 ${weakCount}</button>
      <button type="button" class="ov-tab" role="tab" aria-selected="false" data-ov-tab="due">今天该复习 ${dueCount}</button>
      <button type="button" class="ov-tab" role="tab" aria-selected="false" data-ov-tab="mistakes">错题本 ${mistakeCount}</button>
    </div>

    <ul class="ov-list" data-ov-list>${renderTabBody(data, 'weak')}</ul>

    <div class="ov-foot">
      <span class="ov-foot-text">${sessionText}</span>
      ${sessionBadge}
    </div>
  `
}

const STYLE = `
.ov-mask {
  position: fixed; inset: 0; z-index: 90;
  display: grid; place-items: center;
  background: rgba(28, 25, 23, 0.22);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}
.ov-panel {
  width: min(580px, calc(100vw - 48px));
  max-height: min(82vh, 720px);
  overflow-y: auto;
  padding: 26px 28px 24px;
  border-radius: 22px;
  border: 1px solid #e8e5df;
  background: #ffffff;
  color: #1c1917;
  font-family: "Noto Sans SC", "Segoe UI Variable Display", "PingFang SC", "Microsoft YaHei UI", sans-serif;
  box-shadow: 0 22px 60px -12px rgba(28, 25, 23, 0.16), 0 4px 16px -4px rgba(28, 25, 23, 0.06);
  -webkit-app-region: no-drag;
}
.ov-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
  margin-bottom: 18px;
}
.ov-head-l { min-width: 0; }
.ov-title {
  display: block;
  font-size: 20px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.25;
  color: #1c1917;
}
.ov-sub {
  margin: 5px 0 0;
  font-size: 12.5px; font-weight: 500; color: #78736c; line-height: 1.4;
}
.ov-close {
  width: 32px; height: 32px; flex: none;
  border: 0; border-radius: 999px;
  display: grid; place-items: center;
  background: #f5f3ee; color: #78736c;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.ov-close:hover { background: #ebe8e1; color: #1c1917; }

.ov-summary {
  display: grid; grid-template-columns: 1.18fr 1fr 1fr; gap: 18px;
  padding: 16px 20px;
  border-radius: 14px;
  background: #f8f6f2;
  border: 1px solid #efece6;
  margin-bottom: 16px;
}
.ov-stat { min-width: 0; }
.ov-stat-k { font-size: 12px; font-weight: 500; color: #78736c; line-height: 1.35; }
.ov-stat-v {
  margin-top: 6px;
  font-size: 22px; font-weight: 800; letter-spacing: -0.025em; line-height: 1.15;
  color: #1c1917; font-variant-numeric: tabular-nums;
}
.ov-stat-bar {
  margin-top: 9px; height: 5px; max-width: 124px;
  border-radius: 999px; background: #e8e5df; overflow: hidden;
}
.ov-stat-bar i {
  display: block; height: 100%; border-radius: 999px;
  background: #3b594b; transition: width 240ms ease;
}
.ov-stat-note { margin-top: 5px; font-size: 11.5px; color: #948f87; }

.ov-tabs {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px;
  padding: 3px;
  border-radius: 10px;
  background: #f3f1ec;
  margin-bottom: 8px;
}
.ov-tab {
  height: 34px; padding: 0 10px;
  border: 0; border-radius: 8px;
  background: transparent; color: #78736c;
  font: inherit; font-size: 13px; font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}
.ov-tab:hover { color: #44403c; }
.ov-tab.is-on {
  background: #ffffff; color: #1c1917; font-weight: 700;
  box-shadow: 0 1px 3px rgba(28, 25, 23, 0.08);
}

.ov-summary { color: #365146; font-size: 13px; padding: 10px 0; }
.ov-practice { border-top: 1px solid #e8e5df; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.ov-practice .katex-display { overflow-x: auto; overflow-y: hidden; }
.ov-practice summary { cursor: pointer; padding: 12px 0; font-weight: 600; }
.ov-practice .ov-history { margin-top: 10px; color: #625e57; }
.ov-practice label { display: block; padding: 9px 12px; margin: 6px 0; border: 1px solid #e8e5df; border-radius: 12px; cursor: pointer; }
.ov-practice label:has(:checked) { border-color: #365146; background: #f2f7f4; }
.ov-practice input { accent-color: #365146; }
.ov-practice button { color: white; background: #365146; border-radius: 18px; padding: 8px 18px; margin: 6px 0; cursor: pointer; }
.ov-practice [role=status]:not(:empty) { color: #365146; padding: 8px 0; }
.ov-list {
  margin: 0; padding: 0; list-style: none;
  display: flex; flex-direction: column;
  min-height: 180px;
}
.ov-row {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 13px 4px;
  border-bottom: 1px solid #f1efe9;
  background: transparent;
}
.ov-row:last-child { border-bottom: 0; }
.ov-row-main { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 2px; }
.ov-row-name {
  min-width: 0; flex: 1 1 auto;
  font-size: 14px; font-weight: 500; color: #1c1917; line-height: 1.4;
}
.ov-row-sub { font-size: 12px; color: #8a857d; }
.ov-row-meter {
  flex: none; display: inline-flex; align-items: center; gap: 12px;
}
.ov-bar {
  width: 72px; height: 5px; border-radius: 999px;
  background: #eceae4; overflow: hidden; display: block;
}
.ov-bar i {
  display: block; height: 100%; border-radius: 999px;
  background: #3b594b;
}
.ov-pct {
  min-width: 34px; text-align: right;
  font-size: 13px; font-weight: 500; color: #78736c; font-variant-numeric: tabular-nums;
}
.ov-tag {
  flex: none; padding: 3px 10px; border-radius: 999px;
  font-size: 12px; font-weight: 600;
  background: #faf5eb; color: #8c6a43; border: 1px solid #ede2ce;
}
.ov-empty {
  padding: 42px 8px; text-align: center;
  font-size: 13.5px; color: #8a857d;
}

.ov-foot {
  margin-top: 14px;
  padding: 12px 16px;
  border-radius: 12px;
  background: #f8f6f2;
  border: 1px solid #efece6;
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
}
.ov-foot-text {
  font-size: 12.5px; color: #6b6560; line-height: 1.55;
  min-width: 0; flex: 1 1 auto;
}
.ov-foot-badge {
  flex: none;
  padding: 4px 11px; border-radius: 999px;
  background: #ffffff; border: 1px solid #e6e2da;
  font-size: 12.5px; font-weight: 700; color: #1c1917;
  font-variant-numeric: tabular-nums;
}
`

function ensureStyle(): void {
  const existing = document.getElementById('ov-style')
  if (existing) {
    existing.textContent = STYLE
    return
  }
  const style = document.createElement('style')
  style.id = 'ov-style'
  style.textContent = STYLE
  document.head.appendChild(style)
}

export async function openOverview(): Promise<void> {
  ensureStyle()
  if (panel) {
    panel.remove()
    panel = null
  }

  const api = window.costudy
  if (!api?.learnOverview) {
    window.__toast?.('画像数据没接上（preload 未暴露 learnOverview）')
    return
  }

  const data = await api.learnOverview()
  const mask = document.createElement('div')
  mask.className = 'ov-mask'
  const box = document.createElement('div')
  box.className = 'ov-panel'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-label', '学习者画像')
  box.innerHTML = render(data)
  mask.appendChild(box)
  document.body.appendChild(mask)
  panel = mask

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close()
  }
  const close = (): void => {
    mask.remove()
    panel = null
    document.removeEventListener('keydown', onKey)
  }

  box.querySelector('[data-ov-close]')?.addEventListener('click', close)
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
  document.addEventListener('keydown', onKey)

  const listEl = box.querySelector<HTMLUListElement>('[data-ov-list]')
  listEl?.addEventListener('click', async event => {
    const button = event.target
    if (!(button instanceof HTMLButtonElement) || !button.hasAttribute('data-variant') || button.disabled) return
    const details = button.closest('details')
    const id = details?.dataset.practice
    const form = details?.querySelector('form')
    if (!id || !form || !details) return
    button.disabled = true
    button.textContent = '正在准备新题…'
    form.hidden = true
    try {
      if (!await api.practiceVariant(id, Number(form.dataset.version))) throw Error()
      Object.assign(data, await api.learnOverview())
      if (!details.isConnected) return
      listEl.innerHTML = renderTabBody(data, 'mistakes')
      const next = Array.from(listEl.querySelectorAll('details')).find(d => d.dataset.practice === id)
      if (next) {
        next.open = true
        next.querySelector('input')?.focus()
      }
    } catch {
      button.disabled = false
      button.textContent = '重试同类题'
      form.hidden = false
      details.querySelector('[role=status]')!.textContent = '暂未生成同类题，仍可复测原题。'
    }
  })
  listEl?.addEventListener('submit', async event => {
    event.preventDefault()
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    const id = form.closest('details')?.dataset.practice
    const choice = new FormData(form).get('choice')
    const button = form.querySelector('button')
    if (!id || choice === null || !button || button.disabled) return
    button.disabled = true
    try {
      const saved = await api.reviewPractice({ id, version: Number(form.dataset.version), option: Number(choice) })
      Object.assign(data, await api.learnOverview())
      if (!form.isConnected) return
      listEl.innerHTML = renderTabBody(data, 'mistakes')
      const count = data.profile.counts.openMistakes
      box.querySelector('[data-open-count]')!.textContent = String(count)
      box.querySelector('[data-open-note]')!.textContent = count ? '还有 ' + count + ' 道待处理' : '暂无待处理错题'
      const row = data.practice.rows.find(r => r.id === id)
      const details = Array.from(listEl.querySelectorAll('details')).find(d => d.dataset.practice === id)
      if (row && details) {
        details.open = true
        const status = details.querySelector<HTMLElement>('[role=status]')!
        status.textContent = !saved ? '未重复提交，已刷新记录。' : row.stage === 'passed' ? '复测通过，已保留首答记录。'
          : row.stage === 'retest' ? '订正正确。可以稍后回来复测。' : '还没答对，请看解析后再试。'
        status.focus()
      }
    } catch {
      button.disabled = false
      window.__toast?.('未能确认结果，请重新打开错题本查看。')
    }
  })
  const tabs = Array.from(box.querySelectorAll<HTMLButtonElement>('[data-ov-tab]'))
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.ovTab as 'weak' | 'due' | 'mistakes'
      tabs.forEach((t) => {
        const active = t === btn
        t.classList.toggle('is-on', active)
        t.setAttribute('aria-selected', String(active))
      })
      if (listEl) listEl.innerHTML = renderTabBody(data, tab)
    })
  })
}

export function closeOverview(): void {
  panel?.remove()
  panel = null
}
