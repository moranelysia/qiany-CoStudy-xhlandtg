import { Worker } from 'node:worker_threads'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export function calculate(code: string): Promise<string> {
  if (!code.trim() || code.length > 50000) return Promise.resolve('运行有错误：请检查代码长度')
  return new Promise(resolve => {
    const worker = new Worker(join(dirname(fileURLToPath(import.meta.url)), 'calculation-worker.js'), {
      workerData: code, env: {}, execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 48, maxYoungGenerationSizeMb: 8 },
    })
    let done = false
    function finish(text: string) {
      if (done) return
      done = true
      clearTimeout(timer)
      void worker.terminate()
      resolve(text)
    }
    const timer = setTimeout(() => finish('运行有错误：超过计算时间限制'), 3000)
    worker.once('message', value => finish(typeof value === 'string' ? value.slice(0, 8300) : '运行有错误：输出异常'))
    worker.once('error', () => finish('运行有错误：计算环境异常'))
    worker.once('exit', () => finish('运行有错误：计算已停止'))
  })
}
