/**
 * 伴学页「添加资料」按钮 + 右侧可收起学习进度/计划侧栏 + 阶段学习总结卡片。
 *
 * 与 companion.js / learn-ui.ts 解耦，通过 MutationObserver 自动挂载到 `.v-comp .learn-wrap`。
 */
import type { StageSummary, StudyPlan, StudyStage } from '../../../shared/study-plan'
import { openStudyPlanDialog } from './dialog'

const STYLE_ID = 'study-plan-panel-style'

const CSS = `
@media (min-width: 1000px) {
  #stage .app.v-comp.sp-rail-open:has(.learn-wrap) {
    flex-direction: row !important;
    align-items: stretch !important;
    gap: 18px !important;
    padding-right: 16px !important;
  }
  #stage .app.v-comp.sp-rail-open .learn-wrap {
    flex: 1 1 auto;
    min-width: 0;
  }
  #stage .app.v-comp.sp-rail-open .learn-top {
    flex-wrap: wrap !important;
    gap: 8px 10px !important;
    padding-right: 0 !important;
  }
  #stage .app.v-comp.sp-rail-open .learn-top > div:first-of-type {
    min-width: 140px;
  }
  #stage .app.v-comp.sp-rail-open .learn-top .btn.ghost {
    padding: 4px 8px !important;
    font-size: 13px !important;
    white-space: nowrap;
  }
  #stage .app.v-comp.sp-rail-open .sp-rail {
    display: flex !important;
    flex: 0 0 clamp(308px, 27vw, 368px);
    min-width: 0;
    min-height: 0;
    flex-direction: column;
  }
}

.sp-rail {
  display: none;
  position: relative;
  z-index: 4;
  background: #ffffff;
  border: 1px solid #e8e5df;
  border-radius: 18px;
  box-shadow: 0 2px 10px rgba(28, 25, 23, 0.04);
  overflow: hidden;
  color: #1c1917;
  -webkit-app-region: no-drag !important;
  pointer-events: auto !important;
}
.sp-rail * {
  -webkit-app-region: no-drag !important;
}
.sp-rail-head {
  padding: 16px 18px 14px;
  border-bottom: 1px solid #f0ede8;
  background: #faf9f6;
  flex: 0 0 auto;
}
.sp-rail-top {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
}
.sp-rail-kicker {
  font-size: 11.5px; font-weight: 700; color: #2f4d41; letter-spacing: 0.02em;
  display: inline-flex; align-items: center; gap: 5px;
}
.sp-rail-title {
  margin: 4px 0 0; font-size: 16px; font-weight: 800; color: #1c1917;
  line-height: 1.35; overflow-wrap: anywhere;
}
.sp-rail-actions { display: flex; gap: 5px; flex: none; }
.sp-icon-btn {
  height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid #e2ddd4;
  background: #ffffff; color: #57534e; font: inherit; font-size: 12px; font-weight: 600;
  cursor: pointer; white-space: nowrap;
}
.sp-icon-btn:hover { background: #f3f1ec; color: #1c1917; }
.sp-prog-meta {
  margin-top: 12px; display: flex; align-items: center; justify-content: space-between;
  font-size: 12.5px; color: #78736c; font-weight: 600;
}
.sp-prog-meta b { color: #2f4d41; font-weight: 800; }
.sp-prog-track {
  margin-top: 6px; height: 6px; border-radius: 999px; background: #ece9e2; overflow: hidden;
}
.sp-prog-fill {
  height: 100%; border-radius: 999px; background: #2f4d41; transition: width 260ms ease;
}
.sp-rail-body {
  flex: 1 1 auto; overflow-y: auto; padding: 14px 16px 18px;
  display: flex; flex-direction: column; gap: 14px;
  scrollbar-width: thin;
}
.sp-sec-label {
  font-size: 12px; font-weight: 700; color: #78736c; letter-spacing: 0.02em;
  display: flex; align-items: center; justify-content: space-between;
}
.sp-active-card {
  padding: 14px 15px; border-radius: 14px;
  background: #f6faf8; border: 1.5px solid #2f4d41;
  display: flex; flex-direction: column; gap: 10px;
}
.sp-active-title { font-size: 15px; font-weight: 800; color: #1c1917; line-height: 1.4; }
.sp-active-goal { font-size: 13px; color: #44403c; line-height: 1.55; }
.sp-refs { display: flex; flex-wrap: wrap; gap: 6px; }
.sp-ref-btn {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 3px 10px; border-radius: 999px; border: 1px solid #d7e3dd;
  background: #ffffff; color: #2f4d41; font: inherit; font-size: 12px; font-weight: 600;
  cursor: pointer;
}
.sp-ref-btn:hover { background: #eaf2ee; }
.sp-kps { display: flex; flex-direction: column; gap: 6px; }
.sp-kp {
  display: flex; align-items: flex-start; gap: 8px; padding: 7px 10px;
  border-radius: 10px; background: #ffffff; border: 1px solid #e6ece8;
  cursor: pointer; font-size: 13px; line-height: 1.45; color: #1c1917;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.sp-kp:hover { border-color: #b7ccc1; }
.sp-kp input { margin: 3px 0 0; accent-color: #2f4d41; flex: none; cursor: pointer; }
.sp-kp[data-done] { background: #f2f7f4; color: #57534e; }
.sp-kp[data-done] span { text-decoration: line-through; }
.sp-ready-tip {
  padding: 8px 11px; border-radius: 10px; background: #e8f2ec; color: #234236;
  font-size: 12.5px; font-weight: 600; line-height: 1.45;
}
.sp-complete-btn {
  width: 100%; height: 38px; border-radius: 999px; border: 0;
  background: #2f4d41; color: #ffffff; font: inherit; font-size: 13.5px; font-weight: 700;
  cursor: pointer; transition: background-color 140ms ease;
}
.sp-complete-btn:hover { background: #243d33; }
.sp-complete-btn:disabled { opacity: 0.6; cursor: wait; }

/* 后续计划时间轴 */
.sp-timeline { display: flex; flex-direction: column; gap: 8px; }
.sp-tl-item {
  padding: 11px 13px; border-radius: 12px; background: #faf9f6; border: 1px solid #ece8e0;
  display: flex; flex-direction: column; gap: 6px;
}
.sp-tl-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer;
}
.sp-tl-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sp-tl-dot {
  width: 22px; height: 22px; flex: none; border-radius: 999px;
  background: #ece9e2; color: #57534e; font-size: 11.5px; font-weight: 700;
  display: grid; place-items: center;
}
.sp-tl-dot.done { background: #2f4d41; color: #ffffff; }
.sp-tl-name {
  font-size: 13.5px; font-weight: 700; color: #1c1917;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.sp-tl-mins { font-size: 11.5px; color: #78736c; flex: none; }
.sp-tl-detail {
  padding-top: 6px; border-top: 1px dashed #e6e2da;
  display: flex; flex-direction: column; gap: 7px; font-size: 12.5px; color: #57534e; line-height: 1.5;
}
.sp-tl-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.sp-tl-chip {
  padding: 2px 8px; border-radius: 999px; background: #ffffff; border: 1px solid #e6e2da;
  font-size: 11.5px; color: #57534e;
}
.sp-tl-go {
  align-self: flex-start; height: 28px; padding: 0 12px; border-radius: 999px;
  border: 1px solid #d6d1c7; background: #ffffff; color: #2f4d41;
  font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
}
.sp-tl-go:hover { background: #edf3f0; border-color: #2f4d41; }

/* 空态引导 */
.sp-empty {
  padding: 22px 16px; text-align: center; display: flex; flex-direction: column; gap: 10px;
  align-items: center; color: #78736c; font-size: 13px; line-height: 1.6;
}
.sp-empty b { color: #1c1917; font-size: 15px; }

/* 对话流里的阶段学习总结卡片 */
.sp-sum-card {
  flex-basis: 100%;
  margin: 6px 0 10px;
  padding: 20px 22px;
  border-radius: 18px;
  background: #ffffff;
  border: 1.5px solid #2f4d41;
  box-shadow: 0 8px 28px rgba(47, 77, 65, 0.08);
  color: #1c1917;
  display: flex; flex-direction: column; gap: 14px;
}
.sp-sum-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  padding-bottom: 12px; border-bottom: 1px solid #efede8;
}
.sp-sum-badge {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 3px 10px; border-radius: 999px; background: #e8f0ec; color: #2f4d41;
  font-size: 12px; font-weight: 700;
}
.sp-sum-title { margin: 6px 0 0; font-size: 18px; font-weight: 800; color: #1c1917; }
.sp-sum-sec h4 { margin: 0 0 6px; font-size: 14px; font-weight: 700; color: #2f4d41; }
.sp-sum-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; font-size: 14px; line-height: 1.6; color: #292524; }
.sp-sum-evals { display: flex; flex-direction: column; gap: 8px; }
.sp-sum-eval {
  padding: 9px 12px; border-radius: 11px; background: #faf9f6; border: 1px solid #efede8;
}
.sp-sum-eval-top { display: flex; justify-content: space-between; font-size: 13.5px; font-weight: 700; color: #1c1917; }
.sp-sum-eval-bar { height: 5px; border-radius: 999px; background: #e8e5df; margin: 6px 0 5px; overflow: hidden; }
.sp-sum-eval-bar i { display: block; height: 100%; background: #2f4d41; border-radius: 999px; }
.sp-sum-eval-c { font-size: 12.5px; color: #57534e; line-height: 1.5; }
.sp-sum-quote {
  padding: 12px 14px; border-radius: 12px; background: #f4f8f6; border-left: 3px solid #2f4d41;
  font-size: 14px; color: #1c1917; line-height: 1.65;
}
.sp-sum-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding-top: 10px; border-top: 1px solid #efede8;
}
.sp-sum-next-txt { font-size: 13px; color: #57534e; flex: 1; min-width: 180px; }

/* 弹窗（总结回看 / 原文摘录） */
.sp-modal-mask {
  position: fixed; inset: 0; z-index: 145; display: grid; place-items: center; padding: 20px;
  background: rgba(28, 25, 23, 0.24); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
}
.sp-modal {
  width: min(640px, calc(100vw - 40px)); max-height: min(84vh, 740px);
  border-radius: 22px; background: #ffffff; border: 1px solid #e8e5df;
  box-shadow: 0 28px 72px rgba(28, 25, 23, 0.16);
  display: flex; flex-direction: column; overflow: hidden; color: #1c1917;
  -webkit-app-region: no-drag;
}
.sp-modal-body { flex: 1 1 auto; overflow-y: auto; padding: 18px 22px 22px; display: flex; flex-direction: column; gap: 14px; }
.sp-src-chunk {
  padding: 12px 14px; border-radius: 12px; background: #faf9f6; border: 1px solid #ece8e0;
}
.sp-src-meta { font-size: 12px; font-weight: 700; color: #2f4d41; margin-bottom: 6px; }
.sp-src-txt { font-size: 13.5px; line-height: 1.65; color: #292524; white-space: pre-wrap; }
`

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.dataset.harness = 'persistent'
  el.textContent = CSS
  document.head.appendChild(el)
}

function calcProgress(plan: StudyPlan): {
  completed: number
  total: number
  percent: number
} {
  const total = plan.stages.length
  const completed = plan.stages.filter((s) => s.status === 'completed').length
  let totalPts = 0
  let donePts = 0
  for (const s of plan.stages) {
    totalPts += s.keyPoints.length
    if (s.status === 'completed') donePts += s.keyPoints.length
    else donePts += s.keyPoints.filter((k) => k.done).length
  }
  const percent = totalPts > 0 ? Math.round((donePts / totalPts) * 100) : total > 0 ? Math.round((completed / total) * 100) : 0
  return { completed, total, percent }
}

let cachedPlan: StudyPlan | null = null
let railCollapsed = false
let expandedUpcoming = new Set<string>()
let completingStageId = ''
let isPainting = false
let lastRenderSig = ''

function currentRenderSig(): string {
  if (!cachedPlan) return 'none|' + String(railCollapsed)
  const stSig = (cachedPlan.stages ?? [])
    .map((s) => s.id + ':' + s.status + ':' + (s.keyPoints ?? []).map((k) => (k.done ? '1' : '0')).join(''))
    .join(',')
  return [
    cachedPlan.id,
    cachedPlan.updatedAt || '',
    cachedPlan.activeStageIndex,
    railCollapsed ? '1' : '0',
    completingStageId,
    Array.from(expandedUpcoming).sort().join(','),
    stSig,
  ].join('|')
}

function buildSummaryInnerHtml(
  stage: StudyStage,
  summary: StageSummary,
  nextStage: StudyStage | null,
  inModal = false,
): string {
  return `
    <div class="sp-sum-head">
      <div>
        <span class="sp-sum-badge">${summary.isGraduation ? '🎉 整份资料结业总总结' : '✓ 阶段学习总结'}</span>
        <h3 class="sp-sum-title">${esc(stage.title)}</h3>
      </div>
      ${
        inModal
          ? '<button class="sp-icon-btn" type="button" data-modal-close>关闭</button>'
          : `<button class="sp-icon-btn" type="button" data-copy-md>复制 Markdown</button>`
      }
    </div>
    <div class="sp-sum-sec">
      <h4>一、本阶段核心收获</h4>
      <ul class="sp-sum-list">${summary.takeaways.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    </div>
    <div class="sp-sum-sec">
      <h4>二、知识点掌握情况</h4>
      <div class="sp-sum-evals">
        ${summary.pointEvaluations
          .map(
            (ev) => `
          <div class="sp-sum-eval">
            <div class="sp-sum-eval-top">
              <span>${esc(ev.name)}</span>
              <span>${Math.round(ev.mastery * 100)}%</span>
            </div>
            <div class="sp-sum-eval-bar"><i style="width:${Math.round(ev.mastery * 100)}%"></i></div>
            <div class="sp-sum-eval-c">${esc(ev.comment)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </div>
    ${
      summary.weaknesses.length
        ? `<div class="sp-sum-sec">
            <h4>三、薄弱点与避坑提醒</h4>
            <ul class="sp-sum-list">${summary.weaknesses.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
          </div>`
        : ''
    }
    <div class="sp-sum-sec">
      <h4>${summary.weaknesses.length ? '四' : '三'}、复习建议（已同步间隔复习）</h4>
      <div style="font-size:13.5px;color:#44403c;line-height:1.6">${esc(summary.reviewAdvice)}</div>
    </div>
    <div class="sp-sum-quote">${esc(summary.companionNote)}</div>
    <div class="sp-sum-foot">
      <div class="sp-sum-next-txt"><b>${nextStage ? '下一阶段：' : '后续建议：'}</b>${esc(summary.nextPreview)}</div>
      <div style="display:flex;gap:8px;flex:none">
        ${inModal ? '<button class="sp-icon-btn" type="button" data-copy-md>复制 Markdown</button>' : ''}
        ${
          nextStage
            ? `<button class="sp-complete-btn" style="width:auto;padding:0 18px;height:34px;font-size:13px" type="button" data-go-next="${esc(nextStage.id)}">进入下一阶段 →</button>`
            : `<button class="sp-complete-btn" style="width:auto;padding:0 18px;height:34px;font-size:13px" type="button" data-open-new>导入下一份资料</button>`
        }
      </div>
    </div>`
}

function bindSummaryButtons(
  container: HTMLElement,
  plan: StudyPlan,
  summary: StageSummary,
  closeModal?: () => void,
): void {
  container.querySelector('[data-copy-md]')?.addEventListener('click', () => {
    void navigator.clipboard?.writeText(summary.markdown).then(
      () => window.__toast?.('已复制阶段总结 Markdown'),
      () => window.__toast?.('复制失败，请手动选中复制'),
    )
  })
  container.querySelector<HTMLElement>('[data-go-next]')?.addEventListener('click', (e) => {
    const nextId = (e.currentTarget as HTMLElement).dataset.goNext || ''
    closeModal?.()
    void switchStage(plan.id, nextId)
  })
  container.querySelector('[data-open-new]')?.addEventListener('click', () => {
    closeModal?.()
    void openStudyPlanDialog()
  })
}

function openSummaryModal(plan: StudyPlan, stage: StudyStage): void {
  if (!stage.summary) return
  ensureStyle()
  const mask = document.createElement('div')
  mask.className = 'sp-modal-mask'
  const nextStage = plan.stages[stage.index + 1] ?? null
  mask.innerHTML = `<div class="sp-modal"><div class="sp-modal-body">${buildSummaryInnerHtml(
    stage,
    stage.summary,
    nextStage,
    true,
  )}</div></div>`
  document.body.appendChild(mask)
  const close = (): void => mask.remove()
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
  mask.querySelector('[data-modal-close]')?.addEventListener('click', close)
  bindSummaryButtons(mask, plan, stage.summary, close)
}

async function openSourcePreviewModal(planId: string, stageId: string): Promise<void> {
  const api = window.costudy?.studyPlan
  if (!api) return
  const data = await api.sourcePreview({ planId, stageId })
  if (!data) {
    window.__toast?.('未找到该阶段的教材原文摘录')
    return
  }
  ensureStyle()
  const mask = document.createElement('div')
  mask.className = 'sp-modal-mask'
  mask.innerHTML = `
    <div class="sp-modal">
      <div class="sp-rail-head" style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div>
          <div class="sp-rail-kicker">📖 教材原文摘录</div>
          <div class="sp-rail-title">${esc(data.title)}</div>
        </div>
        <button class="sp-icon-btn" type="button" data-close>关闭</button>
      </div>
      <div class="sp-modal-body">
        ${
          data.chunks.length
            ? data.chunks
                .map(
                  (c) => `
                <div class="sp-src-chunk">
                  <div class="sp-src-meta">${esc(c.fileName)}${c.page ? ` · 第 ${c.page} 页` : ''} · ${esc(c.sectionTitle)}</div>
                  <div class="sp-src-txt">${esc(c.text)}</div>
                </div>`,
                )
                .join('')
            : '<div class="sp-empty">暂无原文分块记录。</div>'
        }
      </div>
    </div>`
  document.body.appendChild(mask)
  const close = (): void => mask.remove()
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
  mask.querySelector('[data-close]')?.addEventListener('click', close)
}

function appendSummaryCardToThread(plan: StudyPlan, stage: StudyStage, summary: StageSummary, nextStage: StudyStage | null): void {
  const thread = document.querySelector<HTMLElement>('#stage .v-comp .learn-thread')
  if (!thread) return
  const card = document.createElement('div')
  card.className = 'sp-sum-card'
  card.innerHTML = buildSummaryInnerHtml(stage, summary, nextStage, false)
  thread.appendChild(card)
  bindSummaryButtons(card, plan, summary)
  thread.scrollTop = thread.scrollHeight
}

async function switchStage(planId: string, stageId: string): Promise<void> {
  const api = window.costudy?.studyPlan
  if (!api) return
  const updated = await api.setStage({ planId, stageId })
  if (!updated) return
  cachedPlan = updated
  const st = updated.stages[updated.activeStageIndex] ?? updated.stages[0]
  window.dispatchEvent(new CustomEvent('costudy:plan-changed', { detail: updated }))
  if (st) {
    window.dispatchEvent(
      new CustomEvent('costudy:topic-changed', {
        detail: {
          stage: updated.stage,
          course: updated.course || updated.title,
          goal: `${st.title} — ${st.goal}`,
        },
      }),
    )
    window.__toast?.(`已切换到「${st.title}」`)
  }
  paintAll()
}

async function handleCompleteStage(planId: string, stageId: string): Promise<void> {
  const api = window.costudy?.studyPlan
  if (!api || completingStageId) return
  completingStageId = stageId
  paintAll()
  try {
    const res = await api.completeStage({ planId, stageId })
    if (!res.ok || !res.plan || !res.completedStage || !res.summary) {
      window.__toast?.(res.error || '生成阶段总结失败')
      return
    }
    cachedPlan = res.plan
    appendSummaryCardToThread(res.plan, res.completedStage, res.summary, res.nextStage ?? null)
    window.dispatchEvent(new CustomEvent('costudy:plan-changed', { detail: res.plan }))
    const nextSt = res.nextStage ?? res.plan.stages[res.plan.activeStageIndex]
    if (nextSt) {
      window.dispatchEvent(
        new CustomEvent('costudy:topic-changed', {
          detail: {
            stage: res.plan.stage,
            course: res.plan.course || res.plan.title,
            goal: `${nextSt.title} — ${nextSt.goal}`,
          },
        }),
      )
    }
    window.__toast?.(`已完成「${res.completedStage.title}」并生成学习总结！`)
  } catch (err) {
    window.__toast?.('生成总结出错：' + (err instanceof Error ? err.message : String(err)))
  } finally {
    completingStageId = ''
    paintAll()
  }
}

function buildPlanHtml(plan: StudyPlan | null): string {
  if (!plan || !plan.stages.length) {
    return `
      <div class="sp-rail-head">
        <div class="sp-rail-top">
          <div>
            <div class="sp-rail-kicker">📚 教材学习计划</div>
            <div class="sp-rail-title">尚未导入学习资料</div>
          </div>
          <button class="sp-icon-btn" type="button" data-sp-collapse>收起</button>
        </div>
      </div>
      <div class="sp-rail-body">
        <div class="sp-empty">
          <b>传一份教材，立刻规划学习路线</b>
          <span>点击右上角「添加资料」，上传 PDF / Word / PPT / MD / TXT，自动生成分阶段计划，每完成一阶段输出学习总结。</span>
          <button class="sp-complete-btn" style="max-width:210px;margin-top:6px" type="button" data-sp-add>＋ 添加学习资料</button>
        </div>
      </div>`
  }

  const prog = calcProgress(plan)
  const activeStage = plan.stages[plan.activeStageIndex] ?? plan.stages[0]
  const upcoming = plan.stages.filter((s, i) => i > plan.activeStageIndex && s.status !== 'completed')
  const completed = plan.stages.filter((s) => s.status === 'completed')
  const allPointsDone = activeStage.keyPoints.length > 0 && activeStage.keyPoints.every((k) => k.done)
  const isBusy = completingStageId === activeStage.id

  return `
    <div class="sp-rail-head">
      <div class="sp-rail-top">
        <div style="min-width:0;flex:1">
          <div class="sp-rail-kicker">📚 教材学习方案</div>
          <div class="sp-rail-title" title="${esc(plan.title)}">${esc(plan.title)}</div>
        </div>
        <div class="sp-rail-actions">
          <button class="sp-icon-btn" type="button" data-sp-add>切换</button>
          <button class="sp-icon-btn" type="button" data-sp-collapse>收起</button>
        </div>
      </div>
      <div class="sp-prog-meta">
        <span>已完成 ${prog.completed} / ${prog.total} 阶段</span>
        <b>${prog.percent}%</b>
      </div>
      <div class="sp-prog-track"><div class="sp-prog-fill" style="width:${prog.percent}%"></div></div>
    </div>
    <div class="sp-rail-body">
      <div class="sp-sec-label">
        <span>当前学习进度 · 第 ${activeStage.index + 1}/${plan.stages.length} 阶段</span>
        <span>约 ${activeStage.estimatedMinutes} 分钟</span>
      </div>
      <div class="sp-active-card">
        <div class="sp-active-title">${esc(activeStage.title)}</div>
        <div class="sp-active-goal">${esc(activeStage.goal)}</div>
        ${
          activeStage.sourceRefs.length
            ? `<div class="sp-refs">${activeStage.sourceRefs
                .map((r) => `<button class="sp-ref-btn" type="button" data-sp-src="${esc(activeStage.id)}">📖 ${esc(r)}</button>`)
                .join('')}</div>`
            : ''
        }
        <div class="sp-kps">
          ${activeStage.keyPoints
            .map(
              (kp) => `
            <label class="sp-kp" ${kp.done ? 'data-done' : ''}>
              <input type="checkbox" data-sp-kp="${esc(kp.id)}" data-sp-st="${esc(activeStage.id)}" ${kp.done ? 'checked' : ''} />
              <span>${esc(kp.name)}</span>
            </label>`,
            )
            .join('')}
        </div>
        ${
          allPointsDone && activeStage.status !== 'completed'
            ? '<div class="sp-ready-tip">✨ 本阶段知识点已全部勾选，点击下方按钮生成阶段学习总结！</div>'
            : ''
        }
        ${
          activeStage.status === 'completed' && activeStage.summary
            ? `<button class="sp-complete-btn" type="button" data-sp-view-sum="${esc(activeStage.id)}">查看本阶段学习总结</button>`
            : `<button class="sp-complete-btn" type="button" data-sp-complete="${esc(activeStage.id)}" ${isBusy ? 'disabled' : ''}>
                ${isBusy ? '正在生成阶段学习总结…' : '完成本阶段并生成总结'}
              </button>`
        }
      </div>

      ${
        upcoming.length
          ? `<div class="sp-sec-label"><span>以后的学习计划（剩余 ${upcoming.length} 阶段）</span></div>
             <div class="sp-timeline">
               ${upcoming
                 .map((st) => {
                   const open = expandedUpcoming.has(st.id)
                   return `
                   <div class="sp-tl-item">
                     <div class="sp-tl-head" data-sp-toggle-up="${esc(st.id)}">
                       <div class="sp-tl-left">
                         <span class="sp-tl-dot">${st.index + 1}</span>
                         <span class="sp-tl-name" title="${esc(st.title)}">${esc(st.title)}</span>
                       </div>
                       <span class="sp-tl-mins">${st.estimatedMinutes}m ${open ? '▴' : '▾'}</span>
                     </div>
                     ${
                       open
                         ? `<div class="sp-tl-detail">
                              <div>${esc(st.goal)}</div>
                              <div class="sp-tl-chips">${st.keyPoints.map((k) => `<span class="sp-tl-chip">${esc(k.name)}</span>`).join('')}</div>
                              <button class="sp-tl-go" type="button" data-sp-jump="${esc(st.id)}">提前切换到此阶段</button>
                            </div>`
                         : ''
                     }
                   </div>`
                 })
                 .join('')}
             </div>`
          : ''
      }

      ${
        completed.length
          ? `<div class="sp-sec-label"><span>已完成阶段（${completed.length}）</span></div>
             <div class="sp-timeline">
               ${completed
                 .map(
                   (st) => `
                 <div class="sp-tl-item" style="background:#f4f8f6;border-color:#dce6e1">
                   <div class="sp-tl-head">
                     <div class="sp-tl-left">
                       <span class="sp-tl-dot done">✓</span>
                       <span class="sp-tl-name" title="${esc(st.title)}">${esc(st.title)}</span>
                     </div>
                     ${
                       st.summary
                         ? `<button class="sp-icon-btn" type="button" data-sp-view-sum="${esc(st.id)}">查看总结</button>`
                         : '<span class="sp-tl-mins">已完成</span>'
                     }
                   </div>
                 </div>`,
                 )
                 .join('')}
             </div>`
          : ''
      }
    </div>`
}

function bindPlanEvents(container: HTMLElement, plan: StudyPlan | null): void {
  container.querySelectorAll('[data-sp-add]').forEach((b) =>
    b.addEventListener('click', () => void openStudyPlanDialog()),
  )
  container.querySelectorAll('[data-sp-collapse]').forEach((b) =>
    b.addEventListener('click', () => {
      railCollapsed = true
      paintAll()
    }),
  )
  if (!plan) return

  container.querySelectorAll<HTMLInputElement>('[data-sp-kp]').forEach((chk) =>
    chk.addEventListener('change', () => {
      const pointId = chk.dataset.spKp || ''
      const stageId = chk.dataset.spSt || ''
      void (async () => {
        const updated = await window.costudy?.studyPlan?.togglePoint({
          planId: plan.id,
          stageId,
          pointId,
          done: chk.checked,
        })
        if (updated) {
          cachedPlan = updated
          window.dispatchEvent(new CustomEvent('costudy:plan-changed', { detail: updated }))
          paintAll()
        }
      })()
    }),
  )
  container.querySelectorAll<HTMLElement>('[data-sp-src]').forEach((b) =>
    b.addEventListener('click', () => void openSourcePreviewModal(plan.id, b.dataset.spSrc || '')),
  )
  container.querySelectorAll<HTMLElement>('[data-sp-complete]').forEach((b) =>
    b.addEventListener('click', () => void handleCompleteStage(plan.id, b.dataset.spComplete || '')),
  )
  container.querySelectorAll<HTMLElement>('[data-sp-toggle-up]').forEach((el) =>
    el.addEventListener('click', () => {
      const id = el.dataset.spToggleUp || ''
      if (expandedUpcoming.has(id)) expandedUpcoming.delete(id)
      else expandedUpcoming.add(id)
      paintAll()
    }),
  )
  container.querySelectorAll<HTMLElement>('[data-sp-jump]').forEach((b) =>
    b.addEventListener('click', () => void switchStage(plan.id, b.dataset.spJump || '')),
  )
  container.querySelectorAll<HTMLElement>('[data-sp-view-sum]').forEach((b) =>
    b.addEventListener('click', () => {
      const st = plan.stages.find((s) => s.id === b.dataset.spViewSum)
      if (st) openSummaryModal(plan, st)
    }),
  )
}

function ensureHeaderButtons(): void {
  const topicBtn = document.querySelector<HTMLElement>('#stage .v-comp .learn-top [data-topic-edit]')
  const top =
    document.querySelector<HTMLElement>('#stage .v-comp .learn-actions') ??
    topicBtn?.parentElement ??
    document.querySelector<HTMLElement>('#stage .v-comp .learn-top')
  if (!top) return

  // 1. 「添加资料」按钮：放在「改所学内容」左侧第一位，完全符合用户截图位置
  let addBtn = top.querySelector<HTMLButtonElement>('[data-add-material]')
  if (!addBtn) {
    addBtn = document.createElement('button')
    addBtn.type = 'button'
    addBtn.className = 'btn ghost'
    addBtn.setAttribute('data-add-material', '')
    addBtn.textContent = '添加资料'
    addBtn.title = '导入教材或教学文件，生成分阶段学习方案'
    addBtn.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      void openStudyPlanDialog()
    })
    if (topicBtn && topicBtn.parentElement === top) topicBtn.before(addBtn)
    else top.prepend(addBtn)
  }

  // 2. 右侧计划栏收起时，在顶栏给出轻量「学习计划 (x/y)」恢复按钮
  let planBtn = top.querySelector<HTMLButtonElement>('[data-toggle-sp-rail]')
  if (cachedPlan && railCollapsed) {
    if (!planBtn) {
      planBtn = document.createElement('button')
      planBtn.type = 'button'
      planBtn.className = 'btn ghost'
      planBtn.setAttribute('data-toggle-sp-rail', '')
      planBtn.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        railCollapsed = false
        paintAll()
      })
      addBtn.after(planBtn)
    }
    const p = calcProgress(cachedPlan)
    planBtn.textContent = `学习计划 ${p.completed}/${p.total}`
  } else if (planBtn) {
    planBtn.remove()
  }
}

function paintAll(force = false): void {
  if (isPainting) return
  isPainting = true
  try {
    ensureStyle()
    const comp = document.querySelector<HTMLElement>('#stage .app.v-comp')
    if (!comp || !comp.querySelector('.learn-wrap')) return

    ensureHeaderButtons()

    let rail = comp.querySelector<HTMLElement>('.sp-rail')
    let created = false
    if (!rail) {
      rail = document.createElement('aside')
      rail.className = 'sp-rail'
      rail.setAttribute('aria-label', '教材学习计划与进度')
      comp.appendChild(rail)
      created = true
    }

    const shouldOpenRail = Boolean(cachedPlan) && !railCollapsed
    comp.classList.toggle('sp-rail-open', shouldOpenRail)

    const sig = currentRenderSig()
    if (shouldOpenRail && (force || created || !rail.firstElementChild || sig !== lastRenderSig)) {
      const prevScroll = rail.querySelector<HTMLElement>('.sp-rail-body')?.scrollTop ?? 0
      rail.innerHTML = buildPlanHtml(cachedPlan)
      bindPlanEvents(rail, cachedPlan)
      const nextBody = rail.querySelector<HTMLElement>('.sp-rail-body')
      if (nextBody && prevScroll > 0) nextBody.scrollTop = prevScroll
      lastRenderSig = sig
    }

    // 窄屏下同时增强底部 ☰ 抽屉 [data-learn-plan]
    const drawerPlan = comp.querySelector<HTMLElement>('[data-learn-plan]')
    if (drawerPlan && cachedPlan && (force || drawerPlan.dataset.spSig !== sig)) {
      drawerPlan.innerHTML = buildPlanHtml(cachedPlan)
      bindPlanEvents(drawerPlan, cachedPlan)
      drawerPlan.dataset.spSig = sig
    }
  } finally {
    isPainting = false
  }
}

async function refreshActivePlan(): Promise<void> {
  const api = window.costudy?.studyPlan
  if (!api) return
  try {
    cachedPlan = await api.active()
  } catch {
    /* 保留旧缓存 */
  }
  paintAll(true)
}

export function installStudyPlanUi(): void {
  if (!window.costudy?.studyPlan) return
  ensureStyle()

  let timer: number | undefined
  const schedule = (mutations?: MutationRecord[]): void => {
    if (isPainting) return
    if (Array.isArray(mutations) && mutations.length) {
      const allOwn = mutations.every((m) => {
        const t = m.target
        return (
          t instanceof Element &&
          Boolean(
            t.closest(
              '.sp-rail, [data-learn-plan], [data-add-material], [data-toggle-sp-rail], .sp-sum-card, .spd-mask, .sp-modal-mask',
            ),
          )
        )
      })
      if (allOwn) return
    }
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      if (document.querySelector('#stage .v-comp .learn-wrap')) {
        paintAll(false)
      }
    }, 40)
  }

  const stage = document.getElementById('stage')
  if (stage) {
    new MutationObserver(schedule).observe(stage, { childList: true, subtree: true })
  }

  window.addEventListener('costudy:plan-changed', (e) => {
    const detail = (e as CustomEvent<StudyPlan | null>).detail
    cachedPlan = detail ?? null
    if (cachedPlan) railCollapsed = false
    paintAll(true)
  })
  window.addEventListener('costudy:open-study-plan-dialog', () => {
    void openStudyPlanDialog()
  })

  void refreshActivePlan()
}
