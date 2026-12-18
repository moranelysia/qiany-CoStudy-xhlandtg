import { parentPort, workerData } from 'node:worker_threads'
import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core'

// Only guest JavaScript runs in the VM. No module loader, host objects or I/O.
async function calculate(code: string): Promise<string> {
  const memory = new WebAssembly.Memory({ initial: 256, maximum: 512 })
  const engine = await newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmMemory: memory }))
  if (engine.getWasmMemory() !== memory) throw new Error('Memory cap unavailable')
  const runtime = engine.newRuntime()
  runtime.setMemoryLimit(8 * 1024 * 1024)
  runtime.setMaxStackSize(256 * 1024)
  const deadline = performance.now() + 1000
  runtime.setInterruptHandler(() => performance.now() >= deadline)
  const vm = runtime.newContext()
  const lines: string[] = []
  let left = 8192
  const print = vm.newFunction('print', value => {
    if (!left || vm.typeof(value) !== 'string') return
    const line = vm.getString(value).slice(0, left)
    lines.push(line)
    left = Math.max(0, left - line.length - 1)
  })
  vm.setProp(vm.global, 'print', print)
  print.dispose()
  try {
    const setup = vm.evalCode('globalThis.console = {log(...args){print(args.map(String).join(" ").slice(0,8192))}}')
    vm.unwrapResult(setup).dispose()
    const result = vm.evalCode(code, 'exercise.js', { type: 'global' })
    if (result.error) {
      try {
        if (performance.now() >= deadline) return '运行有错误：超过计算时间限制'
        const msg = vm.getProp(result.error, 'message')
        try { return '运行有错误：' + (vm.typeof(msg) === 'string' ? vm.getString(msg).slice(0, 256) : '请检查代码') }
        finally { msg.dispose() }
      } finally { result.error.dispose() }
    }
    result.value.dispose()
    return (lines.join('\n') || '运行完成，没有输出。') + (left ? '' : '\n（输出已截断）')
  } finally {
    vm.dispose()
    runtime.dispose()
  }
}

calculate(workerData).then(
  result => parentPort?.postMessage(result),
  () => parentPort?.postMessage('运行有错误：计算环境异常或资源不足'),
)
