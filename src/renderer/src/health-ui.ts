import { notify, dismissNotice } from './notice'

interface HealthReport {
  degraded: boolean
  items: Array<{ id: string; label: string; ok: boolean; detail: string }>
}
interface OutboxItem {
  id: string
  text: string
  at: string
  error?: string
}

interface Api {
  healthCheck?: (force: boolean) => Promise<HealthReport>
  outboxList?: () => Promise<OutboxItem[]>
  outboxRetry?: (id: string) => Promise<{ ok: boolean; skipped?: boolean; error?: string }>
}

let timer = 0
let busy = false
/** 本次运行已经提醒过的依赖项（重启清空 —— 下次进来要再提醒一次） */
const muted = new Set<string>()
/** 未发送消息那条是否已经提过（同样的：只在内存里，重启即清） */
let queueMuted = false

function setBanner(kind: 'health' | 'queue', text: string, label: string): void {
  notify(text, {
    key: 'service',
    duration: 10_000,
    action: { label, run: () => kind === 'queue' ? flushQueue() : refresh(true) },
  })
}

async function refresh(manual = false): Promise<void> {
  const api = window.costudy as unknown as Api | undefined
  if (!api || busy) return

  // 未发送消息优先显示：它比"某个服务挂了"更急
  try {
    const queued = (await api.outboxList?.()) ?? []
    if (queued.length) {
      // 本次运行已经提过一次就不再弹（重开应用 queueMuted 是 false，会再提一次）
      if (queueMuted) return
      queueMuted = true
      const head = queued[0]?.text ?? ''
      setBanner('queue', '有 ' + queued.length + ' 条消息没发出去：' + head.slice(0, 24) + (head.length > 24 ? '…' : ''), '重发')
      return
    }
    // 队列清了：解除静默，以后真再发不出去还能提醒一次
    if (queueMuted) dismissNotice('service')
    queueMuted = false
  } catch {
    /* 队列读不到就当没有 */
  }

  try {
    const report = await api.healthCheck?.(manual)
    if (!report) throw new Error('health unavailable')
    const bad = report.items.filter((i) => !i.ok)
    if (!bad.length) {
      // 全好了：静默名单也该清掉，下次真的又挂了还能提醒一次
      muted.clear()
      dismissNotice('service')
      if (manual) notify('服务已恢复连接')
      return
    }
    // 本次运行已经提醒过的就不再弹（重启后 muted 是空的，会重新提醒一次）
    const fresh = manual ? bad : bad.filter((i) => !muted.has(i.id))
    if (!fresh.length) return
    for (const i of fresh) muted.add(i.id)
    setBanner('health', fresh.map((i) => i.id === 'tts' ? '语音合成服务未连接' : i.label + '：' + i.detail).join(' · '), '重试')
  } catch {
    if (manual) setBanner('health', '暂时无法检查服务连接', '重试')
  }
}

/**
 * 网络故障恢复时自动补发，模型失败交给对应消息的重试入口。
 *   · 网络回来（online 事件）立刻试一次
 *   · 启动 6 秒后试一次（重启前攒下的）
 *   · 60 秒内只自动试一次，避免反复弹提示
 */
let lastAutoFlush = 0
async function autoFlush(reason: string): Promise<void> {
  if (Date.now() - lastAutoFlush < 60000) return
  await flushQueue(reason)
}

export function installAutoFlush(): void {
  window.addEventListener('online', () => {
    void autoFlush('网络回来了')
  })
  window.setTimeout(() => {
    void autoFlush('应用已启动')
  }, 6000)
}

async function flushQueue(recovery?: string): Promise<void> {
  const api = window.costudy as unknown as Api | undefined
  if (!api?.outboxList || !api.outboxRetry || busy) return
  busy = true
  let sent = false
  try {
    const all = await api.outboxList()
    const queued = recovery ? all.filter((item) =>
      /ECONN|ENOTFOUND|fetch failed|network|socket/i.test(item.error ?? ''),
    ) : all
    if (recovery && queued.length) {
      lastAutoFlush = Date.now()
      window.__toast?.(recovery + '，正在补发因网络中断的消息')
    }
    for (const item of queued) {
      const res = await api.outboxRetry(item.id)
      if (res.ok) {
        if (!res.skipped) {
          sent = true
          window.__toast?.('已补发一条')
        }
      } else {
        window.__toast?.('还是发不出去：' + (res.error ?? '未知原因'))
        break
      }
    }
  } catch {
    window.__toast?.('暂时无法补发，请稍后重试。')
  } finally {
    busy = false
    if (sent) window.dispatchEvent(new Event('costudy:session-updated'))
    await refresh()
  }
}

export function installHealthBanner(): void {
  if (timer) return
  installAutoFlush()
  window.setTimeout(() => void refresh(), 2500)
  timer = window.setInterval(() => void refresh(), 60_000)
  window.addEventListener('beforeunload', () => window.clearInterval(timer), { once: true })
}
