/**
 * 「添加资料 → 生成学习方案 → 大纲预览确认」弹窗。
 *
 * 视觉语言严格延续 CoStudy 暖纸(#f5f4f0) × 深森绿(#2f4d41) × 暖石(#f6f4ef) 风格。
 */
import type {
  MaterialChunk,
  ParsedMaterialFile,
  StudyPace,
  StudyPlan,
  StudyPlanSummaryItem,
} from '../../../shared/study-plan'

const STYLE_ID = 'study-plan-dialog-style'
const STAGES = ['小学', '初中', '高中', '大学', '成人自学', '不限']

const CSS = `
.spd-mask {
  position: fixed; inset: 0; z-index: 140; display: grid; place-items: center;
  padding: 20px;
  background: rgba(28, 25, 23, 0.24);
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
}
.spd-card {
  width: min(680px, calc(100vw - 40px));
  max-height: min(86vh, 780px);
  display: flex; flex-direction: column;
  border-radius: 22px;
  background: #ffffff;
  border: 1px solid #e8e5df;
  color: #1c1917;
  box-shadow: 0 28px 72px rgba(28, 25, 23, 0.16);
  overflow: hidden;
  -webkit-app-region: no-drag;
}
.spd-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 14px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid #f0ede8;
}
.spd-title { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; color: #1c1917; margin: 0; }
.spd-sub { margin: 5px 0 0; font-size: 13.5px; color: #78736c; line-height: 1.5; }
.spd-close {
  width: 34px; height: 34px; flex: none; border-radius: 999px; border: 1px solid #e8e5df;
  background: #faf9f6; color: #57534e; font-size: 18px; line-height: 1; cursor: pointer;
  display: grid; place-items: center;
}
.spd-close:hover { background: #f0ede8; color: #1c1917; }
.spd-body {
  flex: 1 1 auto; overflow-y: auto; padding: 18px 24px 20px;
  display: flex; flex-direction: column; gap: 16px;
}
.spd-drop {
  border: 1.5px dashed #d6d1c7; border-radius: 16px; padding: 24px 18px;
  background: #faf9f6; text-align: center; cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease;
}
.spd-drop:hover, .spd-drop[data-drag] { border-color: #2f4d41; background: #f2f6f4; }
.spd-drop-t { font-size: 15.5px; font-weight: 700; color: #1c1917; }
.spd-drop-s { margin-top: 6px; font-size: 13px; color: #78736c; }
.spd-files { display: flex; flex-direction: column; gap: 8px; }
.spd-file {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 10px 14px; border-radius: 12px; background: #f6f4ef; border: 1px solid #ece8e0;
}
.spd-file-n { font-size: 14px; font-weight: 600; color: #1c1917; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.spd-file-m { font-size: 12.5px; color: #78736c; margin-top: 2px; }
.spd-file-warn { font-size: 12px; color: #b45309; margin-top: 4px; line-height: 1.45; }
.spd-rm {
  border: 0; background: transparent; color: #78736c; font-size: 16px; cursor: pointer;
  padding: 4px 8px; border-radius: 8px;
}
.spd-rm:hover { background: #e8e5df; color: #1c1917; }
.spd-sec {
  padding: 14px 16px; border-radius: 14px; background: #faf9f6; border: 1px solid #efede8;
  display: flex; flex-direction: column; gap: 12px;
}
.spd-row { display: grid; grid-template-columns: 1fr 160px; gap: 12px; align-items: end; }
.spd-label { display: block; font-size: 13px; font-weight: 600; color: #57534e; margin-bottom: 6px; }
.spd-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.spd-pill {
  border: 1px solid #e2ddd4; background: #ffffff; color: #57534e;
  border-radius: 999px; padding: 7px 14px; font: inherit; font-size: 13px; font-weight: 600;
  cursor: pointer; transition: all 140ms ease;
}
.spd-pill[data-active] { background: #2f4d41; color: #ffffff; border-color: #2f4d41; }
.spd-input, .spd-select {
  width: 100%; box-sizing: border-box; height: 38px; padding: 0 12px;
  border-radius: 11px; border: 1px solid #e2ddd4; background: #ffffff;
  font: inherit; font-size: 13.5px; color: #1c1917;
}
.spd-input:focus, .spd-select:focus { outline: none; border-color: #2f4d41; box-shadow: 0 0 0 3px rgba(47, 77, 65, 0.12); }
.spd-saved-title { font-size: 13.5px; font-weight: 700; color: #57534e; margin-bottom: 8px; }
.spd-saved-list { display: flex; flex-direction: column; gap: 8px; }
.spd-saved-item {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 11px 14px; border-radius: 12px; background: #ffffff; border: 1px solid #e8e5df;
}
.spd-saved-item[data-active] { border-color: #2f4d41; background: #f4f8f6; }
.spd-badge {
  display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px;
  font-size: 11.5px; font-weight: 600; background: #e8f0ec; color: #2f4d41;
}
.spd-note {
  padding: 10px 14px; border-radius: 12px; background: #f4f7f5; border: 1px solid #dce6e1;
  font-size: 13px; color: #2f4d41; line-height: 1.5;
}
.spd-stage-list { display: flex; flex-direction: column; gap: 10px; }
.spd-stage-card {
  padding: 14px 16px; border-radius: 14px; background: #faf9f6; border: 1px solid #e8e5df;
  display: flex; flex-direction: column; gap: 8px;
}
.spd-stage-top { display: flex; align-items: center; gap: 8px; }
.spd-stage-idx {
  width: 24px; height: 24px; flex: none; border-radius: 999px; background: #2f4d41; color: #fff;
  font-size: 12px; font-weight: 700; display: grid; place-items: center;
}
.spd-stage-title { flex: 1; height: 34px; font-weight: 700; }
.spd-stage-goal { height: 34px; font-size: 13px; }
.spd-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.spd-chip {
  padding: 3px 10px; border-radius: 999px; font-size: 12px;
  background: #ffffff; border: 1px solid #e6e2da; color: #57534e;
}
.spd-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 14px 24px 18px; border-top: 1px solid #f0ede8; background: #ffffff;
}
.spd-foot-r { display: flex; align-items: center; gap: 8px; }
.spd-btn {
  height: 38px; padding: 0 18px; border-radius: 999px; border: 1px solid #e2ddd4;
  background: #ffffff; color: #1c1917; font: inherit; font-size: 13.5px; font-weight: 600;
  cursor: pointer; transition: all 140ms ease;
}
.spd-btn:hover { background: #f5f3ee; }
.spd-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.spd-btn.primary { background: #2f4d41; border-color: #2f4d41; color: #ffffff; }
.spd-btn.primary:hover { background: #243d33; }
.spd-btn.sm { height: 30px; padding: 0 12px; font-size: 12.5px; }
.spd-btn.danger { color: #b91c1c; border-color: #f3d4d4; }
.spd-btn.danger:hover { background: #fef2f2; }
.spd-status { font-size: 13px; color: #78736c; }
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

let activeMask: HTMLElement | null = null

export async function openStudyPlanDialog(options?: {
  onSaved?: (plan: StudyPlan) => void
}): Promise<void> {
  ensureStyle()
  const api = window.costudy?.studyPlan
  if (!api) {
    window.__toast?.('当前环境暂不支持学习资料方案功能')
    return
  }
  if (activeMask) activeMask.remove()

  let currentStage = '高中'
  let savedList: StudyPlanSummaryItem[] = []
  try {
    const [topic, list] = await Promise.all([
      window.costudy?.learnTopic?.().catch(() => null),
      api.list().catch(() => []),
    ])
    if (topic?.stage && STAGES.includes(topic.stage)) currentStage = topic.stage
    if (Array.isArray(list)) savedList = list
  } catch {
    /* 忽略初始化查询失败 */
  }

  let step: 'upload' | 'preview' = 'upload'
  let materials: ParsedMaterialFile[] = []
  let pace: StudyPace = 'standard'
  let focusNote = ''
  let draftPlan: StudyPlan | null = null
  let draftChunks: MaterialChunk[] = []
  let draftNote = ''
  let busyText = ''

  const mask = document.createElement('div')
  mask.className = 'spd-mask'
  document.body.appendChild(mask)
  activeMask = mask

  const close = (): void => {
    mask.remove()
    if (activeMask === mask) activeMask = null
  }

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !busyText) {
      close()
      document.removeEventListener('keydown', onKey)
    }
  }
  document.addEventListener('keydown', onKey)
  mask.addEventListener('click', (e) => {
    if (e.target === mask && !busyText) {
      close()
      document.removeEventListener('keydown', onKey)
    }
  })

  const notifyPlanUpdated = (plan: StudyPlan | null): void => {
    window.dispatchEvent(new CustomEvent('costudy:plan-changed', { detail: plan }))
    if (plan) {
      const st = plan.stages[plan.activeStageIndex] ?? plan.stages[0]
      window.dispatchEvent(
        new CustomEvent('costudy:topic-changed', {
          detail: {
            stage: plan.stage,
            course: plan.course || plan.title,
            goal: st ? `${st.title} — ${st.goal}` : plan.title,
          },
        }),
      )
      options?.onSaved?.(plan)
    }
  }

  const addParsedFiles = (files: ParsedMaterialFile[]): void => {
    for (const f of files) {
      if (!materials.some((m) => m.fileName === f.fileName && m.bytes === f.bytes)) {
        materials.push(f)
      }
    }
    render()
  }

  const pickFiles = async (): Promise<void> => {
    if (busyText) return
    busyText = '正在读取并解析学习资料…'
    render()
    try {
      const res = await api.pickFiles()
      if (res.ok && res.files?.length) {
        addParsedFiles(res.files)
        window.__toast?.(`已解析 ${res.files.length} 份学习资料`)
      } else if (!res.canceled && res.error) {
        window.__toast?.(res.error)
      }
    } catch (err) {
      window.__toast?.('读取文件失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      busyText = ''
      render()
    }
  }

  const generateDraft = async (): Promise<void> => {
    if (busyText || !materials.length) return
    busyText = '正在按 DeepTutor 思路分析教材结构并生成学习方案…'
    render()
    try {
      const res = await api.generate({
        materials,
        pace,
        stage: currentStage,
        focusNote,
      })
      if (!res.ok || !res.plan) {
        window.__toast?.(res.error || '生成学习方案失败')
        return
      }
      draftPlan = res.plan
      draftChunks = res.chunks ?? []
      draftNote = res.note ?? ''
      step = 'preview'
    } catch (err) {
      window.__toast?.('生成失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      busyText = ''
      render()
    }
  }

  const confirmSave = async (): Promise<void> => {
    if (busyText || !draftPlan) return
    busyText = '正在保存方案并同步伴学进度…'
    render()
    try {
      const res = await api.save({ plan: draftPlan, chunks: draftChunks })
      if (!res.ok || !res.plan) {
        window.__toast?.(res.error || '保存学习方案失败')
        return
      }
      window.__toast?.(`已启用学习方案《${res.plan.title}》`)
      close()
      document.removeEventListener('keydown', onKey)
      notifyPlanUpdated(res.plan)
    } catch (err) {
      window.__toast?.('保存失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      busyText = ''
      if (mask.isConnected) render()
    }
  }

  const renderUploadStep = (): string => {
    const fileHtml = materials.length
      ? `<div class="spd-files">${materials
          .map(
            (m, i) => `
        <div class="spd-file">
          <div style="min-width:0;flex:1">
            <div class="spd-file-n">${esc(m.fileName)}</div>
            <div class="spd-file-m">${m.chars.toLocaleString()} 字${m.pages ? ` · ${m.pages} 页` : ''} · 切分为 ${m.chunks.length} 个原文块</div>
            ${m.warning ? `<div class="spd-file-warn">提示：${esc(m.warning)}</div>` : ''}
          </div>
          <button class="spd-rm" type="button" data-rm-file="${i}" title="移除">×</button>
        </div>`,
          )
          .join('')}</div>`
      : ''

    const savedHtml = savedList.length
      ? `<div>
          <div class="spd-saved-title">已有学习方案（点击可切换）</div>
          <div class="spd-saved-list">${savedList
            .map(
              (item) => `
            <div class="spd-saved-item" ${item.isActive ? 'data-active' : ''}>
              <div style="min-width:0;flex:1">
                <div style="display:flex;align-items:center;gap:8px">
                  <span class="spd-file-n">${esc(item.title)}</span>
                  ${item.isActive ? '<span class="spd-badge">当前进行中</span>' : ''}
                </div>
                <div class="spd-file-m">已完成 ${item.completedStages}/${item.totalStages} 阶段 · 进度 ${item.progressPercent}%</div>
              </div>
              <div style="display:flex;gap:6px;flex:none">
                ${
                  item.isActive
                    ? ''
                    : `<button class="spd-btn sm" type="button" data-use-plan="${esc(item.id)}">切换</button>`
                }
                <button class="spd-btn sm danger" type="button" data-del-plan="${esc(item.id)}">删除</button>
              </div>
            </div>`,
            )
            .join('')}</div>
        </div>`
      : ''

    return `
      <div class="spd-head">
        <div>
          <h2 class="spd-title">添加学习资料</h2>
          <p class="spd-sub">资料在本机解析，生成方案和伴学时会将相关片段发送至当前 AI 服务。</p>
        </div>
        <button class="spd-close" type="button" data-close aria-label="关闭">×</button>
      </div>
      <div class="spd-body">
        <div class="spd-drop" data-dropzone>
          <div class="spd-drop-t">点击选择教材或教学文件（支持拖拽）</div>
          <div class="spd-drop-s">支持 PDF、Word（.docx）、PPT（.pptx）、Markdown（.md）、TXT，可一次添加多份</div>
        </div>
        ${fileHtml}
        <div class="spd-sec">
          <div class="spd-row">
            <div>
              <span class="spd-label">学习节奏</span>
              <div class="spd-pills">
                <button class="spd-pill" type="button" data-pace="relaxed" ${pace === 'relaxed' ? 'data-active' : ''}>轻松稳扎</button>
                <button class="spd-pill" type="button" data-pace="standard" ${pace === 'standard' ? 'data-active' : ''}>标准推进</button>
                <button class="spd-pill" type="button" data-pace="intensive" ${pace === 'intensive' ? 'data-active' : ''}>考前速通</button>
              </div>
            </div>
            <div>
              <label class="spd-label">学段</label>
              <select class="spd-select" data-stage-sel>
                ${STAGES.map((s) => `<option value="${s}" ${s === currentStage ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>
          <div>
            <label class="spd-label">补充学习重点（选填）</label>
            <input class="spd-input" data-focus-input value="${esc(focusNote)}" placeholder="例如：重点攻克第 2 章受力分析与例题推导" />
          </div>
        </div>
        ${savedHtml}
      </div>
      <div class="spd-foot">
        <span class="spd-status">${esc(busyText || (materials.length ? `已就绪 ${materials.length} 份资料` : '请先添加至少一份学习资料'))}</span>
        <div class="spd-foot-r">
          <button class="spd-btn" type="button" data-close ${busyText ? 'disabled' : ''}>取消</button>
          <button class="spd-btn primary" type="button" data-gen ${busyText || !materials.length ? 'disabled' : ''}>
            ${busyText ? '生成中…' : '生成学习方案 →'}
          </button>
        </div>
      </div>`
  }

  const renderPreviewStep = (): string => {
    const plan = draftPlan!
    return `
      <div class="spd-head">
        <div>
          <h2 class="spd-title">确认学习方案大纲</h2>
          <p class="spd-sub">共规划 ${plan.stages.length} 个阶段，可直接微调阶段名称与目标，确认后立刻进入伴学。</p>
        </div>
        <button class="spd-close" type="button" data-close aria-label="关闭">×</button>
      </div>
      <div class="spd-body">
        ${draftNote ? `<div class="spd-note">${esc(draftNote)}</div>` : ''}
        <div class="spd-sec">
          <div class="spd-row">
            <div>
              <label class="spd-label">学习方案名称</label>
              <input class="spd-input" data-plan-title value="${esc(plan.title)}" />
            </div>
            <div>
              <label class="spd-label">学科 / 主题</label>
              <input class="spd-input" data-plan-course value="${esc(plan.course)}" />
            </div>
          </div>
        </div>
        <div class="spd-stage-list">
          ${plan.stages
            .map(
              (st, idx) => `
            <div class="spd-stage-card">
              <div class="spd-stage-top">
                <span class="spd-stage-idx">${idx + 1}</span>
                <input class="spd-input spd-stage-title" data-st-title="${idx}" value="${esc(st.title)}" />
                <span class="spd-badge">约 ${st.estimatedMinutes} 分钟</span>
                ${
                  plan.stages.length > 1
                    ? `<button class="spd-rm" type="button" data-del-st="${idx}" title="删除此阶段">×</button>`
                    : ''
                }
              </div>
              <input class="spd-input spd-stage-goal" data-st-goal="${idx}" value="${esc(st.goal)}" placeholder="阶段目标" />
              <div class="spd-chips">
                ${st.sourceRefs.map((r) => `<span class="spd-chip">📖 ${esc(r)}</span>`).join('')}
                ${st.keyPoints.map((k) => `<span class="spd-chip">${esc(k.name)}</span>`).join('')}
              </div>
            </div>`,
            )
            .join('')}
        </div>
      </div>
      <div class="spd-foot">
        <button class="spd-btn" type="button" data-back ${busyText ? 'disabled' : ''}>← 返回资料</button>
        <div class="spd-foot-r">
          <button class="spd-btn" type="button" data-regen ${busyText ? 'disabled' : ''}>重新生成</button>
          <button class="spd-btn primary" type="button" data-confirm ${busyText ? 'disabled' : ''}>
            ${busyText ? '保存中…' : '确认方案并进入伴学'}
          </button>
        </div>
      </div>`
  }

  const render = (): void => {
    mask.innerHTML = `<div class="spd-card" role="dialog" aria-label="添加学习资料与方案">${
      step === 'upload' ? renderUploadStep() : renderPreviewStep()
    }</div>`

    mask.querySelectorAll('[data-close]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!busyText) {
          close()
          document.removeEventListener('keydown', onKey)
        }
      }),
    )

    if (step === 'upload') {
      const dz = mask.querySelector<HTMLElement>('[data-dropzone]')
      dz?.addEventListener('click', () => void pickFiles())
      dz?.addEventListener('dragover', (e) => {
        e.preventDefault()
        dz.setAttribute('data-drag', '')
      })
      dz?.addEventListener('dragleave', () => dz.removeAttribute('data-drag'))
      dz?.addEventListener('drop', (e) => {
        e.preventDefault()
        dz.removeAttribute('data-drag')
        const files = Array.from(e.dataTransfer?.files ?? [])
        if (!files.length) return
        void (async () => {
          busyText = '正在解析拖入的学习资料…'
          render()
          try {
            const parsedAll: ParsedMaterialFile[] = []
            for (const file of files) {
              const res = await api.parseDroppedFile(file)
              if (res.ok && res.files?.length) parsedAll.push(...res.files)
              else if (res.error) window.__toast?.(res.error)
            }
            if (parsedAll.length) {
              addParsedFiles(parsedAll)
              window.__toast?.(`已解析 ${parsedAll.length} 份资料`)
            }
          } catch {
            window.__toast?.('无法解析拖入的资料，请重新选择文件。')
          } finally {
            busyText = ''
            render()
          }
        })()
      })

      mask.querySelectorAll<HTMLElement>('[data-rm-file]').forEach((b) =>
        b.addEventListener('click', () => {
          const i = Number(b.dataset.rmFile)
          materials.splice(i, 1)
          render()
        }),
      )
      mask.querySelectorAll<HTMLElement>('[data-pace]').forEach((b) =>
        b.addEventListener('click', () => {
          pace = (b.dataset.pace as StudyPace) || 'standard'
          render()
        }),
      )
      mask.querySelector<HTMLSelectElement>('[data-stage-sel]')?.addEventListener('change', (e) => {
        currentStage = (e.target as HTMLSelectElement).value
      })
      mask.querySelector<HTMLInputElement>('[data-focus-input]')?.addEventListener('input', (e) => {
        focusNote = (e.target as HTMLInputElement).value
      })
      mask.querySelector('[data-gen]')?.addEventListener('click', () => void generateDraft())

      mask.querySelectorAll<HTMLElement>('[data-use-plan]').forEach((b) =>
        b.addEventListener('click', () => {
          const id = b.dataset.usePlan || ''
          void (async () => {
            const plan = await api.select(id)
            if (plan) {
              window.__toast?.(`已切换到《${plan.title}》`)
              close()
              document.removeEventListener('keydown', onKey)
              notifyPlanUpdated(plan)
            }
          })()
        }),
      )
      mask.querySelectorAll<HTMLElement>('[data-del-plan]').forEach((b) =>
        b.addEventListener('click', () => {
          const id = b.dataset.delPlan || ''
          void (async () => {
            if (!window.confirm('删除此方案、阶段进度和本地教材摘录？原文件和已有对话会保留。')) return
            if (!await api.remove(id)) { window.__toast?.('删除失败，请重试'); return }
            savedList = await api.list()
            const active = await api.active()
            notifyPlanUpdated(active)
            render()
          })()
        }),
      )
    } else if (draftPlan) {
      const plan = draftPlan
      mask.querySelector<HTMLInputElement>('[data-plan-title]')?.addEventListener('input', (e) => {
        plan.title = (e.target as HTMLInputElement).value
      })
      mask.querySelector<HTMLInputElement>('[data-plan-course]')?.addEventListener('input', (e) => {
        plan.course = (e.target as HTMLInputElement).value
      })
      mask.querySelectorAll<HTMLInputElement>('[data-st-title]').forEach((inp) =>
        inp.addEventListener('input', () => {
          const i = Number(inp.dataset.stTitle)
          if (plan.stages[i]) plan.stages[i].title = inp.value
        }),
      )
      mask.querySelectorAll<HTMLInputElement>('[data-st-goal]').forEach((inp) =>
        inp.addEventListener('input', () => {
          const i = Number(inp.dataset.stGoal)
          if (plan.stages[i]) plan.stages[i].goal = inp.value
        }),
      )
      mask.querySelectorAll<HTMLElement>('[data-del-st]').forEach((b) =>
        b.addEventListener('click', () => {
          const i = Number(b.dataset.delSt)
          plan.stages.splice(i, 1)
          plan.stages.forEach((s, idx) => {
            s.index = idx
            s.status = idx === 0 ? 'active' : 'pending'
          })
          render()
        }),
      )
      mask.querySelector('[data-back]')?.addEventListener('click', () => {
        step = 'upload'
        render()
      })
      mask.querySelector('[data-regen]')?.addEventListener('click', () => void generateDraft())
      mask.querySelector('[data-confirm]')?.addEventListener('click', () => void confirmSave())
    }
  }

  render()
}
