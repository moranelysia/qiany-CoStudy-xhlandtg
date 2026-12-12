import { calcPlanProgress } from '../../../shared/study-plan'
/**
 * 教材学习方案侧栏与实时学习报告卡片。
 *
 * 与 companion.js / learn-ui.ts 解耦，通过 MutationObserver 自动挂载到 `.v-comp .learn-wrap`。
 * 已完成项和练习记录分别展示，保留既有勾选与完成阶段流程。
 */
import type { StageKeyPoint, StagePointEvaluation, StageSummary, StudyPlan, StudyStage } from '../../../shared/study-plan'
import { openStudyPlanDialog } from './dialog'

const STYLE_ID = 'study-plan-panel-style'
const RAIL_ID = 'study-plan-rail'

const CSS = `
.sp-rail-restore {
  display: none;
  align-self: flex-end;
  flex: none;
  margin: 0 0 10px;
  -webkit-app-region: no-drag;
}
@media (min-width: 1000px) {
  .v-comp .sp-rail-restore { display: inline-block; }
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
  #stage .app.v-comp.sp-rail-open .sp-rail {
    display: flex !important;
    flex: 0 0 clamp(308px, 27vw, 368px);
    min-width: 0;
    min-height: 0;
    flex-direction: column;
  }
}

.v-comp [data-learn-plan] [data-sp-collapse] { display: none; }

.sp-rail {
  display: none;
  background: #ffffff;
  border: 1px solid #e8e5df;
  border-radius: 18px;
  box-shadow: 0 2px 10px rgba(28, 25, 23, 0.04);
  overflow: hidden;
  color: #1c1917;
  -webkit-app-region: no-drag;
}
.sp-rail :is(button, input) { -webkit-app-region: no-drag; }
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
.sp-kps { display: flex; flex-direction: column; gap: 8px; }
.sp-kp {
  display: flex; flex-direction: column; gap: 6px; padding: 9px 11px;
  border-radius: 11px; background: #ffffff; border: 1px solid #e6ece8;
  font-size: 13px; line-height: 1.45; color: #1c1917;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.sp-kp:hover { border-color: #c5d6cd; }
.sp-kp[data-done] { background: #f2f7f4; border-color: rgba(47, 77, 65, 0.25); }
.sp-kp-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.sp-kp-left { display: flex; align-items: flex-start; gap: 7px; min-width: 0; flex: 1; }
.sp-kp-name { font-size: 13px; font-weight: 600; color: #1c1917; line-height: 1.42; word-break: break-word; }
.sp-kp[data-done] .sp-kp-name { color: #2f4d41; }
.sp-kp-pct {
  flex: none; font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums;
  padding: 1px 7px; border-radius: 999px; background: #f3f1ec; color: #78736c;
}
.sp-kp[data-prog="partial"] .sp-kp-pct { background: #edf3f0; color: #2f4d41; }
.sp-kp[data-done] .sp-kp-pct { background: #2f4d41; color: #ffffff; }
.sp-kp-bar { height: 5px; border-radius: 999px; background: #ece8e0; overflow: hidden; }
.sp-kp-bar i { display: block; height: 100%; border-radius: 999px; background: #2f4d41; transition: width 260ms ease; }
.sp-kp-meta { font-size: 11px; color: #8c877f; display: flex; align-items: center; justify-content: space-between; }
.sp-report-actions { display: flex; flex-direction: column; gap: 7px; }
.sp-secondary-btn {
  width: 100%; height: 32px; border-radius: 999px; border: 1px solid #dcd7ce;
  background: #ffffff; color: #2f4d41; font: inherit; font-size: 12.5px; font-weight: 600;
  cursor: pointer; transition: background-color 140ms ease, border-color 140ms ease;
}
.sp-secondary-btn:hover { background: #eef4f1; border-color: rgba(47, 77, 65, 0.35); }
.sp-kp input { accent-color:#2f4d41; flex:none; margin:2px 0; }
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

/* 对话流里的阶段学习报告卡片 */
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
  padding: 12px 14px; border-radius: 14px; background: #faf9f6; border: 1px solid #ece8e0;
  display: flex; flex-direction: column; gap: 7px;
}
.sp-sum-eval.is-mastered { background: #f3f8f5; border-color: rgba(47, 77, 65, 0.24); }
.sp-sum-eval-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 14px; font-weight: 700; color: #1c1917; }
.sp-sum-eval-pct {
  flex: none; font-size: 12px; font-weight: 700; padding: 2px 9px; border-radius: 999px;
  background: #efede7; color: #6e6a64; font-variant-numeric: tabular-nums;
}
.sp-sum-eval-pct.is-mid { background: #e8f0ec; color: #2f4d41; }
.sp-sum-eval-pct.is-full { background: #2f4d41; color: #ffffff; }
.sp-sum-eval-bar { height: 6px; border-radius: 999px; background: #e8e4dc; overflow: hidden; }
.sp-sum-eval-bar i { display: block; height: 100%; background: #2f4d41; border-radius: 999px; }
.sp-sum-eval-c { font-size: 12.5px; color: #57534e; line-height: 1.55; }
.sp-sum-boost {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 10px 12px; border-radius: 11px;
  background: #ffffff; border: 1px solid #e4e0d8;
}
.sp-sum-boost-txt { flex: 1; min-width: 180px; font-size: 12.5px; color: #3a3833; line-height: 1.55; }
.sp-sum-boost-txt b { color: #2f4d41; font-weight: 700; }
.sp-boost-btn {
  flex: none; height: 32px; padding: 0 14px; border-radius: 999px; border: 0;
  background: #2f4d41; color: #ffffff; font: inherit; font-size: 12.5px; font-weight: 600;
  cursor: pointer; transition: background-color 140ms ease, transform 120ms ease;
}
.sp-boost-btn:hover { background: #243d33; }
.sp-boost-btn:active { transform: scale(0.97); }
.sp-sum-encourage {
  padding: 9px 12px; border-radius: 11px;
  background: #e8f0ec; color: #234236; font-size: 12.5px; font-weight: 600; line-height: 1.55;
}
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

function kpProgressVal(kp: StageKeyPoint | null | undefined): number {
  if (kp?.progress !== undefined && Number.isFinite(Number(kp.progress))) {
    return Math.max(0, Math.min(100, Math.round(Number(kp.progress))))
  }
  return kp?.done ? 100 : 0
}

let cachedPlan: StudyPlan | null = null
let railCollapsed = false
const expandedUpcoming = new Set<string>()
let completingStageId = ''

function buildSummaryInnerHtml(
  stage: StudyStage,
  summary: StageSummary,
  nextStage: StudyStage | null,
  inModal = false,
): string {
  const stagePct =
    summary.stageProgressPercent !== undefined && Number.isFinite(Number(summary.stageProgressPercent))
      ? Math.round(Number(summary.stageProgressPercent))
      : stage.keyPoints.length
        ? Math.round(stage.keyPoints.reduce((a, k) => a + kpProgressVal(k), 0) / stage.keyPoints.length)
        : 0
  const isDone = summary.stageCompleted ?? stage.status === 'completed'

  return `
    <div class="sp-sum-head">
      <div>
        <span class="sp-sum-badge">${
          isDone
            ? summary.isGraduation
              ? '🎉 整份资料全部掌握'
              : '🎉 阶段全部掌握 · 学习报告'
            : `📊 阶段实时学习报告 · 当前进度 ${stagePct}%`
        }</span>
        <h3 class="sp-sum-title">${esc(stage.title)}</h3>
      </div>
      ${
        inModal
          ? '<button class="sp-icon-btn" type="button" data-modal-close>关闭</button>'
          : '<button class="sp-icon-btn" type="button" data-copy-md>复制 Markdown</button>'
      }
    </div>
    <div class="sp-sum-sec">
      <h4>一、当前阶段真实进展</h4>
      <ul class="sp-sum-list">${summary.takeaways.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    </div>
    <div class="sp-sum-sec">
      <h4>二、各知识点真实掌握情况与提升方案</h4>
      <div class="sp-sum-evals">
        ${summary.pointEvaluations
          .map((ev, idx) => {
            const pct =
              ev.progress !== undefined && Number.isFinite(Number(ev.progress))
                ? Math.max(0, Math.min(100, Math.round(Number(ev.progress))))
                : Math.round((Number(ev.mastery) || 0) * 100)
            const mastered = pct >= 100
            const statusLabel = mastered ? '100% · 已掌握' : pct === 0 ? '0% · 未学习' : `${pct}% · 待提升`
            const pctCls = mastered ? 'is-full' : pct > 0 ? 'is-mid' : ''
            return `
          <div class="sp-sum-eval${mastered ? ' is-mastered' : ''}">
            <div class="sp-sum-eval-top">
              <span>${esc(ev.name)}</span>
              <span class="sp-sum-eval-pct ${pctCls}">${statusLabel}</span>
            </div>
            <div class="sp-sum-eval-bar"><i style="width:${pct}%"></i></div>
            <div class="sp-sum-eval-c">${esc(ev.comment)}</div>
            ${
              mastered
                ? `<div class="sp-sum-encourage">✨ ${esc(ev.encouragement || `太棒了！「${ev.name}」已经 100% 扎实掌握，继续保持！`)}</div>`
                : `<div class="sp-sum-boost">
              <div class="sp-sum-boost-txt"><b>提升建议：</b>${esc(ev.improvementPlan || '建议系统梳理该知识点的核心思路与常见变形，并通过针对性练习提高准确率。')}</div>
              <button type="button" class="sp-boost-btn" data-sp-boost="${idx}">开始提升 →</button>
            </div>`
            }
          </div>`
          })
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
      <h4>${summary.weaknesses.length ? '四' : '三'}、后续学习建议</h4>
      <div style="font-size:13.5px;color:#44403c;line-height:1.6">${esc(summary.reviewAdvice)}</div>
    </div>
    <div class="sp-sum-quote">${esc(summary.companionNote)}</div>
    <div class="sp-sum-foot">
      <div class="sp-sum-next-txt"><b>${isDone && nextStage ? '下一阶段：' : '阶段说明：'}</b>${esc(
        summary.nextPreview ||
          (isDone ? '本阶段知识点已全部掌握！' : '将本阶段全部知识点练到 100% 后自动完成本阶段。'),
      )}</div>
      <div style="display:flex;gap:8px;flex:none">
        ${inModal ? '<button class="sp-icon-btn" type="button" data-copy-md>复制 Markdown</button>' : ''}
        ${
          isDone && nextStage
            ? `<button class="sp-complete-btn" style="width:auto;padding:0 18px;height:34px;font-size:13px" type="button" data-go-next="${esc(nextStage.id)}">进入下一阶段 →</button>`
            : ''
        }
      </div>
    </div>`
}

function triggerKeyPointBoost(
  plan: StudyPlan,
  stage: StudyStage,
  ev: StagePointEvaluation,
  closeModal?: () => void,
): void {
  const pct =
    ev.progress !== undefined && Number.isFinite(Number(ev.progress))
      ? Math.round(Number(ev.progress))
      : Math.round((Number(ev.mastery) || 0) * 100)
  const advice = String(
    ev.improvementPlan || '先讲清核心思路与进阶公式，再出针对性练习题提高准确率',
  ).trim()
  const mode = ev.boostAction || (pct === 0 ? 'teach' : 'both')
  let prompt = ''
  if (mode === 'quiz') {
    prompt = `我想重点提升「${ev.name}」（目前真实进度 ${pct}%）。请严格按照这个提升方案直接给我出 1 道有针对性的互动练习题（用 costudy-quiz 题卡），帮我检验思路并提高准确率：\n提升方案：${advice}`
  } else if (mode === 'teach') {
    prompt = `我想开始学习并提升「${ev.name}」（目前真实进度 ${pct}%）。请严格按照这个提升方案先带我系统讲透核心概念、公式与解题步骤，并出一道基础互动题帮我上手：\n提升方案：${advice}`
  } else {
    prompt = `我想把「${ev.name}」（目前真实进度 ${pct}%）提升到 100%。请严格按照这个提升方案先帮我补讲关键思路/进阶技巧与避坑点，然后出一道针对性互动练习题（costudy-quiz）检验：\n提升方案：${advice}`
  }

  closeModal?.()
  const dispatchSend = async (): Promise<void> => {
    if (plan && stage && plan.stages[plan.activeStageIndex]?.id !== stage.id) {
      await switchStage(plan.id, stage.id)
    }
    if (!document.querySelector('#stage .v-comp .learn-thread')) {
      window.__costudySetActive?.(2)
      await new Promise((r) => window.setTimeout(r, 380))
    }
    window.__costudyEnterLearn?.()
    await new Promise((r) => window.setTimeout(r, 120))
    if (typeof window.__costudySendMessage === 'function') {
      void window.__costudySendMessage(prompt)
    } else {
      window.__toast?.('请在伴学页发送该提升请求')
    }
  }
  void dispatchSend()
}

function bindSummaryButtons(
  container: HTMLElement,
  plan: StudyPlan,
  stage: StudyStage,
  summary: StageSummary,
  closeModal?: () => void,
): void {
  container.querySelector('[data-copy-md]')?.addEventListener('click', () => {
    navigator.clipboard
      ?.writeText(summary.markdown)
      .then(
        () => window.__toast?.('已复制学习报告 Markdown'),
        () => window.__toast?.('复制失败，请手动选中复制'),
      )
  })
  container.querySelectorAll<HTMLButtonElement>('[data-sp-boost]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.spBoost)
      const ev = summary.pointEvaluations?.[idx]
      if (ev) triggerKeyPointBoost(plan, stage, ev, closeModal)
    })
  })
  container.querySelector<HTMLButtonElement>('[data-go-next]')?.addEventListener('click', (e) => {
    const nextId = (e.currentTarget as HTMLElement).dataset.goNext || ''
    closeModal?.()
    void switchStage(plan.id, nextId)
  })
  container.querySelector('[data-open-new]')?.addEventListener('click', () => {
    closeModal?.()
    openStudyPlanDialog()
  })
}

function openSummaryModal(plan: StudyPlan, stage: StudyStage, reportOnly = false): void {
  const summary = reportOnly ? stage.progressReport : stage.summary
  if (!summary) return
  ensureStyle()
  const mask = document.createElement('div')
  mask.className = 'sp-modal-mask'
  const nextStage = plan.stages[stage.index + 1] ?? null
  mask.innerHTML = `<div class="sp-modal"><div class="sp-modal-body">${buildSummaryInnerHtml(stage, summary, nextStage, true)}</div></div>`
  document.body.appendChild(mask)
  const close = (): void => mask.remove()
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
  mask.querySelector('[data-modal-close]')?.addEventListener('click', close)
  bindSummaryButtons(mask, plan, stage, summary, close)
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

function appendSummaryCardToThread(
  plan: StudyPlan,
  stage: StudyStage,
  summary: StageSummary,
  nextStage: StudyStage | null,
): void {
  const thread = document.querySelector<HTMLElement>('#stage .v-comp .learn-thread')
  if (!thread) return
  const card = document.createElement('div')
  card.className = 'sp-sum-card'
  card.innerHTML = buildSummaryInnerHtml(stage, summary, nextStage, false)
  thread.appendChild(card)
  bindSummaryButtons(card, plan, stage, summary)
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

async function handleCompleteStage(planId: string, stageId: string, reportOnly = false): Promise<void> {
  const api = window.costudy?.studyPlan
  if (!api || completingStageId) return
  completingStageId = stageId
  paintAll()
  try {
    const res = await api.completeStage({ planId, stageId, reportOnly })
    if (!res.ok || !res.plan || !res.completedStage || !res.summary) {
      window.__toast?.(res.error || '生成阶段总结失败')
      return
    }
    const active = await api.active()
    if (!active || active.id !== planId) return
    cachedPlan = active
    appendSummaryCardToThread(res.plan, res.completedStage, res.summary, res.nextStage ?? null)
    window.dispatchEvent(new CustomEvent('costudy:plan-changed', { detail: active }))
    const nextSt = reportOnly ? null : active.stages[active.activeStageIndex]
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
    window.__toast?.(reportOnly ? '已生成当前学习报告' : '已完成本阶段并生成学习总结')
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
          <span>从首页点击「添加资料」，上传 PDF / Word / PPT / MD / TXT，自动生成分阶段计划，实时追踪掌握进度。</span>
          <button class="sp-complete-btn" style="max-width:210px;margin-top:6px" type="button" data-sp-add>＋ 添加学习资料</button>
        </div>
      </div>`
  }

  const prog = calcPlanProgress(plan)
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
        <span>总掌握进度 · 已掌握 ${prog.donePoints} / ${prog.totalPoints} 知识点</span>
        <b>${prog.progressPercent}%</b>
      </div>
      <div class="sp-prog-track"><div class="sp-prog-fill" style="width:${prog.progressPercent}%"></div></div>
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
            ? `<div class="sp-refs">${activeStage.sourceRefs.map((r) => `<button class="sp-ref-btn" type="button" data-sp-src="${esc(activeStage.id)}">📖 ${esc(r)}</button>`).join('')}</div>`
            : ''
        }
        <div class="sp-kps">
          ${activeStage.keyPoints
            .map((kp) => {
              const pct = kpProgressVal(kp)
              const done = pct >= 100
              const progAttr = done ? 'done' : pct > 0 ? 'partial' : 'zero'
              const metaText = done
                ? `进度已满 · 做题 ${kp.quizCorrect || 0}/${kp.quizTotal || 0}`
                : pct === 0
                  ? '未开始学习'
                  : `对话 ${kp.studyTurns || 0} 轮${kp.quizTotal ? ` · 做题 ${kp.quizCorrect || 0}/${kp.quizTotal}` : ' · 尚未做题校验'}`
              return `
            <div class="sp-kp" ${done ? 'data-done' : ''} data-prog="${progAttr}">
              <div class="sp-kp-top">
                <div class="sp-kp-left">
                  <input type="checkbox" aria-label="标记任务完成 · ${esc(kp.name)}" data-sp-kp="${esc(kp.id)}" data-sp-st="${esc(activeStage.id)}" ${kp.done ? 'checked' : ''} />
                  <span class="sp-kp-name">${esc(kp.name)}</span>
                </div>
                <span class="sp-kp-pct">${pct}%</span>
              </div>
              <div class="sp-kp-bar"><i style="width:${pct}%"></i></div>
              <div class="sp-kp-meta"><span>${metaText}</span></div>
            </div>`
            })
            .join('')}
        </div>
        ${allPointsDone && activeStage.status !== 'completed'
          ? '<div class="sp-ready-tip">本阶段知识点已全部勾选，可以生成阶段总结。</div>' : ''}
        ${activeStage.status === 'completed' && activeStage.summary
          ? `<button class="sp-complete-btn" type="button" data-sp-view-sum="${esc(activeStage.id)}">查看本阶段学习总结</button>`
          : `<button class="sp-complete-btn" type="button" data-sp-complete="${esc(activeStage.id)}" ${isBusy ? 'disabled' : ''}>
              ${isBusy ? '正在生成…' : '完成本阶段并生成总结'}
            </button>`}
        <div class="sp-report-actions">
          <button class="sp-icon-btn" type="button" data-sp-report="${esc(activeStage.id)}" ${isBusy ? 'disabled' : ''}>生成当前学习报告</button>
          ${activeStage.progressReport
            ? `<button class="sp-icon-btn" type="button" data-sp-view-report="${esc(activeStage.id)}">查看上次学习报告</button>` : ''}
        </div>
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
  container.querySelectorAll('[data-sp-add]').forEach((b) => b.addEventListener('click', () => openStudyPlanDialog()))
  container.querySelectorAll('[data-sp-collapse]').forEach((b) =>
    b.addEventListener('click', () => {
      const comp = container.closest('.v-comp')
      railCollapsed = true
      paintAll()
      comp?.querySelector<HTMLElement>('[data-toggle-sp-rail]')?.focus()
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
        if (updated) window.dispatchEvent(new CustomEvent('costudy:plan-changed', { detail: updated }))
      })()
    }),
  )
  container.querySelectorAll<HTMLElement>('[data-sp-report]').forEach((button) =>
    button.addEventListener('click', () => void handleCompleteStage(plan.id, button.dataset.spReport ?? '', true)),
  )
  container.querySelectorAll<HTMLElement>('[data-sp-view-report]').forEach((button) =>
    button.addEventListener('click', () => {
      const stage = plan.stages.find((item) => item.id === button.dataset.spViewReport)
      if (stage) openSummaryModal(plan, stage, true)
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

function paintRailRestore(comp: Element): void {
  let planBtn = comp.querySelector<HTMLButtonElement>('[data-toggle-sp-rail]')
  if (!cachedPlan || !railCollapsed) {
    planBtn?.remove()
    return
  }
  if (!planBtn) {
    const thread = comp.querySelector('[data-thread]')
    if (!thread) return
    planBtn = document.createElement('button')
    planBtn.type = 'button'
    planBtn.className = 'sp-icon-btn sp-rail-restore'
    planBtn.dataset.toggleSpRail = ''
    planBtn.setAttribute('aria-controls', RAIL_ID)
    planBtn.setAttribute('aria-expanded', 'false')
    planBtn.addEventListener('click', () => {
      railCollapsed = false
      paintAll()
      comp.querySelector<HTMLElement>('.sp-rail [data-sp-collapse]')?.focus()
    })
    thread.before(planBtn)
  }
  planBtn.textContent = '展开学习计划'
}

function paintAll(): void {
  ensureStyle()
  const comp = document.querySelector<HTMLElement>('#stage .app.v-comp')
  if (!comp || !comp.querySelector('.learn-wrap')) return

  paintRailRestore(comp)

  let rail = comp.querySelector<HTMLElement>('.sp-rail')
  if (!rail) {
    rail = document.createElement('aside')
    rail.className = 'sp-rail'
    rail.id = RAIL_ID
    rail.setAttribute('aria-label', '教材学习计划与进度')
    comp.appendChild(rail)
  }
  const shouldOpenRail = Boolean(cachedPlan) && !railCollapsed
  comp.classList.toggle('sp-rail-open', shouldOpenRail)
  if (shouldOpenRail) {
    const body = rail.querySelector<HTMLElement>('.sp-rail-body')
    const scrollTop = body?.scrollTop ?? 0
    rail.innerHTML = buildPlanHtml(cachedPlan)
    bindPlanEvents(rail, cachedPlan)
    const updatedBody = rail.querySelector<HTMLElement>('.sp-rail-body')
    if (updatedBody) updatedBody.scrollTop = scrollTop
  } else {
    rail.replaceChildren()
  }

  const drawerPlan = comp.querySelector<HTMLElement>('[data-learn-plan]')
  if (!drawerPlan) return
  if (cachedPlan) {
    drawerPlan.setAttribute('data-study-plan-active', '')
    drawerPlan.innerHTML = buildPlanHtml(cachedPlan)
    bindPlanEvents(drawerPlan, cachedPlan)
  } else if (drawerPlan.hasAttribute('data-study-plan-active')) {
    drawerPlan.removeAttribute('data-study-plan-active')
    drawerPlan.textContent = '正在读取学习计划…'
    drawerPlan.dispatchEvent(new Event('costudy:study-plan-detached'))
  }
}

export async function refreshActivePlan(): Promise<void> {
  const api = window.costudy?.studyPlan
  if (!api) return
  try {
    cachedPlan = await api.active()
  } catch {
    /* ignore */
  }
  paintAll()
}

export function installStudyPlanUi(): void {
  if (!window.costudy?.studyPlan) return
  ensureStyle()

  const stage = document.getElementById('stage')
  if (stage) {
    let mountedView: Element | null = null
    const mountView = (): void => {
      const view = stage.querySelector('.v-comp .learn-wrap')
      if (view === mountedView) return
      mountedView = view
      if (view) paintAll()
    }
    new MutationObserver(mountView).observe(stage, { childList: true, subtree: true })
    mountView()
  }

  window.addEventListener('costudy:plan-changed', (e) => {
    const detail = (e as CustomEvent<StudyPlan | null>).detail
    if (cachedPlan?.id !== detail?.id) railCollapsed = false
    cachedPlan = detail ?? null
    paintAll()
  })

  window.addEventListener('costudy:open-study-plan-dialog', () => {
    openStudyPlanDialog()
  })

  window.addEventListener('costudy:turn-complete', () => {
    void refreshActivePlan()
  })

  void refreshActivePlan()
}
