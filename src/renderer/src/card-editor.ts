/**
 * 角色卡编辑器（阶段 3.2）+ 全字段自动保存。
 *
 * 角色工坊里的全部编辑项（身份、角色卡文本、适龄、12 维性格滑条、讲解比例、
 * 学段 / 出题频率 / 错误处理）都会通过防抖自动保存，并在失焦、切换角色、
 * 切换页面或窗口关闭前立即落盘。
 */
import { readStudioRolePatch } from './studio-role'
import { syncCardsToRail, syncDimsFromCard, syncIdentityInputs, syncPreviewReplyName } from './cards-ui'

export interface CardDetailLike {
  id: string
  name: string
  emoji: string
  address: string
  description: string
  personality: string
  scenario: string
  firstMes: string
  mesExample: string
  systemPrompt: string
  postHistoryInstructions: string
  style: string
  rules: string
  behavior: string
  opening: string
  ageRating: string
  dims: Record<string, number>
}

interface CardsApi {
  list: () => Promise<Array<{ id: string; name: string; isActive: boolean }>>
  get: (id: string) => Promise<CardDetailLike | null>
  create: (name?: string, patch?: Record<string, unknown>) => Promise<{ id: string } | null>
  duplicate: (id: string) => Promise<unknown>
  remove: (id: string) => Promise<boolean>
  setActive: (id: string) => Promise<boolean>
  importJson: (text: string) => Promise<{ ok: boolean; error?: string }>
  exportJson: (id: string) => Promise<string | null>
  save: (id: string, patch: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>
}

function api(): CardsApi | null {
  const w = window as unknown as { costudy?: { cards?: CardsApi } }
  return w.costudy?.cards ?? null
}

const STYLE_ID = 'card-editor-style'

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
/* 显式一列：不给 grid-template-columns 时隐式列按 max-content 算，
   删掉 .ce-two 包装后（2026-11-02 去掉头像 emoji 那一格）多行框会被挤成窄条 */
.ce-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin-top: 10px; }
.ce-row { display: block; }
.ce-row > span, .ce-field-head { font-size: 12px; color: var(--label-2); margin-bottom: 4px; }
.ce-row > span { display: block; }
.ce-field-head { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
/* 内容超出折叠高度时，可以直接在框内滚动，也可以展开。 */
.ce-row textarea {
  display: block; width: 100%; min-height: 54px; resize: none; overflow-y: auto; box-sizing: border-box;
  scrollbar-width: thin;
  padding: 8px 10px; border-radius: 14px; font: inherit; font-size: 13px; line-height: 1.5;
  color: inherit; border: 0; background: rgba(255,255,255,.55);
  box-shadow: 0 1px 2px rgba(92,118,152,.10);
}
.ce-row textarea:focus { outline: none; background: rgba(255,255,255,.8); box-shadow: 0 0 0 3px rgba(10,132,255,.16); }
.ce-expand {
  flex: none; padding: 0 5px;
  border: 0; border-radius: 999px; cursor: pointer;
  font: inherit; font-size: 12px; font-weight: 600; color: #0a5cc4;
  background: rgba(10,132,255,.10);
}
.ce-expand:hover { background: rgba(10,132,255,.18); }
.ce-expand[hidden] { display: none; }
.ce-two { display: grid; grid-template-columns: 92px 1fr; gap: 10px; }
.ce-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.ce-status { margin-top: 10px; font-size: 12px; color: var(--label-2); min-height: 16px; }
.ce-status[data-dirty] { color: #b45309; }
.ce-status[data-saved] { color: #2f4d41; }
.card-editor details > summary { cursor: pointer; font-size: 12px; color: var(--label-2); margin-top: 8px; }
`
  document.head.appendChild(style)
}

function field(label: string, key: keyof CardDetailLike, value: string, hint?: string): string {
  const safe = value.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] ?? c)
  return `
  <div class="ce-row">
    <div class="ce-field-head">
      <span>${label}${hint ? ' · ' + hint : ''}</span>
      <button type="button" class="ce-expand" data-ce-expand aria-expanded="false" hidden>展开</button>
    </div>
    <textarea data-ce="${key}" aria-label="${label}" rows="2">${safe}</textarea>
  </div>`
}

function autoSizeTextarea(el: HTMLTextAreaElement): void {
  const expanded = el.dataset.ceExpanded === '1'
  const scrollTop = el.scrollTop
  const style = getComputedStyle(el)
  const line = parseFloat(style.lineHeight) || 20
  const collapsedHeight = parseFloat(style.getPropertyValue('--ce-collapsed-height'))
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
  const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
  const cap = Math.ceil(line * 5 + padding + border)
  el.style.height = '0px'
  const full = el.scrollHeight + border
  const compact = Number.isFinite(collapsedHeight) ? collapsedHeight : Math.min(full, cap)
  el.style.height = (expanded ? Math.max(full, compact) : compact) + 'px'
  el.scrollTop = scrollTop
  const btn = el.parentElement?.querySelector<HTMLElement>('[data-ce-expand]')
  if (!btn) return
  const overflows = el.scrollHeight > el.clientHeight + 1
  btn.hidden = !overflows && !expanded
  btn.setAttribute('aria-expanded', String(expanded))
  btn.textContent = expanded ? '收起' : '展开'
}

export async function mountCardEditor(): Promise<boolean> {
  const cards = api()
  const host = document.querySelector<HTMLElement>('.v-studio main')
  if (!cards || !host) return false
  if (host.querySelector('[data-ce-root]')) return true

  ensureStyle()

  let activeId = ''
  const resolveActiveId = async (): Promise<string> => {
    const list = await cards.list()
    activeId = (list.find((c) => c.isActive) ?? list[0])?.id ?? ''
    return activeId
  }
  await resolveActiveId()
  const card = activeId ? await cards.get(activeId) : null
  if (!host.isConnected || host.querySelector('[data-ce-root]')) return false

  const section = document.createElement('section')
  section.className = 'panel card card-editor'
  section.dataset.ceRoot = '1'
  section.innerHTML = `
    <div class="panel-head">
      <span class="panel-name">角色卡</span>
      <span class="ce-actions">
        <button class="btn sm" data-ce-act="new">新建</button>
        <button class="btn sm" data-ce-act="dup">复制</button>
        <button class="btn sm" data-ce-act="del">删除</button>
        <button class="btn sm" data-ce-act="import">导入</button>
        <button class="btn sm" data-ce-act="export">导出</button>
        <button class="btn sm primary" data-ce-act="save">保存</button>
      </span>
    </div>
    <div class="ce-grid">
      <label class="ce-row"><span>适龄</span>
        <select class="input" data-ce="ageRating">
          <option value="all-ages">全年龄</option>
          <option value="teen">青少年</option>
          <option value="adult">成人</option>
        </select>
      </label>
      ${field('性格特质', 'personality', card?.personality ?? '', '写行为倾向，别堆形容词')}
      ${field('来历 / 背景', 'description', card?.description ?? '')}
      ${field('开场白', 'opening', card?.opening ?? '')}
    </div>
    <div class="ce-adv" data-ce-adv>
      <button type="button" class="ce-adv-toggle" data-ce-adv-toggle aria-expanded="false">
        <span class="ce-adv-title"><strong data-ce-adv-label>展开高级设定</strong><span class="ce-adv-sep">·</span><span class="ce-adv-desc">情境 / 说话风格 / 伴学守则 / 在场的样子</span></span>
        <svg class="ce-adv-chev" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
      </button>
      <div class="ce-adv-body">
        <div class="ce-grid ce-adv-grid">
          ${field('情境', 'scenario', card?.scenario ?? '')}
          ${field('说话风格', 'style', card?.style ?? '')}
          ${field('伴学守则', 'rules', card?.rules ?? '')}
          ${field('在场的样子', 'behavior', card?.behavior ?? '')}
        </div>
      </div>
    </div>
    <div class="ce-status" data-ce-status aria-live="polite"></div>
  `

  const identity = [...host.querySelectorAll('section.panel')].find((el) =>
    el.textContent?.includes('身份'),
  )
  if (identity?.parentElement === host) identity.after(section)
  else host.appendChild(section)

  const status = section.querySelector<HTMLElement>('[data-ce-status]')
  const setStatus = (text: string, dirty = false, saved = false): void => {
    if (!status) return
    status.textContent = text
    status.toggleAttribute('data-dirty', dirty)
    status.toggleAttribute('data-saved', !dirty && saved)
  }
  setStatus(card ? '已载入「' + card.name + '」 · 修改会自动保存' : '还没有角色卡，点「新建角色」开始')

  if (card) {
    const select = section.querySelector<HTMLSelectElement>('[data-ce="ageRating"]')
    if (select) select.value = card.ageRating
  }

  const studio = host.closest<HTMLElement>('.studio-editor')
  let targetCardId = card?.id || activeId
  const values: Record<string, string> = {}
  const ac = new AbortController()
  let autoTimer = 0
  let isDirty = false
  let saveQueue = Promise.resolve(true)
  let revision = 0
  let saving = 0
  let safeToClose = false

  const collectPatch = (): Record<string, unknown> => {
    const patch: Record<string, unknown> = studio ? readStudioRolePatch(studio) : { ...values }
    for (const [k, v] of Object.entries(values)) patch[k] = v
    const nameInput = studio?.querySelector<HTMLInputElement>('[data-in="name"]')
    const nickInput = studio?.querySelector<HTMLInputElement>('[data-in="nickname"]')
    const phraseInput = studio?.querySelector<HTMLInputElement>('[data-in="catchphrase"]')
    if (nameInput) patch.name = nameInput.value.trim()
    if (nickInput) patch.address = nickInput.value.trim()
    if (phraseInput) patch.catchphrase = phraseInput.value.trim()
    return patch
  }

  const saveNow = async (opts: { manual?: boolean; quiet?: boolean } = {}): Promise<boolean> => {
    const { manual = false, quiet = false } = opts
    if (autoTimer) {
      window.clearTimeout(autoTimer)
      autoTimer = 0
    }
    if (!manual && !isDirty) return saveQueue
    const savingRevision = revision
    const patch = collectPatch()
    isDirty = false
    const failed = (detail: string): false => {
      if (savingRevision === revision) {
        isDirty = true
        if (section.isConnected) setStatus(detail, true)
      }
      return false
    }
    // Capture fields synchronously before navigation and write snapshots in their original order.
    saving += 1
    saveQueue = saveQueue.then(async () => {
      try {
        if (!targetCardId) {
          const created = await cards.create(String(patch.name || '新角色'), patch)
          if (!created?.id) return failed('保存失败：无法新建角色')
          targetCardId = created.id
          if (section.isConnected) await syncCardsToRail()
        } else {
          const result = await cards.save(targetCardId, patch)
          if (!result.ok) return failed('保存失败：' + (result.error ?? '未知原因'))
        }
        if (section.isConnected && savingRevision === revision) {
          const nextName = typeof patch.name === 'string' ? patch.name : ''
          if (nextName) {
            const railCard = Array.from(studio?.querySelectorAll<HTMLElement>('[data-card]') ?? [])
              .find((node) => node.dataset.card === targetCardId)
            const railName = railCard?.querySelector<HTMLElement>('.card-name')
            if (railName && railName.textContent !== nextName) railName.textContent = nextName
          }
          setStatus(manual ? '已保存' : '已自动保存', false, true)
          if (manual && !quiet) window.__toast?.('角色已保存')
        }
        return true
      } catch {
        return failed('保存失败，请重试')
      } finally {
        saving -= 1
      }
    })
    return saveQueue
  }

  const scheduleAutoSave = (delay = 450): void => {
    if (window.__ceHydrating || document.documentElement.dataset.platform === 'web') return
    revision += 1
    isDirty = true
    setStatus('正在自动保存…', true)
    if (autoTimer) window.clearTimeout(autoTimer)
    autoTimer = window.setTimeout(() => {
      autoTimer = 0
      void saveNow({ manual: false })
    }, delay)
  }

  const flushSelf = (): Promise<boolean> => saveNow({ manual: false, quiet: true })
  window.__costudyFlushCardAutoSave = flushSelf

  const cleanupAutoSave = (): void => {
    if (autoTimer) {
      window.clearTimeout(autoTimer)
      autoTimer = 0
    }
    ac.abort()
    if (window.__costudyFlushCardAutoSave === flushSelf) {
      window.__costudyFlushCardAutoSave = null
    }
  }

  section.querySelectorAll<HTMLTextAreaElement | HTMLInputElement | HTMLSelectElement>('[data-ce]').forEach((el) => {
    const key = el.dataset.ce ?? ''
    values[key] = el.value
    el.addEventListener(
      'input',
      () => {
        if (window.__ceHydrating) return
        values[key] = el.value
        if (el instanceof HTMLTextAreaElement) autoSizeTextarea(el)
        scheduleAutoSave(450)
      },
      { signal: ac.signal },
    )
    el.addEventListener(
      'change',
      () => {
        if (window.__ceHydrating) return
        values[key] = el.value
        scheduleAutoSave(80)
      },
      { signal: ac.signal },
    )
  })

  if (studio) {
    studio.addEventListener(
      'input',
      (ev) => {
        if (window.__ceHydrating) return
        const target = ev.target
        if (!(target instanceof HTMLElement)) return
        if (target.matches('[data-in]')) scheduleAutoSave(450)
        else if (target.matches('[data-slider]')) scheduleAutoSave(220)
      },
      { signal: ac.signal },
    )
    studio.addEventListener(
      'change',
      (ev) => {
        if (window.__ceHydrating) return
        const target = ev.target
        if (!(target instanceof HTMLElement)) return
        if (target.matches('[data-slider]')) scheduleAutoSave(60)
      },
      { signal: ac.signal },
    )
    studio.addEventListener(
      'click',
      (ev) => {
        if (window.__ceHydrating) return
        const target = ev.target
        if (!(target instanceof HTMLElement)) return
        if (target.closest('[data-segmented] [data-value]') || target.closest('[data-neutral]')) {
          queueMicrotask(() => scheduleAutoSave(80))
        }
      },
      { signal: ac.signal },
    )
    studio.addEventListener(
      'focusout',
      (ev) => {
        const target = ev.target
        if (target instanceof HTMLElement && target.matches('[data-in], [data-ce]') && isDirty) {
          void saveNow({ manual: false })
        }
      },
      { signal: ac.signal },
    )
  }

  window.addEventListener(
    'beforeunload',
    (event) => {
      if (safeToClose || (!isDirty && !saving) || !window.costudy?.close) return
      event.preventDefault()
      event.returnValue = false
      void flushSelf().then((ok) => {
        if (!ok || isDirty || saving) return
        safeToClose = true
        window.costudy?.close()
      })
    },
    { signal: ac.signal },
  )

  section.querySelectorAll<HTMLTextAreaElement>('textarea[data-ce]').forEach((el) => {
    autoSizeTextarea(el)
    const btn = el.parentElement?.querySelector<HTMLElement>('[data-ce-expand]')
    btn?.addEventListener('click', (ev) => {
      ev.preventDefault()
      el.dataset.ceExpanded = el.dataset.ceExpanded === '1' ? '0' : '1'
      autoSizeTextarea(el)
    })
  })

  let editorWidth = 0
  const observer = new ResizeObserver(([entry]) => {
    if (!section.isConnected) {
      observer.disconnect()
      cleanupAutoSave()
      return
    }
    if (entry.contentRect.width === editorWidth) return
    editorWidth = entry.contentRect.width
    section.querySelectorAll<HTMLTextAreaElement>('textarea[data-ce]').forEach(autoSizeTextarea)
  })
  observer.observe(section)

  const advBox = section.querySelector<HTMLElement>('[data-ce-adv]')
  const advToggle = section.querySelector<HTMLButtonElement>('[data-ce-adv-toggle]')
  const advLabel = section.querySelector<HTMLElement>('[data-ce-adv-label]')
  if (advBox && advToggle) {
    const applyAdv = (open: boolean): void => {
      advBox.classList.toggle('is-open', open)
      advToggle.setAttribute('aria-expanded', open ? 'true' : 'false')
      if (advLabel) advLabel.textContent = open ? '收起高级设定' : '展开高级设定'
      if (open) {
        window.requestAnimationFrame(() => {
          advBox.querySelectorAll<HTMLTextAreaElement>('textarea[data-ce]').forEach(autoSizeTextarea)
        })
      }
    }
    let initOpen = false
    try {
      initOpen = window.localStorage.getItem('costudy:ce-adv-open') === '1'
    } catch {
      /* ignore */
    }
    applyAdv(initOpen)
    advToggle.addEventListener('click', () => {
      const next = !advBox.classList.contains('is-open')
      try {
        window.localStorage.setItem('costudy:ce-adv-open', next ? '1' : '0')
      } catch {
        /* ignore */
      }
      applyAdv(next)
    })
  }

  section.querySelector('[data-ce-act="save"]')?.addEventListener('click', () => {
    void (async () => {
      const ok = await saveNow({ manual: true })
      if (ok) await syncPreviewReplyName()
    })()
  })

  const refresh = async (): Promise<void> => {
    await syncCardsToRail()
    await syncIdentityInputs()
    await syncDimsFromCard()
    await syncPreviewReplyName()
    window.dispatchEvent(new CustomEvent('costudy:card-changed'))
  }

  section.querySelector('[data-ce-act="new"]')?.addEventListener('click', () => {
    void (async () => {
      if (!(await flushSelf())) return
      const created = await cards.create('新角色')
      if (!created || !(await cards.setActive(created.id))) {
        setStatus('新建角色失败', true)
        return
      }
      setStatus('已新建')
      await refresh()
    })()
  })

  section.querySelector('[data-ce-act="dup"]')?.addEventListener('click', () => {
    void (async () => {
      const id = await resolveActiveId()
      if (!id) return
      if (!(await flushSelf())) return
      if (!(await cards.duplicate(id))) {
        setStatus('复制角色失败', true)
        return
      }
      setStatus('已复制')
      await refresh()
    })()
  })

  section.querySelector('[data-ce-act="del"]')?.addEventListener('click', () => {
    void (async () => {
      const id = await resolveActiveId()
      if (!id) return
      const ok = window.confirm('删除这张角色卡？这个操作不能撤销。')
      if (!ok) return
      if (!(await flushSelf())) return
      await cards.remove(id)
      setStatus('已删除')
      await refresh()
    })()
  })

  section.querySelector('[data-ce-act="export"]')?.addEventListener('click', () => {
    void (async () => {
      const id = await resolveActiveId()
      if (!id) return
      if (!(await flushSelf())) return
      const text = await cards.exportJson(id)
      if (!text) return
      try {
        await navigator.clipboard.writeText(text)
        setStatus('已复制到剪贴板（chara_card_v2）')
      } catch {
        window.prompt('导出内容（手动复制）：', text)
      }
    })()
  })

  section.querySelector('[data-ce-act="import"]')?.addEventListener('click', () => {
    void (async () => {
      let text = ''
      try {
        text = await navigator.clipboard.readText()
      } catch {
        text = window.prompt('粘贴角色卡 JSON：', '') ?? ''
      }
      if (!text.trim()) {
        setStatus('剪贴板里没有内容')
        return
      }
      if (!(await flushSelf())) return
      const result = await cards.importJson(text)
      if (result.ok) {
        setStatus('已导入')
        await refresh()
      } else {
        setStatus('导入失败：' + (result.error ?? '未知原因'), true)
      }
    })()
  })

  window.addEventListener(
    'costudy:card-changed',
    () => {
      cleanupAutoSave()
      if (!section.isConnected) return
      section.remove()
      void mountCardEditor()
    },
    { once: true, signal: ac.signal },
  )

  if (window.costudy?.rolePromptPreview) {
    host.dispatchEvent(new Event('costudy:role-fields-loaded', { bubbles: true }))
  }

  return true
}
