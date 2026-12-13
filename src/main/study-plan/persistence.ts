import fs from 'node:fs'
import { randomUUID } from 'node:crypto'

// Keep temporary files on the same volume. Never truncate the live JSON in place.
export function replaceJson(file: string, value: unknown) {
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temp, JSON.stringify(value) + '\n', { encoding: 'utf8', flag: 'wx', flush: true })
    fs.renameSync(temp, file)
  } finally {
    fs.rmSync(temp, {force:true})
  }
}

export function saveJson(file: string, value: unknown) {
  replaceJson(file, value)
  // Mirror only after the primary commit. A mirror failure must not replay a success.
  try { replaceJson(file + '.bak', value) }
  catch { console.warn('[PLAN] Backup unavailable') }
}

export function readJson<T>(file: string, decode: (raw: unknown) => T): T {
  for (const candidate of [file, file + '.bak']) {
    try {
      if (!fs.lstatSync(candidate, {throwIfNoEntry:false})?.isFile()) continue
      const raw = JSON.parse(fs.readFileSync(candidate, 'utf8').replace(/^\uFEFF/, ''))
      const result = decode(raw)
      if (candidate !== file) {
        try { replaceJson(file, raw) } catch { console.warn('[PLAN] Reading recovery copy') }
      }
      return result
    } catch { /* Try the last complete copy on parse or schema failure. */ }
  }
  throw Error('学习方案文件不可用')
}
