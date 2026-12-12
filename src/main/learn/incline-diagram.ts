import { pathToFileURL } from 'node:url'
import { readChartMeta, saveChart, saveChartMeta } from '../charts'
import { mcpScriptPath } from '../mcp-host/app-client'
import { isVisualRedraw } from '../../shared/learn-response'
import type { Message } from './session-store'

type LessonMessage = Pick<Message, 'role' | 'text' | 'generated'>
type Incline = { assumed: string[]; theta: number; m: number; g: number; surfaces: { title: string; mu: number }[] }

const slope = /斜面|斜坡/
const friction = /光滑|粗糙|摩擦/
const drawing = /画|绘制|示意图|受力图/
const unsupported = /传送带|拉力|推力|斜面上滑|两块|两个物块|动摩擦.*静摩擦|静摩擦.*动摩擦/
const interactive = /可交互|交互式|交互(?:界面|动画|演示)|可调|滑块|动画|(?:调节|调整)参数|参数.*调节|逐步演示|可以操作|可操作|拖动/
const smooth = /无摩擦|没有摩擦|不计摩擦|忽略摩擦|光滑/
const comparison = /两张图|并排|对照|对比|分别画|各画|光滑(?:和|与|、)粗糙/

type Values = Partial<Record<'theta' | 'm' | 'mu' | 'g', number>>
type Clarify = { clarification: string }

// Parse one turn at a time. A new problem must not inherit parameters from unrelated messages.
function parameters(source: string): Values | Clarify {
  const text = source.normalize('NFKC').replace(/−/g, '-').replace(/\\(?:,|;|!)/g, ' ')
    .replace(/\\(?:mathrm|text)\{([^{}]+)\}/g, '$1').replace(/\^\{?\\circ\}?/g, '°')
    .replace(/\\theta|theta/gi, 'θ').replace(/\\mu|\bmu\b/gi, 'μ')
  if (/(?:\d|半)\s*(?:斤|吨|毫克|磅|mg\b|lb\b|弧度|rad\b)/i.test(text)) {
    return { clarification: '请把质量换成克或千克、倾角换成度后再画，避免单位误读。' }
  }
  const result: Values = {}
  const fields = [
    ['theta', '倾角', /倾角|坡角|夹角|θ/i, /°|度/, 0, 85],
    ['m', '质量', /质量|\bm(?=\s*[=:])/i, /千克|公斤|kg|克|g(?![a-z]|\s*[=:])/i, 0.001, 10000],
    ['mu', '摩擦系数', /摩擦系数|μ/, null, 0, 10],
    ['g', '重力加速度', /重力加速度|\bg(?=\s*[=:])/i, null, 0.001, 1000],
  ] as const
  for (const [key, label, prefix, suffix, min, max] of fields) {
    const number = '([+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+))(?![\\d.]|\\s*(?:/|分之))'
    const unit = suffix ? '(' + suffix.source + ')' : ''
    const named = '(?:' + prefix.source + ')\\s*(?:取为|取|为|是|等于|改为|调到|约为|[=:])?\\s*'
    const matches = [...text.matchAll(new RegExp(named + number + '\\s*' + (unit ? unit + '?' : ''), 'gi'))]
    if (suffix) matches.push(...text.matchAll(new RegExp('(?<![\\d.])' + number + '\\s*' + unit, 'gi')))
    const invalid = { clarification: '请确认' + label + '，支持范围为 ' + min + '–' + max +
      ({ theta: '°', m: ' kg（也可用克）', mu: '', g: ' m/s²' })[key] + '。' }
    if (!matches.length && new RegExp(named + '(?:[+\\-\\d.一二三四五六七八九十零负]|未知|多少|待定)', 'i').test(text)) return invalid
    for (const match of matches) {
      const rest = text.slice((match.index ?? 0) + match[0].length)
      if (/^%/.test(rest) || (key === 'theta' && /^(?:rad|弧度)/i.test(rest)) ||
          (key === 'm' && !match[2] && /^(?!g\s*[=:])(?:[a-z]|斤|吨|毫克)/i.test(rest))) return invalid
      const value = Number(match[1]) / (key === 'm' && /^(?:g|克)$/i.test(match[2]) ? 1000 : 1)
      if (!Number.isFinite(value) || value < min || value > max) return invalid
      if (result[key] !== undefined && result[key] !== value) return { clarification: '有多个' + label + '，请指定这张图采用哪个数值。' }
      result[key] = value
    }
  }
  return result
}

export function inclineDrawing(dataDir: string, text: string, history: readonly LessonMessage[], forceInteractive = false): Incline | Clarify | undefined {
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
  const savedParams = saved.flatMap(({ args }) => args ? [
    'θ=' + args.theta + ' m=' + args.m + ' g=' + args.g + ' μ=' + args.mu,
  ] : [])
  const current = parameters(text)
  if ('clarification' in current) return current
  const prior: Values = {}
  if (continuation || !slope.test(text)) {
    for (const source of [...savedParams.reverse(), lastRequest, context]) {
      const values = parameters(source)
      if ('clarification' in values) continue
      for (const key of ['theta', 'm', 'g', 'mu'] as const) prior[key] ??= values[key]
    }
  }
  if (/计算|求出|算出|求加速度|求支持力/.test(text)) {
    const missing = [
      current.theta === undefined && prior.theta === undefined && '倾角',
      current.m === undefined && prior.m === undefined && /支持力|摩擦力|重力大小/.test(text) && '质量',
      !smooth.test(text) && current.mu === undefined && prior.mu === undefined && !/支持力/.test(text) && '摩擦系数（光滑取 0）',
    ].filter(Boolean)
    if (missing.length) return { clarification: '要按题目计算，还需要' + missing.join('、') + '。请补充后再画。' }
  }
  const theta = current.theta ?? prior.theta ?? 30
  const m = current.m ?? prior.m ?? 1
  const g = current.g ?? prior.g ?? 9.8
  const roughMu = current.mu ?? (prior.mu || 0.2)
  const mu = current.mu ?? (/粗糙|有摩擦|带摩擦/.test(text) ? roughMu : prior.mu ?? roughMu)
  const previousSurface = saved.length === 1 ? saved[0].title ?? context : lastRequest
  const frictionless = smooth.test(text) || (current.mu === undefined && continuation && !friction.test(text) && smooth.test(previousSurface)) || mu === 0
  const compare = comparison.test(text) || (continuation && !friction.test(text) && (saved.length > 1 || comparison.test(lastReply)))
  if (!compare && smooth.test(text) && (current.mu ?? 0) > 0) return { clarification: '光滑斜面取 μ = 0。请确认要画光滑斜面，还是按给出的摩擦系数画粗糙斜面？' }
  if ((compare || /粗糙/.test(text)) && current.mu === 0) return { clarification: '粗糙斜面的摩擦系数需要大于 0，请给出 μ。' }
  const surfaces = compare
    ? [{ title: '光滑斜面', mu: 0 }, { title: '粗糙斜面', mu: roughMu }]
    : [{ title: frictionless ? '光滑斜面' : '粗糙斜面', mu: frictionless ? 0 : mu }]
  const assumed = [current.theta ?? prior.theta, current.m ?? prior.m, current.g ?? prior.g,
    frictionless && !compare ? 0 : current.mu ?? prior.mu].flatMap((v, i) => v === undefined ? [['倾角','质量','重力加速度','摩擦系数'][i]] : [])
  return { theta, m, g, surfaces, assumed }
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
    ...(request.assumed.length ? ['示例取值：' + request.assumed.join('、') + '。提供数值后可重画。'] : []),
    ...sections,
    figures.length > 1
      ? '两张图的支持力相同，都是 ' + figures[0].data.N + ' N。粗糙斜面的摩擦力减小了沿斜面向下的合力。'
      : '支持力 ' + figures[0].data.N + ' N，方向垂直斜面向外。',
  ].join('\n\n')
}
