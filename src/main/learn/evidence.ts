import { describeExperiment } from '../../shared/generative-ui'
import { activityContext } from './activity-record'
import { verifiedSource } from '../../shared/practice'
import type { TopicEvidence } from '../../shared/practice'
import type { StudyPlanRef } from '../../shared/study-plan'
import { listSessions, loadMessages } from './session-store'
import { writtenMistakes } from './mistakes'
import { decide, type Decision } from './adaptive'
import { groupId, inScope, practiceView, type Entry } from './practice'
import { dayKey, INTERVALS_DAYS, nextMastery, nextStep } from './points'

// Undefined scope deliberately means "all subjects". Empty session means no active lesson.
export function lessonEvidence(dir: string, sessionId?: string, plan?: StudyPlanRef | null, decisions?: Decision[], now = new Date()) {
  const topics = new Map<string, TopicEvidence>()
  function get(name: string): TopicEvidence {
    if (!topics.has(name)) topics.set(name, { name, seen: false, taught: false, attempts: [], pending: 0, corrected: 0, passed: 0 })
    return topics.get(name)!
  }
  const sessions = sessionId === undefined ? listSessions(dir).map(s => s.id) : sessionId ? [sessionId] : []
  const sources = new Map<string, import('../../shared/practice').MaterialExcerpt[]>()
  const explanations = new Map<string, string>()
  for (const id of sessions) {
    const messages = loadMessages(dir, id)
    for (const [i, message] of messages.entries()) {
      if (!inScope(message.studyPlan, plan)) continue
      const card = message.quiz?.id ?? (message.generated?.status === 'ready' ? message.generated.module.id : undefined)
      if (card && message.material?.length) sources.set(groupId(id, card), message.material)
      if (message.explains && message.role === 'assistant') explanations.set(groupId(id, message.explains), message.text)
      if (message.role === 'assistant' && message.generated?.status === 'ready') {
        const m = message.generated.module
        if (!m.questionCount && !m.assessment && /^[a-f0-9-]{36}$/i.test(m.id)) {
          const record = activityContext(dir, id, m)
          if (record && (record.samples?.length || record.reflection || record.completedAt || record.snapshots?.A || record.snapshots?.B)) {
            const p = get(m.topic || m.title)
            p.experiments = [...(p.experiments ?? []), { title:m.title, completed:!!record.completedAt,
              controls:record.reflection?.controls ?? describeExperiment(record), note:record.reflection?.text }].slice(-5)
          }
        }
      }
      if (message.role === 'assistant' && message.adaptivePoint && message.adaptiveStep && message.teaching) {
        const point = get(message.adaptivePoint)
        point.strategies = [...(point.strategies ?? []), { at:message.at, sessionId:id, label:message.teaching.label,
          reason:message.teaching.reason, excerpt:message.text.slice(0,160) }].slice(-3)
      }
      if (!message.observed) continue
      const taught = new Set(message.observed.taught)
      for (const name of new Set([...message.observed.seen, ...taught])) {
        const topic = get(name)
        // Associate concepts only inside this scoped turn. Co-occurrence has no direction.
        if (taught.has(name) && taught.size > 1) {
          topic.related = [...new Set([...(topic.related ?? []), ...[...taught].filter(n => n !== name)])].slice(-8)
        }
        topic.seen ||= message.observed.seen.includes(name)
        const prefer = taught.has(name) && !topic.taught
        if (message.role === 'assistant' && message.text && !card && !message.explains &&
            (prefer || !topic.lesson || ((!topic.taught || taught.has(name)) && message.at >= (topic.lesson.at ?? '')))) {
          const previous = messages[i-1]
          topic.lesson = { text: message.text.slice(0, 1500), material: message.material, at: message.at,
            question: previous?.role === 'user' && !previous.quizAnswer && (!previous.studyPlan || inScope(previous.studyPlan, plan))
              ? previous.text.slice(0, 300) : undefined }
        }
        topic.taught ||= taught.has(name)
      }
    }
  }
  const byTopic = new Map<string, Entry[]>()
  const practice = practiceView(dir, sessionId, plan, entry => {
    const records = byTopic.get(entry.point) ?? []
    records.push(entry)
    byTopic.set(entry.point, records)
    const p = get(entry.point)
    const first = entry.attempts[0]
    const group = entry.id.split('-')[0]
    p.attempts.push({ mode:first.mode, sessionId:entry.sessionId, material: sources.get(group), tutor: explanations.get(group), explanation: entry.explanation,
      history: entry.attempts.slice(1).map(a => ({ kind: a.kind, variant: a.variant?.question, at: a.at,
        verified: a.variant ? !!a.variant.verified : verifiedSource(entry.source),
        answer: (a.variant ?? entry).options[a.option], correct: a.option === (a.variant ?? entry).correctIndex })),
      question: entry.question, answer: entry.options[first.option],
      correct: first.option === entry.correctIndex, verified: verifiedSource(entry.source), at: first.at })
    if (entry.stage === 'correcting') p.pending++
    if (entry.attempts.some(a => a.kind === '订正' && a.option === entry.correctIndex)) p.corrected++
    if (entry.stage === 'passed') p.passed++
  })
  const mistakes = writtenMistakes(dir).filter(m => !m.corrected &&
    (sessionId === undefined || m.sessionId === sessionId) && inScope(m.plan, plan))
  for (const m of mistakes) {
    const point = get(m.point)
    point.pending++
    point.notes ??= []
    point.notes.push({ at: m.lastSeenAt, text: m.wrongStep || m.errorType })
  }
  const evidence = [...topics.values()]
  const reviewTimes = new Map<string, string>()
  for (const p of evidence) {
    const decision = decide(p.name, byTopic.get(p.name) ?? [], now)
    if (decision.move.step === 'review') reviewTimes.set(p.name, decision.at)
    p.move = decision.move
    decisions?.push(decision)
  }
  const weakPoints = evidence.filter(p => p.pending > 0).map(p => ({ name: p.name, pending: p.pending }))
  const due = evidence.flatMap(p => {
    const verified = p.attempts.filter(a => a.verified && (!a.mode || a.mode === '独立作答'))
    if (!verified.length) {
      if (p.move?.step !== 'review' || !p.attempts.length) return []
      const last = new Date(reviewTimes.get(p.name)!)
      last.setDate(last.getDate() + 1)
      return [{ name: p.name, subject: '自测首答', mastery: p.attempts.filter(a => a.correct).length / p.attempts.length, nextReview: dayKey(last) }]
    }
    // Recompute only from host-verified first attempts inside this scope.
    let level = 0, step = 0
    for (const [i, answer] of verified.entries()) {
      level = nextMastery(level, answer.correct)
      if (i) step = nextStep(step, level)
    }
    p.mastery = level
    const next = new Date(verified.at(-1)!.at)
    next.setDate(next.getDate() + INTERVALS_DAYS[step])
    if (!Number.isFinite(+next) || dayKey(next) > dayKey(now)) return []
    return [{ name: p.name, subject: '核验首答', mastery: verified.filter(a => a.correct).length / verified.length, nextReview: dayKey(next) }]
  })
  const counts = { points: evidence.length, mistakes: mistakes.length + practice.rows.length,
    openMistakes: mistakes.length + practice.rows.filter(r => r.stage !== 'passed').length, dueToday: due.length }
  return { profile: { subjects: [], weakPoints, errorTypes: [], counts }, due, evidence, practice, mistakes }
}
