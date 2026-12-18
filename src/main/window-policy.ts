import { ipcMain, type IpcMainInvokeEvent, type WebContents, type Session } from 'electron'

const entries = new WeakMap<WebContents, string>()
const configured = new WeakSet<Session>()
const microphone = new WeakMap<WebContents, number>()

function matches(wc: WebContents, url: string): boolean {
  return !!url && entries.get(wc) === url.split('#')[0]
}

function trusted(event: Electron.IpcMainEvent | IpcMainInvokeEvent): boolean {
  const wc = event.sender
  return !wc.isDestroyed() && event.senderFrame === wc.mainFrame && matches(wc, wc.getURL())
}

// Bound structured-clone payloads before dispatch. Domain handlers still validate their own fields.
function validArgs(args: unknown[]): boolean {
  let nodes = 100000
  let remaining = 32 * 1024 * 1024
  function visit(value: unknown, depth: number): boolean {
    if (--nodes < 0 || depth > 32) return false
    if (value == null || typeof value === 'boolean') return true
    if (typeof value === 'number') return Number.isFinite(value)
    if (typeof value === 'string') return (remaining -= value.length) >= 0
    if (Array.isArray(value)) return value.length <= nodes && value.every(v => visit(v, depth + 1))
    if (typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return false
    return Object.entries(value).every(([key, item]) => key.length <= 1024 &&
      !['__proto__', 'constructor', 'prototype'].includes(key) && visit(item, depth + 1))
  }
  return args.length <= 16 && visit(args, 0)
}

export const trustedIpc: Pick<typeof ipcMain, 'handle'> = {
  handle(channel, handler) {
    ipcMain.handle(channel, (event, ...args) => {
      if (!trusted(event) || !validArgs(args)) throw new Error('请求来源或参数无效')
      return handler(event, ...args)
    })
  },
}

ipcMain.on('mic:gesture', event => {
  if (trusted(event)) microphone.set(event.sender, Date.now() + 15000)
})

export function canRecord(wc: WebContents | null, url: string | undefined): boolean {
  return !!wc && !wc.isDestroyed() && matches(wc, wc.getURL()) && matches(wc, url || '') &&
    (microphone.get(wc) ?? 0) > Date.now()
}

export function protectWindow(wc: WebContents, entry: string): void {
  entries.set(wc, entry.split('#')[0])
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.on('will-attach-webview', e => e.preventDefault())
  wc.on('will-navigate', e => e.preventDefault())
  wc.on('will-redirect', e => e.preventDefault())
  wc.on('will-frame-navigate', e => {
    if (e.isMainFrame || !['about:srcdoc', 'about:blank'].includes(e.url)) e.preventDefault()
  })
  wc.on('did-start-navigation', e => { if (e.isMainFrame) microphone.delete(wc) })
  const session = wc.session
  if (configured.has(session)) return
  configured.add(session)
  session.setPermissionCheckHandler((source, permission, _origin, details) => {
    if (!source || !matches(source, source.getURL()) || details.embeddingOrigin) return false
    if (permission === 'clipboard-sanitized-write') return matches(source, details.requestingUrl || '')
    return permission === 'media' && details.mediaType === 'audio' && canRecord(source, details.requestingUrl)
  })
  session.setPermissionRequestHandler((source, permission, respond, details) => {
    if (!source || !details.isMainFrame || !matches(source, details.requestingUrl)) return respond(false)
    if (permission === 'clipboard-sanitized-write') return respond(true)
    const audio = permission === 'media' && 'mediaTypes' in details &&
      details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'audio' && canRecord(source, details.requestingUrl)
    if (audio) microphone.delete(source)
    respond(Boolean(audio))
  })
  session.setDisplayMediaRequestHandler((_request, respond) => respond({}))
  session.setDevicePermissionHandler(() => false)
}
