import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { newQuickJSWASMModuleFromVariant, newVariant, type QuickJSHandle } from 'quickjs-emscripten-core'
import { UI_LIMITS, validState, type UiInput } from '../../../shared/generative-ui'

type Request =
  | { id: string; type: 'start'; js: string; state: string }
  | { id: string; type: 'event'; event: UiInput }

const channel = self as unknown as {
  onmessage: (message: MessageEvent<Request>) => void
  postMessage: (message: unknown) => void
}

let moduleId = ''
let dispatch: ((event: UiInput) => void) | undefined
let failed = false
let timer: ReturnType<typeof setInterval> | undefined
let beat: ReturnType<typeof setInterval> | undefined

function emit(type: string, data: Record<string, unknown> = {}): void {
  channel.postMessage({ id: moduleId, type, ...data })
}

function stopTimer(): void {
  clearInterval(timer)
  timer = undefined
}

function fail(error: unknown): void {
  failed = true
  stopTimer()
  clearInterval(beat)
  const detail = error instanceof Error ? error.message : String(error)
  const browserApi = /['"]?(?:document|window|fetch|localStorage|sessionStorage|setTimeout|setInterval|requestAnimationFrame)['"]? is not defined/i.test(detail)
  const message = /interrupt/i.test(detail) ? '交互逻辑运行超时。'
    : /out of memory/i.test(detail) ? '交互逻辑超出内存上限。' : detail.slice(0, 180)
  emit('error', { message, ...(browserApi ? { repair: 'browser-api' } : {}) })
}

async function start(code: string, initial: string): Promise<void> {
  // Verify the selected variant uses our capped linear memory. The VM's
  // allocator limit alone is advisory for this build and can miss ArrayBuffers.
  const memory = new WebAssembly.Memory({ initial: 256, maximum: 512 })
  const quickjs = await newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmMemory: memory }))
  if (quickjs.getWasmMemory() !== memory) throw new Error('隔离环境的内存上限无法生效。')
  const runtime = quickjs.newRuntime()
  runtime.setMaxStackSize(256 * 1024)
  let deadline = Infinity
  runtime.setInterruptHandler(() => performance.now() > deadline)
  const vm = runtime.newContext()
  const io = vm.newObject()
  let listener: QuickJSHandle | undefined
  let animation: QuickJSHandle | undefined
  let state = initial
  let update: { html?: string; state?: string; answers?: number[] } = {}

  const strings = (value: QuickJSHandle, max: number): string => {
    if (vm.typeof(value) !== 'string') throw new Error('交互输出格式不正确。')
    const text = vm.getString(value)
    if (text.length > max) throw new Error('交互输出超出大小上限。')
    return text
  }

  const run = (fn: () => void): void => {
    if (failed) return
    update = {}
    deadline = performance.now() + 85
    try {
      fn()
      const jobs = runtime.executePendingJobs(8)
      if (jobs.error) vm.unwrapResult(jobs)
      if (runtime.hasPendingJob()) throw new Error('交互逻辑产生了过多的异步任务。')
      if (Object.keys(update).length) emit('update', update)
    } catch (error) {
      fail(error)
    } finally {
      deadline = Infinity
    }
  }

  function expose(name: string, fn: (...args: QuickJSHandle[]) => QuickJSHandle | void): void {
    const handle = vm.newFunction(name, fn)
    vm.setProp(io, name, handle)
    handle.dispose()
  }
  expose('render', (value) => { update.html = strings(value, UI_LIMITS.html) })
  expose('read', () => vm.newString(state))
  expose('save', (value) => {
    const next = strings(value, UI_LIMITS.state)
    if (!validState(next)) throw new Error('仅可保存 JSON 对象。')
    state = next
    update.state = next
  })
  expose('answer', (value) => {
    const answers: unknown = JSON.parse(strings(value, 32))
    if (!Array.isArray(answers) || answers.length !== 5 ||
        answers.some((n) => !Number.isInteger(n) || n < 0 || n > 3)) throw new Error('待确认作答必须是 5 个选项编号。')
    update.answers = answers
  })
  expose('on', (fn) => {
    if (vm.typeof(fn) !== 'function') throw new Error('ui.on 需要一个函数。')
    listener?.dispose()
    listener = fn.dup()
  })
  expose('stop', stopTimer)
  expose('every', (fn, delay) => {
    if (vm.typeof(fn) !== 'function' || vm.typeof(delay) !== 'number') throw new Error('ui.every 参数无效。')
    stopTimer()
    animation?.dispose()
    animation = fn.dup()
    const ms = vm.getNumber(delay)
    timer = setInterval(() => run(() => {
      if (animation) vm.unwrapResult(vm.callFunction(animation, vm.undefined)).dispose()
    }), Number.isFinite(ms) ? Math.max(120, Math.min(3000, ms)) : 300)
  })
  vm.setProp(vm.global, '__receiver', io)
  io.dispose()
  dispatch = (event) => run(() => {
    if (!listener) return
    const input = vm.newString(JSON.stringify(event))
    try {
      vm.unwrapResult(vm.callFunction(listener, vm.undefined, input)).dispose()
    } finally {
      input.dispose()
    }
  })

  run(() => {
    vm.unwrapResult(vm.evalCode(`
      const ui = (() => {
        const bridge = globalThis.__receiver;
        delete globalThis.__receiver;
        return Object.freeze({
          render: bridge.render,
          load: () => JSON.parse(bridge.read()),
          save: (v) => bridge.save(JSON.stringify(v)),
          answer: (v) => bridge.answer(JSON.stringify(v)),
          on: (f) => bridge.on((s) => f(JSON.parse(s))),
          every: bridge.every,
          stop: bridge.stop
        });
      })();
    `, 'sdk.js')).dispose()
    vm.unwrapResult(vm.evalCode(code, 'lesson.js')).dispose()
  })
  if (!failed) {
    emit('ready', { listens: Boolean(listener) })
    beat = setInterval(() => emit('heartbeat'), 1000)
  }
}

channel.onmessage = ({ data }) => {
  if (failed || !data || typeof data.id !== 'string') return
  if (!moduleId && data.type === 'start' && typeof data.js === 'string' && data.js.length <= UI_LIMITS.js && validState(data.state)) {
    moduleId = data.id
    void start(data.js, data.state).catch(fail)
  } else if (data.id === moduleId && dispatch && data.type === 'event' &&
      ['click', 'input', 'change'].includes(data.event?.type) && typeof data.event.action === 'string' &&
      /^[\w.:-]{1,64}$/.test(data.event.action) && typeof data.event.value === 'string' && data.event.value.length <= 300) {
    const priorTimer = timer
    dispatch(data.event)
    if (!failed) emit('ack', { animated: timer !== undefined || priorTimer !== timer })
  }
}
