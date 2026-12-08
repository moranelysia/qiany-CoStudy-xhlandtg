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
import { splitActivityFences } from './genui-protocol'


export function createLearnStreamPreview(publish: (text: string) => void) {
  let last = ''
  let updated = 0
  return {
    get hasText() { return Boolean(last) },
    update(raw: string) {
      if (Date.now() - updated < 65) return
      // Publish ordinary Markdown as it arrives. Cards and tools are handled when their protocol is complete.
      const { text } = splitActivityFences(raw, ['costudy-ui', 'costudy-quiz'])
      const visible = text
        .replace(/<tool_call>[\s\S]*?(?:<\/tool_call>|$)/gi, '')
        .replace(/<[|｜]{2}DSML[|｜]{2}\s*calls\s*>[\s\S]*?(?:<\/[|｜]{2}DSML[|｜]{2}\s*calls\s*>|$)/gi, '')
        .replace(/\[(?:记住|经历|知识点|目标|薄弱点|讲完|画图|读|chart|图片)\s*[:：][^\]]*(?:\]|$)/gi, '')
        .replace(/^[ \t]*(?:\[|【)[ \t]*(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)+|工具调用|调用工具|tool[ _]?call|tool)[ \t]*(?:\]|】)[ \t]*$/gim, '')
        .replace(/(?:^|\n) {0,3}(?:\x60{1,}|~{1,})[ \t]*(?:costudy(?:-[a-z]*)?|costud|costu|cost|cos|co|c)?$/i, '')
        .trim()
      if (visible && visible !== last) {
        updated = Date.now()
        last = visible
        publish(visible)
      }
    },
  }
}
