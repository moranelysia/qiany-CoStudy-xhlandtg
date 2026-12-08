import type { LabPreviewRequest, LabPreviewResult } from '../../shared/lab-preview'

export function mountLabPreview(
  dialog: HTMLDialogElement,
  preview: (request: LabPreviewRequest) => Promise<LabPreviewResult>,
): (() => void) | undefined {
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('[data-lab-kind]')]
  const forces = dialog.querySelector<HTMLElement>('[data-lab-forces]')
  const circuit = dialog.querySelector<HTMLElement>('[data-lab-circuit]')
  const angle = dialog.querySelector<HTMLInputElement>('input[type="range"]')
  const reading = dialog.querySelector<HTMLOutputElement>('output')
  const wiring = dialog.querySelector<HTMLSelectElement>('select')
  const diagram = dialog.querySelector<HTMLImageElement>('img')
  const status = dialog.querySelector<HTMLElement>('[data-lab-status]')
  const retry = dialog.querySelector<HTMLButtonElement>('[data-lab-retry]')
  if (!forces || !circuit || !angle || !reading || !wiring || !diagram || !status || !retry) return

  let kind: LabPreviewRequest['kind'] = 'forces'
  let timer: number | undefined
  let revision = 0

  const draw = async (requestId: number): Promise<void> => {
    const request: LabPreviewRequest =
      kind === 'forces'
        ? { kind, theta: Number(angle.value) }
        : { kind, voltmeter: wiring.value === 'series' ? 'series' : 'parallel' }
    const result = await preview(request).catch(() => ({ ok: false as const, error: '无法连接实验服务，请重试。' }))
    if (requestId !== revision || !dialog.open) return
    if (!result.ok) {
      diagram.hidden = true
      status.textContent = result.error
      retry.hidden = false
      return
    }
    diagram.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(result.svg)
    diagram.alt = request.kind === 'forces' ? '斜面受力分析图' : '伏安法测电阻电路图'
    diagram.hidden = false
    if (!result.valid) {
      status.textContent = result.issues.join('；') || '这组参数未通过校验。'
      return
    }
    status.textContent = request.kind === 'circuit'
      ? '接法正确。电流表串联，电压表并联在待测电阻两端。'
      : result.summary || '受力图已更新。'
  }

  const refresh = (delayMs = 0): void => {
    window.clearTimeout(timer)
    const requestId = ++revision
    status.textContent = '正在用本地实验插件生成图示…'
    retry.hidden = true
    if (delayMs) timer = window.setTimeout(() => { void draw(requestId) }, delayMs)
    else void draw(requestId)
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const next = button.dataset.labKind === 'circuit' ? 'circuit' : 'forces'
      if (next === kind) return
      kind = next
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button))
      forces.hidden = kind !== 'forces'
      circuit.hidden = kind !== 'circuit'
      diagram.hidden = true
      refresh()
    })
  }
  angle.addEventListener('input', () => {
    reading.value = angle.value + '°'
    refresh(120)
  })
  wiring.addEventListener('change', () => refresh())
  retry.addEventListener('click', () => refresh())
  dialog.addEventListener('close', () => {
    ++revision
    window.clearTimeout(timer)
  })

  return () => {
    if (dialog.open) return
    diagram.hidden = true
    dialog.showModal()
    refresh()
  }
}
