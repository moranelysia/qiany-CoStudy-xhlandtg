import { evidenceDetails, evidenceLabel } from '../../shared/practice'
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
    weakPoints: Array<{ name: string; pending: number }>
    errorTypes: Array<{ type: string; count: number }>
    counts: { points: number; dueToday: number; mistakes: number; openMistakes: number }
  }
  due: OverviewDue[]
  evidence: import('../../shared/practice').TopicEvidence[]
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

import { knowledgeMap, knowledgeStyles } from '../../shared/knowledge-map'

let dismiss: (() => void) | undefined
let opening = 0
type OverviewTab = 'weak' | 'due' | 'mistakes' | 'map'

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

import { learningTrail, verifiedSource } from '../../shared/practice'

function practiceList({ rows, firstCorrect, total, verified }: import('../../shared/practice').PracticeView): string {
  const passed = rows.filter(r => r.stage === 'passed').length
  const waiting = rows.filter(r => r.stage === 'retest').length
  return `<li class="ov-totals">按参考答案首答正确 ${firstCorrect} / ${total} · 待订正 ${rows.length - passed - waiting} · 待复测 ${waiting} · 已通过 ${passed}<br>本地核验 ${verified} 题 · 模型参考 ${total - verified} 题</li>` +
    rows.map(r => {
      const test = r.stage === 'retest'
      const done = r.stage === 'passed'
      const label = done ? '复测通过' : test ? '已订正 · 去复测' : '待订正'
      const history = r.history.map(a => `<div>${esc(new Date(a.at).toLocaleString())} · ${a.kind} · ${a.variant ? renderInlineMarkdown(a.variant) + " · " : ""}${renderInlineMarkdown(a.answer)}（${a.correct ? '正确' : '错误'}）${a.explanation ? ' · ' + renderInlineMarkdown(a.explanation) : ''}</div>`).join('')
      return `<li class="ov-practice"><details data-practice="${esc(r.id)}">
        <summary><span class="ov-tag">${label}</span> ${renderInlineMarkdown(r.variant || r.question)}</summary>
        <div class="ov-row-sub">${r.variant ? (r.variantVerified ? "同类新题 · 本地核验" : "同类新题 · 模型参考") : verifiedSource(r.source) ? "本地核验" : esc(r.source) + " · 模型参考"} · ${esc(r.point)}</div>
        ${test ? (r.variant ? '<p>请独立完成这道同类新题。</p>' : '<p>可直接复测原题，也可以换一道同类题。</p><button type="button" data-variant>换一道同类题</button>') : `<div class="ov-history">${history}</div><p>参考答案 · ${renderInlineMarkdown(r.reference)}<br>${renderInlineMarkdown(r.explanation)}</p>`}
        ${done ? '' : `<form data-version="${r.version}">
          ${r.options.map((o,i) => `<label><input type="radio" name="choice" value="${i}" required> ${renderInlineMarkdown(o)}</label>`).join('')}
          <button type="submit">${test ? '提交复测' : '提交订正'}</button>
        </form>`}
        <div role="status" tabindex="-1"></div>
      </details></li>`
    }).join('')
}

function renderTabBody(data: Overview, tab: OverviewTab): string {
  if (tab === 'map') return '<li>' + knowledgeMap(data.evidence, esc, true) + '</li>'
  if (tab === 'weak') {
    if (!data.evidence.length) return '<li class="ov-empty">尚未测评。开始学习或提交一道题后，这里会显示学习记录。</li>'
    return data.evidence.map((p,i) => ({p,i})).sort((a,b) => b.p.pending - a.p.pending).map(({p,i}) => {
      const status = [p.seen && '已接触', p.taught && '已讲解', evidenceLabel(p), p.pending && p.pending + ' 道待订正',
        p.corrected && p.corrected + ' 道已订正', p.passed && p.passed + ' 道复测通过'].filter(Boolean).join(' · ')
      const result = p.attempts.length ? '首答正确 ' + p.attempts.filter(a => a.correct).length + ' / ' + p.attempts.length : '尚未测评'
      const trail = learningTrail(p)
      const history = p.attempts.map(a => `<div class="ov-proof">${esc(new Date(a.at).toLocaleDateString())} · ${a.verified ? '本地核验' : '模型参考'} · ${esc(a.mode ?? '方式未标注')} · ${a.correct ? '答对' : '答错'}<br>${renderInlineMarkdown(a.question)}<br>首答 · ${renderInlineMarkdown(a.answer)}
        ${a.explanation ? '<p>题目解析 · ' + esc(a.explanation) + '</p>' : ''}
        ${a.tutor ? '<p>当时的角色讲解 · ' + esc(a.tutor) + '</p>' : ''}
        ${(a.history ?? []).map(h => '<p>' + esc(new Date(h.at).toLocaleString()) + ' · ' + esc(h.kind) + (h.verified ? ' · 本地核验' : ' · 模型参考') + (h.variant ? ' · ' + esc(h.variant) : '') + ' · ' + esc(h.answer) + (h.correct ? ' ✓' : ' ✗') + '</p>').join('')}
        ${(a.material ?? []).map(m => '<details><summary>教材摘录 · ' + esc(m.location) + '</summary><p>' + esc(m.text) + '</p></details>').join('')}</div>`).join('')
      return `<li class="ov-row" tabindex="-1" data-proof="${i}"><div class="ov-row-main">
        <span>${esc(p.name)}</span><span class="ov-row-sub">${esc(status)}</span>
        ${(p.notes ?? []).map(n => '<p>待订正记录 · ' + esc(new Date(n.at).toLocaleString()) + ' · ' + esc(n.text) + '</p>').join('')}
        ${p.lesson ? '<details><summary>' + (p.taught ? '最近讲解摘录' : '相关对话摘录') + '</summary>' + (p.lesson.at ? esc(new Date(p.lesson.at).toLocaleString()) : '') + (p.lesson.question ? '<p>当时的问题 · ' + esc(p.lesson.question) + '</p>' : '') + '<p>' + esc(p.lesson.text) + '</p>' +
          (p.lesson.material ?? []).map(m => '<details><summary>教材摘录 · ' + esc(m.location) + '</summary><p>' + esc(m.text) + '</p></details>').join('') + '</details>' : ''}
        ${evidenceDetails(p, esc)}
        ${p.move ? '<span class="ov-move">' + '下一步 · ' + esc(p.move.label) + ' · ' + esc(p.move.reason) + '</span>' : ''}
        ${history ? '<details><summary>' + result + ' · 订正 ' + trail.correction + ' · 复测 ' + trail.retest + ' · 查看依据</summary>' + '<p class="ov-row-sub">只统计作答记录。题目难度、猜测和提示使用情况未校准，正确率不代表掌握度。</p>' + history + '</details>' : '<span class="ov-row-sub">' + result + '</span>'}
      </div></li>`
    }).join('')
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

  const practice = data.practice?.unavailable
    ? '<li class="ov-empty" role="alert">测验记录暂时无法读取，错题统计可能不完整。请保留原文件并从备份恢复。</li>'
    : data.practice?.total ? practiceList(data.practice) : ''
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

function render(data: Overview, scope: 'current' | 'all', tab: OverviewTab = 'weak'): string {
  const answers = data.evidence.flatMap(p => p.attempts)
  const correct = answers.filter(a => a.correct).length
  const pointsCount = data.profile.counts?.points ?? 0
  const openMistakes = data.profile.counts?.openMistakes ?? data.profile.counts?.mistakes ?? 0
  const dueCount = data.due?.length ?? 0
  const mistakeCount = data.mistakes.length + (data.practice?.rows.length ?? 0)

  const phaseText = data.session ? PHASE_CN[data.session.phase] || data.session.phase : ''
  const sessionText = scope === 'all' ? '全部学科 · 仅统计本机保存的学习记录' : data.session
    ? `当前会话 · ${esc(phaseText)}${data.session.goal ? '：' + esc(data.session.goal) : ''}`
    : '还没有进行中的会话'
  const sessionBadge =
    data.session && data.session.total > 0
      ? `<span class="ov-foot-badge">${data.session.taught} / ${data.session.total}</span>`
      : ''

  const subParts = scope === 'all' ? ['全部学科', '包含所有角色和会话'] : [data.card?.name, '当前会话与学习阶段'].filter(Boolean)

  return `
    <div class="ov-head">
      <div class="ov-head-l">
        <span class="ov-title">学习成果</span>
        <p class="ov-sub">${esc(subParts.join(' · '))}</p>
      </div>
      <button type="button" class="ov-report" data-ov-report>当前学习报告</button>
      <button class="ov-close" type="button" data-ov-close aria-label="关闭">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
      </button>
    </div>

    <div class="ov-tabs" aria-label="统计范围">
      <button type="button" data-scope="current" class="ov-tab ${scope === 'current' ? 'is-on' : ''}" aria-pressed="${scope === 'current'}">当前学习</button>
      <button type="button" data-scope="all" class="ov-tab ${scope === 'all' ? 'is-on' : ''}" aria-pressed="${scope === 'all'}">全部学科</button>
    </div>
    <div class="ov-summary">
      <div class="ov-stat">
        <div class="ov-stat-k">首答正确率</div>
        <div class="ov-stat-v">${answers.length ? pct(correct / answers.length) : '<small>尚未测评</small>'}</div>
        <div class="ov-stat-note">${answers.length ? correct + ' / ' + answers.length + ' 题，含自测' : '暂无作答记录'}</div>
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
      <button type="button" class="ov-tab is-on" role="tab" aria-selected="true" data-ov-tab="weak">学习记录 ${pointsCount}</button>
      <button type="button" class="ov-tab" role="tab" aria-selected="false" data-ov-tab="map">知识图谱</button>
      <button type="button" class="ov-tab" role="tab" aria-selected="false" data-ov-tab="due">今天该复习 ${dueCount}</button>
      <button type="button" class="ov-tab" role="tab" aria-selected="false" data-ov-tab="mistakes">错题本 ${mistakeCount}</button>
    </div>

    <ul class="ov-list" data-ov-list>${renderTabBody(data, tab)}</ul>

    <div class="ov-foot">
      <span class="ov-foot-text">${sessionText}</span>
      ${sessionBadge}
    </div>
  `
}

const STYLE = `
${knowledgeStyles}
.ov-tabs[role=tablist] { grid-template-columns: repeat(4,minmax(0,1fr)); }
.ov-tabs[role=tablist] .ov-tab { padding:2px; height:auto; min-height:34px; }
@media(max-width:540px){.ov-tabs[role=tablist]{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ov-row[data-proof]:focus { outline: 2px solid #719889; outline-offset:-2px; }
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
.ov-head-l { min-width: 0; flex:1; }
.ov-report { border:0; background:#eef3ef; color:#344e43; border-radius:999px; padding:8px 12px; font:inherit; font-size:14px; cursor:pointer }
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

.ov-tabs:has([data-scope]) { grid-template-columns: repeat(2, 1fr); }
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

.ov-proof { margin: 8px 0; font-size: 13px; color: #625e57; overflow-wrap: anywhere; }
.ov-move { color: #365146; font-size: 13px; margin: 4px 0; }
.ov-row summary { cursor:pointer; font-size: 13px; color:#365146; }
.ov-stat-v small {font-size:16px}
.ov-totals { color: #365146; font-size: 13px; padding: 10px 0; }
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
  height: clamp(180px, 82vh - 390px, 330px);
  overflow-y: auto;
  scrollbar-gutter: stable;
}
.ov-list > * { flex-shrink: 0; }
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

export async function openOverview(scope: 'current' | 'all' = 'current', yesterday?: string[]): Promise<void> {
  ensureStyle()
  const ticket = ++opening

  const api = window.costudy
  if (!api?.learnOverview) {
    window.__toast?.('画像数据没接上（preload 未暴露 learnOverview）')
    return
  }

  let data = await api.learnOverview(scope)
  if (ticket !== opening) return
  dismiss?.()
  let activeTab: OverviewTab = 'weak'
  let request = 0
  let pending: typeof scope | undefined
  const mask = document.createElement('div')
  mask.className = 'ov-mask'
  const box = document.createElement('div')
  box.className = 'ov-panel'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-label', '学习成果')
  box.innerHTML = render(data, scope)
  mask.appendChild(box)
  document.body.appendChild(mask)

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close()
  }
  const close = (): void => {
    mask.remove()
    dismiss = undefined
    document.removeEventListener('keydown', onKey)
  }

  dismiss = close
  const report = box.querySelector<HTMLButtonElement>('[data-ov-report]')!
  report.hidden = !api.learnReportOpen || !data.session || scope !== 'current'
  report.onclick = async () => {
    report.disabled = true
    try {
      const result = await api.learnReportOpen()
      if (!result.ok) window.__toast?.('当前学习报告暂不可用')
    } catch { window.__toast?.('报告打开失败，请稍后重试') }
    finally { report.disabled = false }
  }
  box.querySelector('[data-ov-close]')?.addEventListener('click', close)
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
  document.addEventListener('keydown', onKey)

  const listEl = box.querySelector<HTMLUListElement>('[data-ov-list]')!
  const tabs = Array.from(box.querySelectorAll<HTMLButtonElement>('[data-ov-tab]'))
  const scopes = box.querySelectorAll<HTMLButtonElement>('[data-scope]')
  scopes.forEach(btn => btn.addEventListener('click', async () => {
    const next = btn.dataset.scope === 'all' ? 'all' : 'current'
    if (next === pending) return
    const id = ++request
    pending = undefined
    box.removeAttribute('aria-busy')
    if (next === scope) return
    pending = next
    box.setAttribute('aria-busy', 'true')
    try {
      const snapshot = await api.learnOverview(next)
      if (id !== request || !mask.isConnected) return
      // Keep the backdrop, panel and focused controls mounted. Commit one complete snapshot.
      const fresh = document.createElement('template')
      fresh.innerHTML = render(snapshot, next, activeTab)
      for (const selector of ['.ov-sub', '.ov-summary', '.ov-foot', '[data-ov-list]']) {
        box.querySelector(selector)!.replaceChildren(...Array.from(fresh.content.querySelector(selector)!.childNodes))
      }
      data = snapshot
      scope = next
      report.hidden = !api.learnReportOpen || !data.session || scope !== 'current'
      listEl.scrollTop = 0
      scopes.forEach(control => {
        const selected = control === btn
        control.classList.toggle('is-on', selected)
        control.setAttribute('aria-pressed', String(selected))
      })
      tabs.forEach(tab => {
        tab.textContent = fresh.content.querySelector('[data-ov-tab="' + tab.dataset.ovTab + '"]')!.textContent
      })
    } catch {
      if (id === request && mask.isConnected) window.__toast?.('暂时无法切换统计范围，请重试')
    } finally {
      if (id === request) {
        pending = undefined
        box.removeAttribute('aria-busy')
      }
    }
  }))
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
      const refreshed = await api.learnOverview(scope)
      if (!details.isConnected) return
      data = refreshed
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
      const refreshed = await api.learnOverview(scope)
      if (!form.isConnected) return
      data = refreshed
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
  listEl?.addEventListener('click', event => {
    const node = (event.target as HTMLElement).closest<HTMLElement>('[data-knowledge]')
    if (!node) return
    tabs.find(t => t.dataset.ovTab === 'weak')?.click()
    const row = listEl.querySelector<HTMLElement>('[data-proof="' + Number(node.dataset.knowledge) + '"]')
    row?.querySelectorAll<HTMLDetailsElement>('.ov-row-main > details').forEach(d => { d.open = true })
    row?.focus({preventScroll:true})
    row?.scrollIntoView({block:'start'})
  })
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.ovTab as OverviewTab
      if (tab === activeTab) return
      activeTab = tab
      listEl.scrollTop = 0
      tabs.forEach((t) => {
        const active = t === btn
        t.classList.toggle('is-on', active)
        t.setAttribute('aria-selected', String(active))
      })
      if (listEl) listEl.innerHTML = renderTabBody(data, tab)
    })
  })
  if (yesterday?.length && listEl) {
    tabs.find(b => b.dataset.ovTab === 'mistakes')?.click()
    const selected = Array.from(listEl.querySelectorAll<HTMLDetailsElement>('details[data-practice]'))
      .filter(el => yesterday.includes(el.dataset.practice ?? ''))
    for (const el of selected) el.open = true
    selected[0]?.scrollIntoView({block: 'start'})
  }
}

export function closeOverview(): void {
  opening++
  dismiss?.()
}
