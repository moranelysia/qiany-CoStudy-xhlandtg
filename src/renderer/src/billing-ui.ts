/**
 * 费用账单弹窗（从左上角「设置」菜单进入）。
 * 展示累计 / 今日 / 本月花费、近 7 天消费趋势、按模型统计、自定义单价与调用明细。
 */
import type { BillingSummary } from '../../shared/billing'

const BILLING_STYLE_ID = 'billing-ui-style'

const BILLING_CSS = `
.bl-mask {
  position: fixed; inset: 0; z-index: 126;
  display: grid; place-items: center; padding: 20px;
  background: rgba(28, 27, 25, 0.28);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  -webkit-app-region: no-drag;
}
.bl-panel {
  width: min(760px, calc(100vw - 48px));
  max-height: min(86vh, 760px);
  display: flex; flex-direction: column;
  padding: 26px 28px 20px;
  border-radius: 26px;
  background: #ffffff;
  border: 1px solid #e6e2da;
  color: #1c1917;
  box-shadow: 0 28px 72px rgba(28, 27, 25, 0.18);
}
.bl-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.bl-title { font-size: 20px; font-weight: 800; color: #1c1917; letter-spacing: -0.015em; }
.bl-sub { margin-top: 4px; font-size: 13px; color: #6e6a64; line-height: 1.55; }
.bl-close {
  flex: none; width: 32px; height: 32px; border: 0; border-radius: 50%;
  background: #f3f1ec; color: #5c5851; cursor: pointer;
  display: grid; place-items: center; font-size: 14px;
  transition: background-color 140ms ease, color 140ms ease;
}
.bl-close:hover { background: #e8e4dc; color: #1c1917; }
.bl-body { flex: 1; min-height: 0; overflow-y: auto; margin-top: 16px; padding-right: 4px; display: flex; flex-direction: column; gap: 14px; }
.bl-hero { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.bl-kpi {
  padding: 15px 16px; border-radius: 18px;
  background: #faf9f6; border: 1px solid #ece8e0;
}
.bl-kpi.is-main { background: #f2f7f4; border-color: rgba(47, 77, 65, 0.22); }
.bl-kpi-label { font-size: 12px; font-weight: 600; color: #6e6a64; }
.bl-kpi.is-main .bl-kpi-label { color: #2f4d41; }
.bl-kpi-val {
  margin-top: 6px; font-size: 24px; font-weight: 800; color: #1c1917;
  font-variant-numeric: tabular-nums; letter-spacing: -0.02em; line-height: 1.15;
}
.bl-kpi.is-main .bl-kpi-val { color: #2f4d41; }
.bl-kpi-sub { margin-top: 6px; font-size: 12px; color: #78736c; }
.bl-card {
  padding: 16px 18px; border-radius: 18px;
  background: #faf9f6; border: 1px solid #ece8e0;
}
.bl-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
.bl-card-title { font-size: 13.5px; font-weight: 700; color: #1c1917; }
.bl-card-meta { font-size: 12px; color: #78736c; }
.bl-bars { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 10px; align-items: end; height: 92px; padding-top: 12px; }
.bl-bar-col { display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; justify-content: flex-end; }
.bl-bar-val { font-size: 10.5px; color: #6e6a64; font-variant-numeric: tabular-nums; min-height: 14px; }
.bl-bar-track {
  width: 100%; max-width: 34px; flex: 1; display: flex; align-items: flex-end;
  background: #efede7; border-radius: 8px; overflow: hidden;
}
.bl-bar-fill { width: 100%; background: #2f4d41; border-radius: 8px 8px 3px 3px; min-height: 2px; transition: height 220ms ease; }
.bl-bar-col.is-empty .bl-bar-fill { background: #dcd7ce; }
.bl-bar-day { font-size: 11px; color: #78736c; }
.bl-bar-col.is-today .bl-bar-day { color: #2f4d41; font-weight: 700; }
.bl-list { display: flex; flex-direction: column; gap: 8px; }
.bl-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 10px 12px; border-radius: 12px;
  background: #ffffff; border: 1px solid #ece8e0;
}
.bl-row.is-pickable { cursor: pointer; transition: border-color 140ms ease, background-color 140ms ease; }
.bl-row.is-pickable:hover { border-color: rgba(47, 77, 65, 0.35); background: #f6faf8; }
.bl-row.is-picked { border-color: #2f4d41; background: #f2f7f4; }
.bl-row-main { min-width: 0; flex: 1; }
.bl-row-name { font-size: 13px; font-weight: 600; color: #1c1917; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.bl-row-sub { margin-top: 3px; font-size: 11.5px; color: #78736c; font-variant-numeric: tabular-nums; }
.bl-row-cost { font-size: 14px; font-weight: 700; color: #2f4d41; font-variant-numeric: tabular-nums; flex: none; }
.bl-tag {
  display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 999px;
  font-size: 10.5px; font-weight: 600; background: #e8f0ec; color: #2f4d41;
}
.bl-tag.warm { background: #f5efe2; color: #87591d; }
.bl-rate-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.bl-rate-field { display: flex; flex-direction: column; gap: 5px; }
.bl-rate-field span { font-size: 11.5px; font-weight: 600; color: #5c5851; }
.bl-rate-field input {
  height: 36px; padding: 0 10px; border-radius: 10px;
  border: 1px solid #e4e0d8; background: #ffffff; color: #1c1917;
  font: inherit; font-size: 13px; font-variant-numeric: tabular-nums; outline: none;
}
.bl-rate-field input:focus { border-color: #2f4d41; box-shadow: 0 0 0 3px rgba(47, 77, 65, 0.12); }
.bl-rate-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 10px; }
.bl-btn {
  height: 34px; padding: 0 14px; border-radius: 999px; cursor: pointer;
  border: 1px solid #e4e0d8; background: #ffffff; color: #4a4741;
  font: inherit; font-size: 12.5px; font-weight: 600;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.bl-btn:hover { background: #f1eee8; color: #1c1917; }
.bl-btn.primary { background: #2f4d41; border-color: #2f4d41; color: #ffffff; }
.bl-btn.primary:hover { background: #243d33; border-color: #243d33; }
.bl-btn.danger { color: #b42318; border-color: rgba(180, 35, 24, 0.22); background: #faf1f0; }
.bl-btn.danger:hover { background: #c53024; border-color: #c53024; color: #ffffff; }
.bl-empty {
  padding: 26px 16px; text-align: center; border-radius: 14px;
  background: #ffffff; border: 1px dashed #dcd7ce; font-size: 12.5px; color: #78736c; line-height: 1.7;
}
.bl-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 14px; padding-top: 12px; border-top: 1px solid #efede8;
}
.bl-foot-note { font-size: 12px; color: #8c877f; }
@media (max-width: 600px) {
  .bl-hero, .bl-rate-grid { grid-template-columns: 1fr; }
}
`

function esc(value: string): string {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  })[ch] ?? ch)
}

function ensureBillingStyle(): void {
  if (document.getElementById(BILLING_STYLE_ID)) return
  const el = document.createElement('style')
  el.id = BILLING_STYLE_ID
  el.dataset.harness = 'persistent'
  el.textContent = BILLING_CSS
  document.head.appendChild(el)
}

export function fmtCny(v: number): string {
  const n = Number(v) || 0
  if (n <= 0) return '¥0.00'
  if (n < 0.01) return '¥' + n.toFixed(4)
  if (n < 1) return '¥' + n.toFixed(3)
  return '¥' + n.toFixed(2)
}

function fmtTok(n: number): string {
  const v = Math.max(0, Math.round(Number(n) || 0))
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(2) + 'M'
  if (v >= 1_000) return (v / 1_000).toFixed(1) + 'K'
  return String(v)
}

export async function openBillingModal(): Promise<void> {
  const api = window.costudy
  if (!api?.billingSummary) {
    window.__toast?.('账单接口尚未就绪，请重启应用后重试')
    return
  }
  ensureBillingStyle()
  document.querySelector('.bl-mask')?.remove()

  const mask = document.createElement('div')
  mask.className = 'bl-mask'
  mask.innerHTML = '<div class="bl-panel" role="dialog" aria-modal="true" aria-label="费用账单"></div>'
  document.body.appendChild(mask)
  const panel = mask.querySelector<HTMLElement>('.bl-panel')

  let clearArmed = false
  let clearTimer = 0
  let selectedModel = ''

  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close()
  }
  const close = (): void => {
    window.clearTimeout(clearTimer)
    document.removeEventListener('keydown', onKey)
    mask.remove()
  }
  document.addEventListener('keydown', onKey)
  mask.addEventListener('click', (ev) => {
    if (ev.target === mask) close()
  })

  const paint = (data: BillingSummary): void => {
    if (!panel || !mask.isConnected) return
    if (!selectedModel) selectedModel = data.currentModel || data.byModel?.[0]?.model || 'deepseek-chat'
    const pickedEntry = data.byModel?.find((m) => m.model === selectedModel)
    const pickedRate = pickedEntry?.rate ?? data.currentRate
    const maxDayCost = Math.max(1e-6, ...(data.byDay || []).map((d) => d.costCny || 0))
    const todayStr = (data.byDay || []).at(-1)?.day || ''

    const barsHtml = (data.byDay || [])
      .map((d) => {
        const pct = d.costCny > 0 ? Math.max(8, Math.round((d.costCny / maxDayCost) * 100)) : 4
        const label = d.day ? d.day.slice(5) : ''
        const isToday = d.day === todayStr
        return `<div class="bl-bar-col${d.costCny <= 0 ? ' is-empty' : ''}${isToday ? ' is-today' : ''}" title="${esc(d.day)}：${fmtCny(d.costCny)}（${d.calls} 次，${fmtTok(d.totalTokens)} Tokens）">
          <span class="bl-bar-val">${d.costCny > 0 ? fmtCny(d.costCny).replace(/^¥/, '') : ''}</span>
          <div class="bl-bar-track"><div class="bl-bar-fill" style="height:${pct}%"></div></div>
          <span class="bl-bar-day">${isToday ? '今天' : esc(label)}</span>
        </div>`
      })
      .join('')

    const modelsHtml = data.byModel?.length
      ? data.byModel
          .map(
            (m) => `
          <div class="bl-row is-pickable${m.model === selectedModel ? ' is-picked' : ''}" data-bl-pick-model="${esc(m.model)}">
            <div class="bl-row-main">
              <div class="bl-row-name">${esc(m.model)} <span class="bl-tag">${esc(m.rate?.label || '默认单价')}</span></div>
              <div class="bl-row-sub">${m.calls} 次请求 · 输入 ${fmtTok(m.promptTokens)}${m.cachedTokens > 0 ? '（缓存 ' + fmtTok(m.cachedTokens) + '）' : ''} · 输出 ${fmtTok(m.completionTokens)}</div>
            </div>
            <div class="bl-row-cost">${fmtCny(m.costCny)}</div>
          </div>`,
          )
          .join('')
      : '<div class="bl-empty">还没有 API 调用记录。<br/>发起伴学对话、生成学习方案或让 AI 写角色后，会自动记录每次真实 Token 消耗与费用。</div>'

    const recentHtml = data.recent?.length
      ? data.recent
          .slice(0, 12)
          .map((r) => {
            const hhmm = r.at
              ? new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : ''
            return `<div class="bl-row">
              <div class="bl-row-main">
                <div class="bl-row-name">${esc(r.model)} ${r.estimated ? '<span class="bl-tag warm">估算</span>' : ''}</div>
                <div class="bl-row-sub">${esc(r.day)} ${esc(hhmm)} · 输入 ${fmtTok(r.promptTokens)}${r.cachedTokens > 0 ? '（缓存 ' + fmtTok(r.cachedTokens) + '）' : ''} · 输出 ${fmtTok(r.completionTokens)}</div>
              </div>
              <div class="bl-row-cost">${fmtCny(r.costCny)}</div>
            </div>`
          })
          .join('')
      : '<div class="bl-empty">暂无明细记录</div>'

    panel.innerHTML = `
      <div class="bl-head">
        <div>
          <div class="bl-title">费用账单</div>
          <div class="bl-sub">按每次真实 API 请求的 Token 用量累计统计（人民币 ¥，支持自定义模型单价）。</div>
        </div>
        <button type="button" class="bl-close" data-bl-close aria-label="关闭">✕</button>
      </div>
      <div class="bl-body">
        <div class="bl-hero">
          <div class="bl-kpi is-main">
            <div class="bl-kpi-label">累计花费</div>
            <div class="bl-kpi-val">${fmtCny(data.totalCostCny)}</div>
            <div class="bl-kpi-sub">共 ${data.totalCalls} 次请求 · ${fmtTok(data.totalTokens)} Tokens</div>
          </div>
          <div class="bl-kpi">
            <div class="bl-kpi-label">今日花费</div>
            <div class="bl-kpi-val">${fmtCny(data.todayCostCny)}</div>
            <div class="bl-kpi-sub">今日 ${data.todayCalls} 次请求</div>
          </div>
          <div class="bl-kpi">
            <div class="bl-kpi-label">本月花费</div>
            <div class="bl-kpi-val">${fmtCny(data.monthCostCny)}</div>
            <div class="bl-kpi-sub">${data.totalSavedCny > 1e-4 ? '缓存命中已省 ' + fmtCny(data.totalSavedCny) : '输入 ' + fmtTok(data.totalPromptTokens) + ' / 输出 ' + fmtTok(data.totalCompletionTokens)}</div>
          </div>
        </div>

        <div class="bl-card">
          <div class="bl-card-head">
            <span class="bl-card-title">近 7 天消费趋势</span>
            <span class="bl-card-meta">单位：人民币（元）</span>
          </div>
          <div class="bl-bars">${barsHtml}</div>
        </div>

        <div class="bl-card">
          <div class="bl-card-head">
            <span class="bl-card-title">按模型统计</span>
            <span class="bl-card-meta">点击模型可调整对应单价</span>
          </div>
          <div class="bl-list">${modelsHtml}</div>
        </div>

        <div class="bl-card">
          <div class="bl-card-head">
            <span class="bl-card-title">单价设置 · ${esc(selectedModel)}</span>
            <span class="bl-card-meta">${esc(pickedRate?.label || '默认单价')}（元 / 百万 Tokens）</span>
          </div>
          <form data-bl-rate-form>
            <div class="bl-rate-grid">
              <label class="bl-rate-field">
                <span>输入单价（¥/1M）</span>
                <input type="number" step="0.01" min="0" name="inputPerM" value="${pickedRate?.inputPerM ?? 2}" required />
              </label>
              <label class="bl-rate-field">
                <span>缓存命中（¥/1M）</span>
                <input type="number" step="0.01" min="0" name="cachePerM" value="${pickedRate?.cachePerM ?? 0.4}" required />
              </label>
              <label class="bl-rate-field">
                <span>输出单价（¥/1M）</span>
                <input type="number" step="0.01" min="0" name="outputPerM" value="${pickedRate?.outputPerM ?? 6}" required />
              </label>
            </div>
            <div class="bl-rate-actions">
              ${pickedRate?.isCustom ? '<button type="button" class="bl-btn" data-bl-rate-reset>恢复默认</button>' : ''}
              <button type="submit" class="bl-btn primary">保存单价</button>
            </div>
          </form>
        </div>

        ${
          data.recent?.length
            ? `<div class="bl-card">
          <div class="bl-card-head">
            <span class="bl-card-title">最近调用明细</span>
            <span class="bl-card-meta">最近 ${Math.min(12, data.recent.length)} 次</span>
          </div>
          <div class="bl-list">${recentHtml}</div>
        </div>`
            : ''
        }
      </div>
      <div class="bl-foot">
        <span class="bl-foot-note">说明：费用按 API 返回的真实 Token 用量与当前单价实时计算。</span>
        <button type="button" class="bl-btn danger" data-bl-clear>${clearArmed ? '再点一次确认清空' : '清空账单'}</button>
      </div>`

    panel.querySelector('[data-bl-close]')?.addEventListener('click', close)
    panel.querySelectorAll<HTMLElement>('[data-bl-pick-model]').forEach((row) => {
      row.addEventListener('click', () => {
        selectedModel = row.dataset.blPickModel || selectedModel
        paint(data)
      })
    })
    panel.querySelector<HTMLFormElement>('[data-bl-rate-form]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault()
      const form = ev.currentTarget as HTMLFormElement
      const inputPerM = Number(form.querySelector<HTMLInputElement>('[name=inputPerM]')?.value)
      const cachePerM = Number(form.querySelector<HTMLInputElement>('[name=cachePerM]')?.value)
      const outputPerM = Number(form.querySelector<HTMLInputElement>('[name=outputPerM]')?.value)
      const res = await api.billingSaveRate?.({
        model: selectedModel,
        inputPerM,
        cachePerM,
        outputPerM,
      })
      if (!res?.ok || !res.summary) {
        window.__toast?.(res?.error || '保存单价失败')
        return
      }
      window.__toast?.('已更新「' + selectedModel + '」单价并重算账单')
      paint(res.summary)
    })
    panel.querySelector('[data-bl-rate-reset]')?.addEventListener('click', async () => {
      const res = await api.billingResetRate?.(selectedModel)
      if (res?.ok && res.summary) {
        window.__toast?.('已恢复默认单价')
        paint(res.summary)
      }
    })
    panel.querySelector('[data-bl-clear]')?.addEventListener('click', async () => {
      if (!clearArmed) {
        clearArmed = true
        paint(data)
        window.clearTimeout(clearTimer)
        clearTimer = window.setTimeout(() => {
          clearArmed = false
          paint(data)
        }, 4000)
        return
      }
      clearArmed = false
      window.clearTimeout(clearTimer)
      const res = await api.billingClear?.()
      if (res?.ok && res.summary) {
        window.__toast?.('账单记录已清空')
        paint(res.summary)
      }
    })
  }

  try {
    const summary = await api.billingSummary()
    paint(summary)
  } catch {
    if (panel) {
      panel.innerHTML =
        '<div class="bl-head"><div class="bl-title">费用账单</div><button type="button" class="bl-close" data-bl-close>✕</button></div>' +
        '<div class="bl-empty" style="margin-top:16px">读取账单失败</div>'
      panel.querySelector('[data-bl-close]')?.addEventListener('click', close)
    }
  }
}
