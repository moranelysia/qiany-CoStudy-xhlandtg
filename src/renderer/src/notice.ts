type Options = {
  key?: string
  duration?: number
  action?: { label: string; run: () => void }
}

const active = new Map<string, { row: HTMLElement; timer: number }>()

export function dismissNotice(key: string): void {
  const item = active.get(key)
  if (!item) return
  active.delete(key)
  window.clearTimeout(item.timer)
  item.row.inert = true
  item.row.classList.add('leaving')
  window.setTimeout(() => item.row.remove(), 220)
}

export function notify(message: string, options: Options = {}): void {
  const host = document.getElementById('toasts')
  const text = typeof message === 'string' ? message.trim() : ''
  if (!host || !text) return
  const key = options.key ?? 'message:' + text
  const existing = active.get(key)
  const row = existing?.row ?? document.createElement('div')
  if (existing) window.clearTimeout(existing.timer)
  else {
    if (active.size >= 3) {
      const oldest = [...active.keys()].find(k => k.startsWith('message:')) ?? [...active.keys()][0]
      dismissNotice(oldest)
    }
    row.className = 'notice-row'
    row.innerHTML = '<div><div class="toast"><span></span></div></div>'
    host.appendChild(row)
  }
  const card = row.querySelector<HTMLElement>('.toast')!
  const label = card.querySelector('span')!
  if (label.textContent !== text) label.textContent = text
  card.querySelector('button')?.remove()
  const action = options.action
  if (action) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = action.label
    button.onclick = () => {
      dismissNotice(key)
      action.run()
    }
    card.appendChild(button)
  }
  label.classList.toggle('scrollable', label.scrollHeight > label.clientHeight)
  const timer = window.setTimeout(() => dismissNotice(key), options.duration ?? Math.min(9000, 2600 + text.length * 45))
  active.set(key, { row, timer })
}
