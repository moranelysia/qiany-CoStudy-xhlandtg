import { pathToFileURL } from 'node:url'
import { readChartMeta, saveChart, saveChartMeta } from '../charts'
import { mcpScriptPath } from '../mcp-host/app-client'
import { isVisualRedraw } from '../../shared/learn-response'
import type { Message } from './session-store'

type LessonMessage = Pick<Message, 'role' | 'text' | 'generated'>
type Incline = { theta: number; m: number; g: number; surfaces: { title: string; mu: number }[] }

const slope = /斜面|斜坡/
const friction = /光滑|粗糙|摩擦/
const drawing = /画|绘制|示意图|受力图/
const unsupported = /传送带|拉力|推力|斜面上滑|两块|两个物块|动摩擦.*静摩擦|静摩擦.*动摩擦/
const interactive = /可交互|交互式|交互(?:界面|动画|演示)|可调|滑块|动画|(?:调节|调整)参数|参数.*调节|逐步演示|可以操作|可操作|拖动/
const smooth = /无摩擦|没有摩擦|不计摩擦|忽略摩擦|光滑/
const comparison = /两张图|并排|对照|对比|分别画|各画|光滑(?:和|与|、)粗糙/

function recentNumber(texts: string[], pattern: RegExp, min: number, max: number): number | undefined {
  for (const text of texts) {
    const found = [...text.matchAll(pattern)].map((match) => Number(match[1]))
      .findLast((value) => Number.isFinite(value) && value >= min && value <= max)
    if (found !== undefined) return found
  }
}

export function inclineDrawing(dataDir: string, text: string, history: readonly LessonMessage[], forceInteractive = false): Incline | undefined {
  if (!drawing.test(text) || unsupported.test(text) || interactive.test(text)) return
  const recent = history.slice(-12).toReversed()
  const redraw = isVisualRedraw(text)
  // A chart marker plus its native metadata identifies output that the model did not invent.
  const chartReply = redraw ? recent.find(({ role, text, generated }) => role === 'assistant' &&
    (generated?.status === 'ready' || /\[chart:c-[\da-f]{12}\]/.test(text))) : undefined
  const saved = chartReply ? [...chartReply.text.matchAll(/\[chart:(c-[\da-f]{12})\]/g)]
    .flatMap(([, id]) => {
      const meta = readChartMeta(dataDir, id)
      return meta?.kind === 'study-incline' ? [meta] : []
    }) : []
  if (forceInteractive && !saved.length) return
  if (redraw && chartReply && !saved.length) return

  const continuation = redraw || /^(?:(?:请)?(?:再|在|重新|重)?画(?:一下|吧|一次|了吗|图)?|现在可以画了吗)[。！？，!?,\s]*$/.test(text) ||
    /重画|再画|在画|同一张|再来一张|没有摩擦的/.test(text) || (friction.test(text) && comparison.test(text))
  const context = (saved.length ? chartReply : recent.find((message) => slope.test(message.text)))?.text ?? ''
  if (!slope.test(text) && !(continuation && context)) return
  if (!saved.length && unsupported.test(context) && !slope.test(text)) return

  const lastRequest = recent.find((message) => message.role === 'user' && drawing.test(message.text) &&
    (slope.test(message.text) || friction.test(message.text)))?.text ?? ''
  const lastReply = (saved.length ? chartReply : recent.find((message) => message.role === 'assistant'))?.text ?? ''
  const notes = recent.map((message) => message.text)
  const savedParams = saved.flatMap(({ args }) => args ? [
    'θ=' + args.theta + ' m=' + args.m + ' g=' + args.g + ' μ=' + args.mu,
  ] : [])
  const inputs = [text, ...savedParams, ...(saved.length ? [context] : []), ...notes]
  const theta = recentNumber(inputs, /(?:\\theta|theta|θ|倾角)\s*[=＝:：]?\s*(\d+(?:\.\d+)?)/gi, 0, 85) ?? 30
  const m = recentNumber(inputs, /(?:\bm\s*[=＝]|质量\s*(?:为|是|[=＝])?\s*)\s*(\d+(?:\.\d+)?)/gi, 0.001, 10000) ?? 1
  const g = recentNumber(inputs, /(?:\bg\s*[=＝]|重力加速度\s*(?:取为|为|取|是|[=＝:：])?)\s*(\d+(?:\.\d+)?)/gi, 0.001, 1000) ?? 9.8
  const coefficient = /(?:\\mu|μ|摩擦系数)\s*[=＝:：]?\s*(\d+(?:\.\d+)?)/gi
  const roughMu = recentNumber(inputs, coefficient, 0.000001, 10) ?? 0.2
  const mu = recentNumber([text], coefficient, 0, 10) ??
    (/粗糙|有摩擦|带摩擦/.test(text) ? roughMu : recentNumber(inputs, coefficient, 0, 10) ?? roughMu)
  const previousSurface = saved.length === 1 ? saved[0].title ?? context : lastRequest
  const frictionless = smooth.test(text) || (continuation && !friction.test(text) && smooth.test(previousSurface)) || mu === 0
  const compare = comparison.test(text) || (continuation && !friction.test(text) && (saved.length > 1 || comparison.test(lastReply)))
  const surfaces = compare
    ? [{ title: '光滑斜面', mu: 0 }, { title: '粗糙斜面', mu: roughMu }]
    : [{ title: frictionless ? '光滑斜面' : '粗糙斜面', mu: frictionless ? 0 : mu }]
  return { theta, m, g, surfaces }
}

type ForceDiagram = {
  svg: string | null
  data?: { N: number; f: number; a: number; state: string }
}

export async function drawInclineReply(dataDir: string, request: Incline): Promise<string> {
  // Import the bundled pure drawing function directly. This path neither starts MCP nor enables a plugin.
  const { renderForces } = await import(pathToFileURL(mcpScriptPath('lib/science.mjs')).href) as {
    renderForces: (params: { title: string; mu: number; theta: number; m: number; g: number }) => ForceDiagram
  }
  const figures = request.surfaces.map(({ title, mu }) => {
    const { svg, data } = renderForces({ title, mu, theta: request.theta, m: request.m, g: request.g })
    if (!svg || !data) throw new Error('斜面图参数不可用')
    return { title, mu, svg, data }
  })
  const sections = figures.map(({ title, mu, svg, data }) => {
    const id = saveChart(dataDir, svg)
    saveChartMeta(dataDir, id, {
      title, kind: 'study-incline', args: { theta: request.theta, m: request.m, g: request.g, mu },
      principle: '支持力垂直斜面向外。沿斜面的合力决定加速度。',
    })
    const frictionNote = mu === 0 ? '摩擦力为 0。' : '摩擦力 ' + Number(Math.abs(data.f).toFixed(2)) + ' N。'
    const movement = data.a === 0 ? '物块' + data.state + '。' : '加速度约为 ' + Number(Math.abs(data.a).toFixed(2)) + ' m/s²。'
    return '**' + title + '（μ = ' + mu + '）**。' + frictionNote + movement + '\n\n[chart:' + id + ']'
  })
  return [
    '物块从静止释放。取倾角 ' + request.theta + '°、质量 ' + request.m + ' kg、重力加速度 ' + request.g + ' m/s²。',
    ...sections,
    figures.length > 1
      ? '两张图的支持力相同，都是 ' + figures[0].data.N + ' N。粗糙斜面的摩擦力减小了沿斜面向下的合力。'
      : '支持力 ' + figures[0].data.N + ' N，方向垂直斜面向外。',
  ].join('\n\n')
}
