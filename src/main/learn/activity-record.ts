import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { transitionActivity, type ActivityAction, type ActivityRecord, type GeneratedUi } from '../../shared/generative-ui'

let run: { key: string; since: number } | undefined

export function updateActivity(
  dataDir: string, sessionId: string, module: GeneratedUi, action: ActivityAction,
): ActivityRecord {
  const directory = join(dataDir, '交互练习')
  const key = sessionId + '-' + module.id
  const path = join(directory, key + '.json')
  let previous: ActivityRecord | undefined
  try {
    previous = JSON.parse(readFileSync(path, 'utf8')) as ActivityRecord
  } catch {
    // New activity or a damaged record, with a fresh visual state.
  }
  const active = run?.key === key
  const { record, activeSince } = transitionActivity(module, previous, action, active ? run?.since : undefined)
  if (action.type === 'read') return record
  mkdirSync(directory, { recursive: true })
  writeFileSync(path + '.tmp', JSON.stringify(record), 'utf8')
  renameSync(path + '.tmp', path)
  if (activeSince !== undefined) run = { key, since: activeSince }
  else if (active) run = undefined
  return record
}
