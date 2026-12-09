/**
 * 模型配置面板（P0）。
 *
 * 以前只能有一套 {apiKey, baseUrl, model}，换模型就把原来的覆盖掉。
 * 现在这里可以放多条：DeepSeek 官方、本地 Ollama、中转站…点一下切换。
 *
 * 密钥永不回显（主进程只返回 hasKey），所以密钥框留空 = 不改。
 */
const STYLE_ID = 'models-ui-style'

const CSS = `
.mo-mask {
  position: fixed; inset: 0; z-index: 124; display: grid; place-items: center;
  background: rgba(28, 25, 23, 0.22);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
}
.mo-panel {
  display: flex; flex-direction: column;
  width: min(560px, calc(100vw - 48px));
  max-height: calc(100vh - 80px);
  border-radius: 22px; border: 1px solid #e8e5df;
  background: #ffffff; color: #1c1917; overflow: hidden;
  font-family: "Noto Sans SC", "Segoe UI Variable Display", "PingFang SC", "Microsoft YaHei UI", sans-serif;
  box-shadow: 0 22px 60px -12px rgba(28, 25, 23, 0.16), 0 4px 16px -4px rgba(28, 25, 23, 0.06);
  -webkit-app-region: no-drag;
}
.mo-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
  padding: 24px 26px 14px;
}
.mo-head-l { min-width: 0; }
.mo-title {
  display: block; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.25;
  color: #1c1917;
}
.mo-sub { margin: 5px 0 0; font-size: 12.5px; font-weight: 500; color: #78736c; line-height: 1.4; }
.mo-close {
  width: 32px; height: 32px; flex: none; border: 0; border-radius: 999px;
  display: grid; place-items: center;
  background: #f5f3ee; color: #78736c; cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.mo-close:hover { background: #ebe8e1; color: #1c1917; }
.mo-body { overflow-y: auto; padding: 4px 26px 8px; }
.mo-card {
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
  border-radius: 14px; background: #f8f6f2; border: 1px solid #efece6;
  padding: 14px 18px; margin-bottom: 10px;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.mo-card[data-active] { background: #f8f7f3; border-color: #dce5df; }
.mo-card-main { min-width: 0; flex: 1 1 auto; }
.mo-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mo-card-acts { display: flex; align-items: center; gap: 6px; flex: none; }
.mo-dot { width: 6px; height: 6px; border-radius: 999px; background: #2f4d41; flex: none; }
.mo-name { font-size: 14.5px; font-weight: 700; color: #1c1917; }
.mo-tag {
  font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
  color: #2f4d41; background: #edf3f0;
}
.mo-key-ok { font-size: 11.5px; font-weight: 500; color: #8a857d; }
.mo-key-no {
  font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
  color: #8c6a43; background: #faf5eb; border: 1px solid #ede2ce;
}
.mo-meta { margin-top: 5px; font-size: 12px; color: #8a857d; word-break: break-all; line-height: 1.45; }
.mo-btn {
  height: 30px; padding: 0 14px; border: 1px solid #dfdcd6; border-radius: 999px; cursor: pointer;
  font: inherit; font-size: 12.5px; font-weight: 600;
  background: #ffffff; color: #1c1917;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.mo-btn:hover { background: #f8f7f4; border-color: #cfcbc2; }
.mo-btn.primary { background: #2f4d41; border-color: #2f4d41; color: #ffffff; padding: 0 18px; }
.mo-btn.primary:hover { background: #243d33; border-color: #243d33; }
.mo-btn.danger { color: #b42318; border-color: #f3d6d3; }
.mo-btn.danger:hover { background: #fef2f2; border-color: #eab7b2; }
.mo-form-card {
  border-radius: 14px; background: #f8f6f2; border: 1px solid #efece6;
  padding: 16px 18px; margin-bottom: 10px;
}
.mo-form-title { font-size: 13.5px; font-weight: 700; color: #1c1917; margin-bottom: 10px; }
.mo-field { display: block; margin-top: 10px; }
.mo-label-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 5px; }
.mo-label { display: block; font-size: 12px; font-weight: 600; color: #57534e; margin-bottom: 5px; }
.mo-label-row .mo-label { margin-bottom: 0; }
.mo-input {
  width: 100%; box-sizing: border-box; height: 36px; padding: 0 12px;
  border: 1px solid #e6e2da; border-radius: 10px;
  font: inherit; font-size: 13px; color: #1c1917; background: #ffffff;
  outline: none; transition: border-color 140ms ease, box-shadow 140ms ease;
}
.mo-input:focus { border-color: #2f4d41; box-shadow: 0 0 0 3px rgba(47, 77, 65, 0.12); }
.mo-foot { display: flex; flex-direction: column; gap: 8px; padding: 4px 26px 22px; }
.mo-add-btn {
  width: 100%; height: 42px; border: 1px solid #e8e5df; border-radius: 12px;
  background: #faf9f6; color: #44403c;
  font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.mo-add-btn:hover { background: #f3f1ec; border-color: #d6d1c7; color: #1c1917; }
.mo-status { font-size: 12px; color: #78736c; min-height: 0; }
.mo-status:empty { display: none; }
`

function ensureStyle(): void {
  const existing = document.getElementById(STYLE_ID)
  if (existing) {
    existing.textContent = CSS
    return
  }
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.textContent = CSS
  document.head.appendChild(el)
}

interface ProfileView {
  id: string
  label: string
  baseUrl: string
  model: string
  hasKey: boolean
  useFor: string[]
  active: boolean
}

interface Api {
  modelsList?: () => Promise<{ active: string; profiles: ProfileView[] }>
  modelsSave?: (input: unknown) => Promise<{ active: string; profiles: ProfileView[] }>
  modelsRemove?: (id: string) => Promise<{ active: string; profiles: ProfileView[] }>
  modelsActivate?: (id: string) => Promise<{ active: string; profiles: ProfileView[] }>
}

/**
 * 常见国产模型的 OpenAI 兼容入口。
 *
 * 只做"预填模板"：点一下把 baseUrl / model 填进表单，用户还能改。
 * 因为这些厂商的地址和模型名会变，别写死成唯一选项 ——
 * 表单永远是最终真相，模板只是省打字。
 */
const PRESETS: Array<{ label: string; baseUrl: string; model: string; note?: string }> = [
  { label: 'DeepSeek 官方', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
  { label: 'DeepSeek 推理', baseUrl: 'https://api.deepseek.com', model: 'deepseek-reasoner' },
  { label: '阿里通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { label: '月之暗面 Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-plus' },
  { label: '硅基流动 SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct' },
  { label: '零一万物 Yi', baseUrl: 'https://api.lingyiwanwu.com/v1', model: 'yi-lightning' },
  { label: '阶跃星辰 Step', baseUrl: 'https://api.stepfun.com/v1', model: 'step-1-8k' },
  { label: 'MiniMax', baseUrl: 'https://api.minimax.chat/v1', model: 'abab6.5s-chat' },
  { label: '腾讯混元', baseUrl: 'https://api.hunyuan.cloud.tencent.com/v1', model: 'hunyuan-standard' },
  { label: '讯飞星火', baseUrl: 'https://spark-api-open.xf-yun.com/v1', model: 'generalv3.5' },
  { label: '字节豆包（火山方舟）', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: '（填你的推理接入点 ID）' },
  { label: '本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
  { label: '本地 vLLM / LM Studio', baseUrl: 'http://127.0.0.1:1234/v1', model: 'local-model' },
]

let panel: HTMLElement | null = null

function esc(text: string): string {
  return String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
}

export async function openModelsPanel(): Promise<void> {
  ensureStyle()
  const api = window.costudy as unknown as Api | undefined
  if (!api?.modelsList) {
    window.__toast?.('模型接口不可用')
    return
  }
  if (panel) panel.remove()

  const mask = document.createElement('div')
  mask.className = 'mo-mask'
  mask.innerHTML =
    '<div class="mo-panel" role="dialog" aria-label="模型配置">' +
    '<div class="mo-head"><div class="mo-head-l"><span class="mo-title">模型</span>' +
    '<p class="mo-sub">切换或管理已保存的模型配置</p></div>' +
    '<button class="mo-close" type="button" data-mo-close aria-label="关闭">' +
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>' +
    '<div class="mo-body" data-mo-list><div class="mo-meta">加载中…</div></div>' +
    '<div class="mo-body" data-mo-form style="display:none"></div>' +
    '<div class="mo-foot"><button class="mo-add-btn" type="button" data-mo-add>＋ 新增配置</button>' +
    '<span class="mo-status" data-mo-status></span></div>' +
    '</div>'
  document.body.appendChild(mask)
  panel = mask

  const list = mask.querySelector<HTMLElement>('[data-mo-list]')
  const form = mask.querySelector<HTMLElement>('[data-mo-form]')
  const status = mask.querySelector<HTMLElement>('[data-mo-status]')
  let lastProfiles: ProfileView[] = []

  const setStatus = (text: string): void => {
    if (status) status.textContent = text
  }

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close()
  }
  const close = (): void => {
    mask.remove()
    if (panel === mask) panel = null
    document.removeEventListener('keydown', onKey)
  }
  mask.querySelector('[data-mo-close]')?.addEventListener('click', close)
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close()
  })
  document.addEventListener('keydown', onKey)

  const paint = (data: { active: string; profiles: ProfileView[] }): void => {
    lastProfiles = data.profiles
    if (!list) return
    list.innerHTML = data.profiles
      .map(
        (p) =>
          '<div class="mo-card"' + (p.active ? ' data-active' : '') + '>' +
          '<div class="mo-card-main">' +
          '<div class="mo-row">' +
          (p.active ? '<span class="mo-dot"></span>' : '') +
          '<span class="mo-name">' + esc(p.label) + '</span>' +
          (p.active ? '<span class="mo-tag">当前</span>' : '') +
          (p.hasKey ? '<span class="mo-key-ok">有密钥</span>' : '<span class="mo-key-no">无密钥</span>') +
          '</div>' +
          '<div class="mo-meta">' + esc(p.model) + ' · ' + esc(p.baseUrl) +
          (p.useFor.length ? ' · ' + esc(p.useFor.join('/')) : '') + '</div>' +
          '</div>' +
          '<div class="mo-card-acts">' +
          (p.active ? '' : '<button class="mo-btn" type="button" data-mo-use="' + esc(p.id) + '">用这个</button>') +
          '<button class="mo-btn" type="button" data-mo-edit="' + esc(p.id) + '">编辑</button>' +
          (data.profiles.length > 1 ? '<button class="mo-btn danger" type="button" data-mo-del="' + esc(p.id) + '">删除</button>' : '') +
          '</div>' +
          '</div>',
      )
      .join('')
  }

  const openForm = (profile?: ProfileView): void => {
    if (!form) return
    form.style.display = 'block'
    form.innerHTML =
      '<div class="mo-form-card">' +
      '<div class="mo-form-title">' + (profile ? '编辑配置' : '新增配置') + '</div>' +
      (profile ? '' : '<label class="mo-field"><span class="mo-label">从模板快速添加</span><select class="mo-input" data-fo="preset"><option value="">— 手动填写 —</option>' + PRESETS.map(function (x) { return '<option value="' + x.baseUrl + '|' + x.model + '|' + x.label + '">' + x.label + '</option>' }).join('') + '</select></label>') +
      '<label class="mo-field"><span class="mo-label">名字</span><input class="mo-input" data-fo="label" value="' + esc(profile?.label ?? '') + '" placeholder="例如：DeepSeek 官方 / 本地 Ollama" /></label>' +
      '<label class="mo-field"><span class="mo-label">Base URL</span><input class="mo-input" data-fo="baseUrl" value="' + esc(profile?.baseUrl ?? 'https://api.deepseek.com') + '" /></label>' +
      '<label class="mo-field"><div class="mo-label-row"><span class="mo-label">模型名</span><button type="button" class="mo-btn" data-fo-probe style="height:24px;padding:0 10px;font-size:11.5px">拉取列表</button></div><input class="mo-input" data-fo="model" value="' + esc(profile?.model ?? 'deepseek-flash') + '" /></label>' +
      '<div class="mo-meta" data-fo-models></div>' +
      '<label class="mo-field"><span class="mo-label">API Key</span><input class="mo-input" data-fo="apiKey" type="password" placeholder="' + (profile?.hasKey ? '已配置，留空表示不改' : '本地模型可留空') + '" /></label>' +
      '<div class="mo-row" style="margin-top:14px;justify-content:flex-end">' +
      '<button class="mo-btn" type="button" data-fo-cancel>取消</button>' +
      '<button class="mo-btn primary" type="button" data-fo-save="' + esc(profile?.id ?? '') + '">保存</button></div></div>'
    const presetSel = form.querySelector<HTMLSelectElement>('[data-fo="preset"]')
    presetSel?.addEventListener('change', () => {
      const v = presetSel.value
      if (!v) return
      const parts = v.split('|')
      const set = (name: string, value: string): void => {
        const el = form.querySelector<HTMLInputElement>('[data-fo="' + name + '"]')
        if (el) el.value = value
      }
      set('baseUrl', parts[0] ?? '')
      set('model', parts[1] ?? '')
      set('label', parts[2] ?? '')
    })
    const input = (name: string): string =>
      (form.querySelector<HTMLInputElement>('[data-fo="' + name + '"]')?.value ?? '').trim()
        const probeBtn = form.querySelector<HTMLElement>('[data-fo-probe]')
    const modelsHint = form.querySelector<HTMLElement>('[data-fo-models]')
    probeBtn?.addEventListener('click', () => {
      void (async () => {
        const apiAny = window.costudy as unknown as {
          modelsProbe?: (b: string, k: string) => Promise<{ ok: boolean; models?: string[]; error?: string }>
        }
        if (!apiAny.modelsProbe || !modelsHint) return
        modelsHint.textContent = '拉取中…'
        const key = form.querySelector<HTMLInputElement>('[data-fo="apiKey"]')?.value ?? ''
        const res = await apiAny.modelsProbe(input('baseUrl'), key)
        if (!res.ok) {
          modelsHint.textContent = '拉取失败：' + (res.error ?? '未知原因') + '（有些厂商不开放 /models，手填即可）'
          return
        }
        const ids = res.models ?? []
        if (!ids.length) {
          modelsHint.textContent = '这个服务没返回模型列表，手填吧'
          return
        }
        modelsHint.innerHTML = '<div style="margin-bottom:4px">点一个填入：</div>' + ids.slice(0, 40).map(function (id) {
          return '<button type="button" class="mo-btn" data-pick="' + esc(id) + '" style="margin:0 4px 4px 0">' + esc(id) + '</button>'
        }).join('')
        modelsHint.querySelectorAll<HTMLElement>('[data-pick]').forEach(function (b) {
          b.addEventListener('click', function () {
            const el = form.querySelector<HTMLInputElement>('[data-fo="model"]')
            if (el) el.value = b.dataset.pick ?? ''
          })
        })
      })()
    })
form.querySelector('[data-fo-cancel]')?.addEventListener('click', () => {
      form.style.display = 'none'
    })
    form.querySelector('[data-fo-save]')?.addEventListener('click', () => {
      void (async () => {
        const id = profile?.id
        const keyInput = form.querySelector<HTMLInputElement>('[data-fo="apiKey"]')
        const apiKey = keyInput?.value ? keyInput.value : undefined
        setStatus('保存中…')
        try {
          const next = await api.modelsSave?.({
            id,
            label: input('label') || '未命名配置',
            baseUrl: input('baseUrl'),
            model: input('model'),
            apiKey,
          })
          if (next) {
            paint(next)
            form.style.display = 'none'
            setStatus('已保存')
            window.__toast?.('模型配置已保存')
          }
        } catch (err) {
          setStatus('保存失败：' + (err instanceof Error ? err.message : String(err)))
        }
      })()
    })
  }

  list?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const use = target.closest<HTMLElement>('[data-mo-use]')
    if (use) {
      void api.modelsActivate?.(use.dataset.moUse ?? '').then((next) => {
        if (next) {
          paint(next)
          setStatus('已切换')
        }
      })
      return
    }
    const edit = target.closest<HTMLElement>('[data-mo-edit]')
    if (edit) {
      const hit = lastProfiles.find((p) => p.id === edit.dataset.moEdit)
      if (hit) openForm(hit)
      return
    }
    const del = target.closest<HTMLElement>('[data-mo-del]')
    if (del) {
      void api.modelsRemove?.(del.dataset.moDel ?? '').then((next) => {
        if (next) {
          paint(next)
          setStatus('已删除')
        }
      })
      return
    }
  })

  mask.querySelector('[data-mo-add]')?.addEventListener('click', () => openForm())

  const data = await api.modelsList()
  paint(data)
  window.setTimeout(() => mask.querySelector('[data-mo-add]')?.scrollIntoView({ block: 'nearest' }), 30)
}
