import type { PracticeView } from '../../shared/practice'
import type { StudyPlanRef } from '../../shared/study-plan'
import { dayKeyOf } from '../study-time'
import { inScope } from './practice'
import { loadMessages } from './session-store'
import { activityContext } from './activity-record'
import { readSubmittedQuiz } from '../../shared/quiz-set'

// Read-only. Never start an exercise or change the active plan while painting home.
export function resumeLesson(dir: string, id: string, plan: StudyPlanRef | null, practice: PracticeView, now = new Date()) {
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const mistakes = practice.rows.filter(r => r.stage !== 'passed' &&
    dayKeyOf(new Date(r.history[0].at)) === dayKeyOf(yesterday)).map(r => r.id)
  const history = loadMessages(dir, id)
  const last = history.at(-1)
  const result = { sessionId: id, mistakes, pending: '', point: '', moduleId: '', practiceId: '' }
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i]
    if (msg.role !== 'assistant' || !inScope(msg.studyPlan, plan)) continue
    result.point ||= msg.adaptivePoint || msg.quiz?.point || msg.observed?.taught.at(-1) || ''
    if (msg === last && msg.quiz) {
      result.pending = '有一道题还没作答'
      break
    }
    if (msg.generated?.status !== 'ready') continue
    const module = msg.generated.module
    if (!/^[\da-f-]{36}$/.test(module.id)) break
    result.point ||= module.topic || module.title
    const record = activityContext(dir, id, module)
    if (!record) {
      result.pending = '上次练习记录暂时无法读取，请检查备份'
      break
    }
    if (!record.completedAt && (module.questionCount ? !readSubmittedQuiz(module, record.state) :
      module.assessment || (msg === last && record.attempts))) {
      result.moduleId = module.id
      result.pending = module.questionCount || module.assessment ? '有一组练习尚未提交' : '可接着上次的演示'
    }
    break
  }
  const recent = practice.rows.find(row => row.stage !== 'passed')
  if (!result.pending && recent) {
    result.practiceId = recent.id
    result.point = recent.point
    result.pending = recent.stage === 'retest' ? '已订正，待独立复测' : '错题本中还有待订正的练习'
  }
  return result
}
