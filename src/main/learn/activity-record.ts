import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, saveJson } from '../study-plan/persistence'
import { validState, transitionActivity, type ActivityAction, type ActivityRecord, type GeneratedUi } from '../../shared/generative-ui'

let run: { key: string; since: number } | undefined

export function updateActivity(
  dataDir: string, sessionId: string, module: GeneratedUi, action: ActivityAction,
): ActivityRecord {
  const directory = join(dataDir, '交互练习')
  const key = sessionId + '-' + module.id
  const path = join(directory, key + '.json')
  let previous: ActivityRecord | undefined
  if (existsSync(path) || existsSync(path + '.bak')) {
    previous = readJson(path, raw => {
      const item = raw as ActivityRecord
      if (!validState(item?.state) || !Number.isInteger(item.attempts) || !Number.isFinite(item.elapsedMs)) {
        throw Error('交互记录无效')
      }
      return item
    })
  }
  const active = run?.key === key
  const { record, activeSince } = transitionActivity(module, previous, action, active ? run?.since : undefined)
  if (action.type === 'read') return record
  mkdirSync(directory, { recursive: true })
  saveJson(path, record)
  if (activeSince !== undefined) run = { key, since: activeSince }
  else if (active) run = undefined
  return record
}

// Chat may continue without prior interactive context. Never fabricate a fresh submission.
export function activityContext(dir: string, session: string, module: GeneratedUi): ActivityRecord | undefined {
  try { return updateActivity(dir, session, module, { type: 'read' }) }
  catch { return undefined }
}
