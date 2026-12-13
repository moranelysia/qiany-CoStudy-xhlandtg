import { UI_LIMITS, type UiInput } from '../../../shared/generative-ui'
import paletteCss from './palette.css?raw'
import frameCss from './frame.css?raw'

// This function is bundled application code, serialized into the opaque iframe.
// Model HTML and CSS arrive only through the port. No model JS is run here.
function frameBootstrap(id: string, token: string, maxHtml: number, maxCss: number): void {
  const root = document.getElementById('exercise')!
  const sheet = document.getElementById('model-style')!
  const allowedHtml = new Set('div section article p br h1 h2 h3 h4 ol ul li strong em span small code pre table thead tbody tr th td label button input select option textarea output fieldset legend details summary hr'.split(' '))
  const allowedSvg = new Set('svg g line path circle ellipse rect polygon polyline text tspan title desc'.split(' '))
  const attributes = new Set('id class title role tabindex hidden open type min max step value checked selected disabled readonly placeholder name for data-action aria-label aria-labelledby aria-describedby aria-pressed aria-live aria-valuetext viewbox width height x y x1 x2 y1 y2 cx cy r rx ry d points fill fill-opacity stroke stroke-width stroke-opacity stroke-dasharray transform text-anchor opacity style'.split(' '))
  const inputTypes = new Set(['button', 'checkbox', 'radio', 'range', 'number', 'text'])
  let port: MessagePort | undefined
  let identityListener: ((event: MessageEvent) => void) | undefined

  function post(message: object): void {
    port?.postMessage({ id, token, ...message })
  }

  // Removing a native range (even briefly) ends Chromium's thumb drag.
  // Keep its ancestor chain connected and refresh only the surrounding content.
  let drag: { slider: HTMLInputElement; pointer: number; pending?: string } | undefined
  root.addEventListener('pointerdown', event => {
    const slider = event.target
    if (!drag && event.isPrimary && event.button === 0 && slider instanceof HTMLInputElement && slider.type === 'range')
      drag = { slider, pointer: event.pointerId }
  })
  function release(event?: PointerEvent): void {
    if (!drag || (event && event.pointerId !== drag.pointer)) return
    const pending = drag.pending
    drag = undefined
    if (pending !== undefined) render(pending)
  }
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  window.addEventListener('pointermove', event => { if (drag && !event.buttons) release(event) })
  window.addEventListener('blur', () => release())

  function refreshAround(slider: HTMLInputElement, parts: DocumentFragment): void {
    const matches = (el: HTMLInputElement) => el.dataset.action === slider.dataset.action && el.id === slider.id
    const index = Array.from(root.querySelectorAll<HTMLInputElement>('input[type=range]')).filter(matches).indexOf(slider)
    let fresh: Node | undefined = Array.from(parts.querySelectorAll<HTMLInputElement>('input[type=range]')).filter(matches)[index]
    if (!fresh) return
    // Only reconcile compatible layouts. Defer structural changes until release.
    const path: [Node, Node][] = []
    let live: Node = slider
    while (live !== root && fresh !== parts) {
      if (live.nodeName !== fresh.nodeName) return
      path.push([live, fresh])
      live = live.parentNode!
      fresh = fresh.parentNode!
    }
    if (live !== root || fresh !== parts) return
    for (const [current, next] of path) {
      const parent = current.parentNode!
      while (current.previousSibling) parent.removeChild(current.previousSibling)
      while (current.nextSibling) parent.removeChild(current.nextSibling)
      while (next.previousSibling) parent.insertBefore(next.previousSibling, parent.firstChild)
      while (next.nextSibling) parent.appendChild(next.nextSibling)
    }
  }

  function render(html: string): void {
    const template = document.createElement('template')
    template.innerHTML = html
    const active = document.activeElement
    const focusId = active?.getAttribute('id')
    const focusAction = active?.getAttribute('data-action')
    const focusValue = active?.getAttribute('value')
    let count = 0

    function safeCopy(source: Node, depth: number): Node | null {
      if (++count > 1000 || depth > 30) return null
      if (source.nodeType === Node.TEXT_NODE) return document.createTextNode(source.textContent || '')
      if (!(source instanceof Element)) return null
      const tag = source.localName
      const svg = source.namespaceURI === 'http://www.w3.org/2000/svg'
      if (!(svg ? allowedSvg : allowedHtml).has(tag)) return null
      const target = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag)
      for (const attribute of source.attributes) {
        const name = attribute.name.toLowerCase()
        if (!attributes.has(name) || attribute.value.length > 6000) continue
        if (name === 'data-action' && !/^[\w.:-]{1,64}$/.test(attribute.value)) continue
        if (name === 'tabindex' && !['0', '-1'].includes(attribute.value)) continue
        if (name === 'type' && tag === 'input' && !inputTypes.has(attribute.value.toLowerCase())) continue
        target.setAttribute(attribute.name, attribute.value)
      }
      if (target instanceof HTMLButtonElement) target.type = 'button'
      for (const child of source.childNodes) {
        const safe = safeCopy(child, depth + 1)
        if (safe) target.appendChild(safe)
        if (count > 1000) break
      }
      return target
    }

    const parts = document.createDocumentFragment()
    for (const child of template.content.childNodes) {
      const safe = safeCopy(child, 0)
      if (safe) parts.appendChild(safe)
      if (count > 1000) break
    }
    if (drag) {
      drag.pending = html
      refreshAround(drag.slider, parts)
      return
    }
    root.replaceChildren(parts)
    const replacement = (focusId && document.getElementById(focusId)) ||
      (focusAction && Array.from(root.querySelectorAll('[data-action]')).find((node) =>
        node.getAttribute('data-action') === focusAction && (node.getAttribute('value') === focusValue || (node instanceof HTMLInputElement && node.type === 'range'))))
    if (replacement instanceof HTMLElement && root.contains(replacement)) replacement.focus({ preventScroll: true })
  }

  identityListener = (event: MessageEvent): void => {
    const data = event.data
    if (event.source !== parent || !data || data.type !== 'bind' || data.id !== id || data.token !== token ||
        event.ports.length !== 1 || port) return
    // The controller owns the opposite port. The opaque frame does not accept
    // further window messages from the host or from any other frame.
    window.removeEventListener('message', identityListener!)
    port = event.ports[0]
    port.onmessage = ({ data: packet }: MessageEvent): void => {
      if (!packet || packet.id !== id || packet.token !== token || packet.type !== 'view' ||
          typeof packet.html !== 'string' || packet.html.length > maxHtml) return
      if (typeof packet.css === 'string' && packet.css.length <= maxCss) sheet.textContent = packet.css
      if (typeof packet.dark === 'boolean') document.documentElement.dataset.theme = packet.dark ? 'dark' : 'light'
      render(packet.html)
      if (packet.trial === true) {
        const visible = (node: Element) => node.getBoundingClientRect().width > 0 &&
          node.getBoundingClientRect().height > 0 && getComputedStyle(node).visibility !== 'hidden'
        const controls = Array.from(root.querySelectorAll('button[data-action],input[data-action],select[data-action],textarea[data-action]'))
        const enabled = controls.filter(el => visible(el) && !el.matches(':disabled'))
        const first = enabled.find(el => !/reset|restart|pause|back|prev|clear/i.test(el.getAttribute('data-action') ?? '')) ?? enabled[0]
        const blank = Array.from(root.querySelectorAll('svg')).some(svg => visible(svg) &&
          !svg.querySelector('line,path,rect,circle,ellipse,polygon,polyline,text'))
        post({ type: 'inspection', usable: !!first && !blank })
        // Exercise one control only in the disposable trial, never in the student's card.
        if (first instanceof HTMLButtonElement) first.click()
        else if (first instanceof HTMLInputElement && first.type === 'range') {
          const old = first.value
          try { first.stepUp(); if (first.value === old) first.stepDown() } catch { /* step=any */ }
          first.dispatchEvent(new Event('input', { bubbles: true }))
        } else if (first) first.dispatchEvent(new Event('change', { bubbles: true }))
      }
    }
    post({ type: 'bound' })
    new ResizeObserver(() => {
      post({ type: 'size', height: Math.ceil(root.getBoundingClientRect().height) })
    }).observe(root)
  }
  window.addEventListener('message', identityListener)

  for (const type of ['click', 'input', 'change'] as const) {
    root.addEventListener(type, (event) => {
      const control = (event.target as Element | null)?.closest?.('[data-action]')
      if (!(control instanceof HTMLElement) || !root.contains(control)) return
      if (type === 'click' && !(control instanceof HTMLButtonElement)) return
      if (type === 'input' && control instanceof HTMLInputElement && ['radio', 'checkbox'].includes(control.type)) return
      const action = control.dataset.action
      if (!action) return
      let value = ''
      if ('value' in control && typeof control.value === 'string') value = control.value.slice(0, 300)
      if (control instanceof HTMLInputElement && control.type === 'checkbox') value = String(control.checked)
      post({ type: 'event', event: { type, action, value, range: control instanceof HTMLInputElement && control.type === 'range',
        initial: control instanceof HTMLInputElement && control.type === 'range' && control.defaultValue !== ''
          ? Number(control.defaultValue) : undefined } })
    })
  }
}

export function openActivityFrame(
  id: string,
  title: string,
  onInput: (event: UiInput) => void,
  onBound: () => void,
  inspect?: (usable: boolean) => void,
): { element: HTMLIFrameElement; view: (html: string, css?: string) => void; dispose: () => void } {
  const token = crypto.randomUUID()
  const channel = new MessageChannel()
  const frame = document.createElement('iframe')
  frame.title = title
  frame.sandbox.add('allow-scripts')
  frame.referrerPolicy = 'no-referrer'
  frame.allow = "camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; payment 'none'"
  let closed = false
  frame.addEventListener('load', () => {
    if (!closed) frame.contentWindow?.postMessage({ id, token, type: 'bind' }, '*', [channel.port2])
  }, { once: true })
  channel.port1.onmessage = ({ data }: MessageEvent): void => {
    if (closed || !data || data.id !== id || data.token !== token) return
    if (data.type === 'inspection' && inspect) inspect(data.usable === true)
    else if (data.type === 'bound') onBound()
    else if (data.type === 'size' && Number.isFinite(data.height)) {
      const height = Math.min(620, Math.max(88, Math.ceil(data.height) + 2))
      if (frame.height !== String(height)) frame.height = String(height)
    } else if (data.type === 'event') {
      const input = data.event
      if (input && ['click', 'input', 'change'].includes(input.type) && typeof input.action === 'string' &&
          /^[\w.:-]{1,64}$/.test(input.action) && typeof input.value === 'string' && input.value.length <= 300) {
        onInput({ type: input.type, action: input.action, value: input.value, range: input.range === true,
          initial: Number.isFinite(input.initial) ? input.initial : undefined })
      }
    }
  }
  const csp = "default-src 'none'; script-src 'nonce-" + token + "'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; connect-src 'none'; frame-src 'none'; worker-src 'none'"
  frame.srcdoc = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="' + csp + '">' +
    '<style id="model-style"></style><style>' + paletteCss + '\n' + frameCss + '</style><main id="exercise"></main>' +
    '<script nonce="' + token + '">(' + frameBootstrap.toString() + ')(' + [id, token, UI_LIMITS.html, UI_LIMITS.css].map((value) => JSON.stringify(value)).join(',') + ')</script>'
  return {
    element: frame,
    view: (html, css) => channel.port1.postMessage({ id, token, type: 'view', html, css, trial: !!inspect,
      dark: document.documentElement.dataset.theme === 'dark' }),
    dispose: () => {
      closed = true
      channel.port1.close()
      channel.port2.close()
      frame.remove()
    },
  }
}
