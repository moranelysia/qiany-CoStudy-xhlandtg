export const DRAFT_PREFIX = 'costudy.learn-draft.'
import { hideActivityNotes } from './quiz-set'
import { splitActivityFences } from './genui-protocol'
import { stripLearnToolTraces } from './learn-response'

export type LearnProgressStage = 'preparing' | 'searching' | 'answering' | 'drawing' | 'tool' | 'checking' | 'saving'

export interface LearnProgressEvent {
  requestId: string
  stage: LearnProgressStage
  text?: string
}

export interface LearnPhaseStatus {
  phase: string
  label: string
  point: string
  canPractice: boolean
}

export interface QueuedLearnMessage {
  id: string
  sessionId: string
  text: string
  at: string
}
export function createLearnStreamPreview(publish: (text: string) => void) {
  let last = ''
  let updated = 0
  return {
    get hasText() { return Boolean(last) },
    update(raw: string) {
      const now = Date.now()
      if (now - updated < 65) return
      updated = now
      // Publish ordinary Markdown as it arrives. Cards and tools are handled when their protocol is complete.
      const { text } = splitActivityFences(raw, ['costudy-ui', 'costudy-quiz', 'costudy-quiz-set'])
      const visible = stripLearnToolTraces(hideActivityNotes(text)
        .replace(/\[(?:记住|经历|知识点|目标|薄弱点|讲完|画图|读|写|跑|chart|图片)\s*[:：][^\]]*(?:\]|$)/gi, '')
        .replace(/(?:^|\n) {0,3}(?:\x60{1,}|~{1,})[ \t]*(?:costudy(?:-[a-z]*)*|costud|costu|cost|cos|co|c)?$/i, '')
      )
      if (visible && visible !== last) {
        last = visible
        publish(visible)
      }
    },
  }
}
