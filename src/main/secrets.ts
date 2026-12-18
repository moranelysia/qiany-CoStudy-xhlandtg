import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { safeStorage } from 'electron'

// Session-only references never go to disk. Keep address and key in the same overlay.
const memory = new Map<string, string>()
const overlays = new Map<string, string>()
export function encryptionReady(): boolean {
  try {
    return safeStorage.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text')
  } catch { return false }
}

export function seal(plain: string): string {
  if (!plain) return ''
  if (encryptionReady()) {
    try { return 'enc:' + safeStorage.encryptString(plain).toString('base64') } catch { /* session only */ }
  }
  const id = 'session:' + randomUUID()
  memory.set(id, plain)
  return id
}

export function unseal(ref: string): string {
  if (!ref) return ''
  if (memory.has(ref)) return memory.get(ref)!
  try {
    if (ref.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(ref.slice(4), 'base64'))
    if (ref.startsWith('raw:')) return Buffer.from(ref.slice(4), 'base64').toString('utf8')
  } catch { /* old profile from another device */ }
  return ''
}

export function writePrivate(file: string, value: unknown): void {
  const json = JSON.stringify(value, null, 2)
  const previous = overlays.get(file)
  if (previous) {
    for (const id of memory.keys()) {
      if (previous.includes(id) && !json.includes(id)) memory.delete(id)
    }
  }
  if ([...memory.keys()].some(id => json.includes(id))) {
    overlays.set(file, json)
    return
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file + '.tmp', json, { encoding: 'utf8', mode: 0o600 })
  fs.renameSync(file + '.tmp', file)
  overlays.delete(file)
}

export function readPrivate(file: string): string {
  const current = overlays.get(file)
  if (current) return current
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  if (!raw.includes('raw:')) return raw
  let changed = false
  const upgraded = JSON.parse(raw, (field, value) => {
    if (['keyRef','key','appKey','accessKeyId','accessKeySecret','apiKey'].includes(field) &&
      typeof value === 'string' && value.startsWith('raw:')) {
      const plain = unseal(value)
      if (plain) {
        changed = true
        return seal(plain)
      }
    }
    return value
  })
  if (changed) {
    try { writePrivate(file, upgraded) } catch { /* preserve readable original on write failure */ }
  }
  return JSON.stringify(upgraded)
}
