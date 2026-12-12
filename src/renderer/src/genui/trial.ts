import type { UiTrial } from '../../../shared/generative-ui'
import { openActivityFrame } from './frame'

// Separate QuickJS runtime, message port and opaque frame. Never call the record API.
export async function trial({ module, state }: UiTrial): Promise<string> {
  const { createActivityWorker } = await import('./worker-entry')
  return new Promise(resolve => {
    const worker = createActivityWorker()
    let html = module.html, bound = false, ready = false, sent = false
    let clicked = false, effect = false
    const frame = openActivityFrame(module.id, module.title, event => {
      if (sent) return
      sent = true
      clicked = event.type === 'click' && !/reset|restart|pause|back|prev|clear/i.test(event.action)
      worker.postMessage({ id: module.id, type: 'event', event })
    }, () => { bound = true; draw() }, usable => { if (!usable) finish('controls') })
    function draw() { if (ready && bound) frame.view(html, module.css) }
    function finish(result: string) {
      clearTimeout(timer)
      worker.terminate()
      frame.dispose()
      resolve(result)
    }
    const timer = setTimeout(() => finish('timeout'), 5000)
    frame.element.style.cssText = 'position:fixed;left:-5000px;top:0;width:600px;height:480px;pointer-events:none'
    frame.element.inert = true
    document.body.append(frame.element)
    worker.onerror = () => finish('unavailable')
    worker.onmessage = ({data}) => {
      if (data?.id !== module.id) return
      if (data.type === 'error') finish(data.repair === 'browser-api' ? 'browser-api' : 'script')
      if (sent && data.type === 'update') effect = true
      if (data.type === 'update' && typeof data.html === 'string') html = data.html
      if (data.type === 'ready') {
        if (!data.listens) return finish('listener')
        ready = true
        draw()
      }
      if (sent && data.type === 'ack') finish(clicked && !effect && !data.animated ? 'controls' : 'ok')
    }
    worker.postMessage({ id: module.id, type: 'start', js: module.js, state })
  })
}
