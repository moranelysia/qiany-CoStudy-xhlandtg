import { checkObjective } from '../../shared/objective'
import { takeLearnActivities } from './quiz'
import { getActivePlan, readPlanSources, buildStudyPlanPromptBlock, savePlan } from '../study-plan/store'
import { resumeLesson } from './resume'
import { learningTrail } from '../../shared/practice'
import { dailyCounts } from './daily-stats'
import { writeAgentState } from './profile-auto'
import { selectDecision, type Decision } from './adaptive'
import { lessonEvidence } from './evidence'
import { listPoints } from './points'
import { buildSessionReportHtml } from './report'
import { createSession as newLesson } from './session'
import { practiceView, recordPractice, reviewPractice } from './practice'
import { quizIntent } from '../../shared/quiz-set'
import { inclineDrawing, drawInclineReply } from './incline-diagram'
import { strict as assert } from 'node:assert'
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { activityContext, updateActivity } from './activity-record'
import { boostRequest } from '../../shared/study-plan'
import { retrieveMaterialChunks } from '../study-plan/parser'
import type { StudyPlan } from '../../shared/study-plan'
import { normalizeCard } from '../character'
import { completeStageWithSummary } from '../study-plan/summary'
import { calcStageProgress, computeKeyPointProgress, toggleStageKeyPoint, activeStudyPlanRef, calcPlanProgress, readPlanById, selectActivePlan, trackStudyPlanProgress } from '../study-plan/store'
import { collectChunks } from './retrieval'
import { clearMessages, logFile, appendMessage, bindSessionCard, createSession, ensureSessionForCard, loadMessages } from './session-store'

export async function verifyReleaseCompatibility(): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'costudy-release-compat-'))
  for (const [request, count] of [
    ['来五道英语词汇题', 5], ['考我五个单词', 5], ['给我出三道配方法的题', 3],
    ['出一个英语小测', 5], ['出十二道选择题', 12], ['出五道选择题，一题一题来', 0],
    ['给我看看第三道题', 0], ['我已经做了五道题', 0], ['第一道题怎么做', 0], ['给我讲讲第二道题', 0], ['讲一下测验', 0],
  ] as const) assert.equal(quizIntent(request).count, count, request)
  for (const request of ['这次测验我做错了两道选择题，帮我讲一讲', '我不想做测验，只想听讲解']) {
    assert.deepEqual(quizIntent(request), { count: 0, review: true })
  }
  assert.equal(quizIntent('再来两个类似的', true).count, 2)
  assert.equal(quizIntent('再来两个类似的').count, 0)
  assert.equal(quizIntent('再出五到吧', true).count, 5)
  assert.equal(quizIntent('再出五到吧').count, 0)
  assert.equal(quizIntent('再来５到！', true).count, 5)
  assert.equal(quizIntent('不要再出五道', true).count, 0)
  assert.equal(quizIntent('再来五到十分钟', true).count, 0)
  for (const [request, theta, mass, mu] of [
    ['画一个37°光滑斜面受力图', 37, 1, 0],
    ['画一个倾角为37度、摩擦系数为0.5的粗糙斜面受力图', 37, 1, 0.5],
    ['画一个倾角37°、质量500g的光滑斜面受力图', 37, 0.5, 0],
    ['画斜面受力图，质量为250克，倾角是４５度，μ=.3', 45, 0.25, 0.3],
    ['画斜面 θ=25° m=2 g=10 μ=0.4', 25, 2, 0.4],
  ] as const) {
    const result = inclineDrawing(root, request, [])
    assert(result && 'surfaces' in result, request)
    assert.deepEqual([result.theta, result.m, result.surfaces[0].mu], [theta, mass, mu], request)
  }
  for (const request of ['画倾角90度的斜面', '画斜面 μ=-0.3', '画质量0克的斜面', '画光滑斜面 μ=0.2', '画斜面并计算支持力']) {
    const result = inclineDrawing(root, request, [])
    assert(result && 'clarification' in result, request)
  }
  const drawing = inclineDrawing(root, '画倾角为37度、质量500g、摩擦系数为0.5的斜面受力图，g=10', [])
  assert(drawing && 'surfaces' in drawing)
  const reply = await drawInclineReply(root, drawing)
  assert(reply.includes('质量 0.5 kg') && reply.includes('摩擦力 2 N') && reply.includes('[chart:'), reply)
  console.log('[GENUITEST] PASS slope units, invalid parameters, quiz intent and context')
  const now = new Date().toISOString()
  const legacy: StudyPlan = {
    id: 'plan-test-v129',
    title: '二次函数',
    stage: '高中',
    course: '数学',
    pace: 'standard',
    sourceFiles: [],
    createdAt: now,
    updatedAt: now,
    activeStageIndex: 1,
    stages: [
      {
        id: 'stage-1', index: 0, title: '认识函数', goal: '识别二次函数', estimatedMinutes: 25,
        sourceRefs: [], chunkIds: [], status: 'completed', completedAt: now,
        keyPoints: [{ id: 'point-1', name: '识别二次函数', done: true, mastery: 0.82 }],
      },
      {
        id: 'stage-2', index: 1, title: '图像', goal: '判断开口方向', estimatedMinutes: 25,
        sourceRefs: [], chunkIds: [], status: 'active',
        keyPoints: [
          { id: 'point-2', name: '开口方向', done: true, mastery: 0.8 },
          { id: 'point-3', name: '对称轴', done: false, mastery: 0.25 },
        ],
      },
    ],
  }
  const planDir = join(root, '学习方案', legacy.id)
  mkdirSync(planDir, { recursive: true })
  writeFileSync(join(planDir, 'plan.json'), JSON.stringify(legacy))
  assert(selectActivePlan(root, legacy.id))
  const initial = readPlanById(root, legacy.id)
  assert(initial)
  const isolated = join(root, 'recovery')
  savePlan(isolated, structuredClone(initial), [{id:'m', fileName:'m', sectionTitle:'s', text:'test'}])
  const folder = join(isolated, '学习方案', legacy.id)
  for (const file of ['plan.json', 'sources.json', '../index.json']) writeFileSync(join(folder, file), '{')
  assert.equal(getActivePlan(isolated)?.id, legacy.id)
  assert.equal(readPlanSources(isolated, legacy.id)[0]?.text, 'test')
  const event = {planId:legacy.id, stageId:'stage-2', explicitPointId:'point-2', kind:'quiz' as const, eventId:'test', correct:true}
  for (let i = 0; i < 2; i++) {
    assert.equal(trackStudyPlanProgress(isolated, event)?.stages[1].keyPoints[0].quizTotal, 1)
  }
  const pending = {stage:'stage-2', point:'point-2', kind:'quiz', correct:false, receipt:'a'.repeat(64), at:now}
  for (let i = 0; i < 2; i++) {
    writeFileSync(join(folder, 'progress.pending'), JSON.stringify(pending))
    const point = getActivePlan(isolated)?.stages[1].keyPoints[0]
    assert.equal(point?.quizTotal, 2)
    assert.equal(point?.quizCorrect, 1)
  }
  console.log('[RECOVERY] PASS plan, index, sources and interrupted progress replay')

  const session = createSession(isolated)
  const file = logFile(isolated, session.id)
  mkdirSync(join(file, '..'), {recursive:true})
  writeFileSync(file, Array.from({length:3000}, (_,i) =>
    JSON.stringify({role:'user', text:'学习记录'.repeat(40) + i, at:now})).join('\n') + '\n')
  const measure = (read: () => unknown[]) => {
    const start = performance.now()
    for (let i = 0; i < 10; i++) assert.equal(read().length, 3000)
    return ((performance.now() - start) / 10).toFixed(3)
  }
  const full = measure(() => readFileSync(file,'utf8').trim().split('\n').map(line => JSON.parse(line)))
  loadMessages(isolated, session.id).pop()
  const cached = measure(() => loadMessages(isolated, session.id))
  console.log('[PERF] 3000 messages, mean ms/read, parse=' + full + ' warm=' + cached)
  assert(appendMessage(isolated, session.id, 'assistant', 'new').ok)
  assert.equal(loadMessages(isolated, session.id)[3000].text, 'new')
  writeFileSync(file, 'bad\n{"text":"replacement"}\n')
  assert.deepEqual(loadMessages(isolated, session.id).map(m => m.text), ['replacement'])
  assert(clearMessages(isolated, session.id).ok)
  assert.equal(loadMessages(isolated, session.id).length, 0)
  assert.deepEqual(initial.stages, legacy.stages)
  assert.deepEqual(calcPlanProgress(initial), {
    completedStages: 1, totalStages: 2, donePoints: 2, totalPoints: 3, progressPercent: 0,
  })

  const fractional = structuredClone(initial)
  fractional.stages[1].keyPoints[0].progress = 19
  assert.equal(calcPlanProgress(fractional).progressPercent, 6)
  assert.equal(calcPlanProgress(fractional).donePoints, 2)

  assert.equal(calcStageProgress(fractional.stages[1]), 10)
  assert.equal(computeKeyPointProgress({studyTurns: 12}), 0)
  assert.equal(computeKeyPointProgress({studyTurns: 3, quizTotal: 1, quizCorrect: 1}), 30)
  assert.equal(computeKeyPointProgress({quizTotal: 1, quizCorrect: 1}), 30)
  assert(computeKeyPointProgress({quizTotal: 4, quizCorrect: 3}) < 100)
  assert.equal(computeKeyPointProgress({quizTotal: 3, quizCorrect: 3}), 100)
  const checked = toggleStageKeyPoint(root, legacy.id, 'stage-2', 'point-3', true)!
  assert.equal(calcPlanProgress(checked).progressPercent, 0)
  assert.equal(checked.stages[1].keyPoints[1].mastery, 0.25)
  toggleStageKeyPoint(root, legacy.id, 'stage-2', 'point-3', false)
  const ref = activeStudyPlanRef(root)
  assert(ref)
  let finish!: (body: string) => void
  const waiting = new Promise<string>((resolve) => { finish = resolve })
  const report = completeStageWithSummary({
    dataDir: root, ...ref, reportOnly: true,
    card: normalizeCard({}, ''),
    recentMessages: [],
    client: { name: 'local-test', model: 'test', complete: () => waiting },
  })
  const tracked = trackStudyPlanProgress(root, { ...ref, kind: 'quiz', explicitPointId: 'point-2', correct: true })
  assert.equal(tracked?.stages[1].keyPoints[0].quizTotal, 1)
  assert.equal(trackStudyPlanProgress(root, { ...ref, stageId: 'stage-1', kind: 'quiz', question: '开口方向', correct: true }), null)
  finish('{}')
  assert.equal((await report).ok, true)
  const updated = readPlanById(root, legacy.id)
  assert(updated)
  assert.deepEqual(updated.stages[0], legacy.stages[0])
  assert.equal(updated.stages[1].keyPoints[0].quizTotal, 1)
  assert.equal(updated.stages[1].keyPoints[0].done, true)
  assert.equal(updated.stages[1].keyPoints[0].mastery, 1 / 3)
  assert.equal(updated.stages[1].progressReport?.pointEvaluations[0].quizTotal, 1)
  assert.equal(updated.stages[1].summary, undefined)
  assert.equal(updated.stages[1].status, 'active')
  assert.equal(updated.activeStageIndex, 1)
  const point = updated.stages[1].keyPoints[0]
  assert(point.firstCorrectAt && !point.delayedCheck)
  point.firstCorrectAt = new Date(Date.now() - 25 * 3600000).toISOString()
  writeFileSync(join(planDir, 'plan.json'), JSON.stringify(updated))
  const retest = trackStudyPlanProgress(root, { ...ref, kind: 'quiz', explicitPointId: point.id, correct: false })
  assert.equal(retest?.stages[1].keyPoints[0].delayedCheck, 'missed')
  assert.equal(retest?.stages[1].keyPoints[0].quizTotal, 2)
  assert.equal(retest?.stages[1].keyPoints[0].done, true)
  const boost = updated.stages[1].progressReport!.pointEvaluations[0]
  const request = boostRequest(boost)
  assert(request.includes(boost.name) && !/costudy-|提升方案|真实进度/.test(request))
  assert(boost.improvementPlan && buildStudyPlanPromptBlock(root, request).includes(boost.improvementPlan))
  writeFileSync(join(planDir, 'plan.json'), JSON.stringify(updated))
  const passed = trackStudyPlanProgress(root, { ...ref, kind: 'quiz', explicitPointId: point.id, correct: true })
  assert.equal(passed?.stages[1].keyPoints[0].delayedCheck, 'passed')
  // Restore the earlier snapshot for the independent completion test.
  writeFileSync(join(planDir, 'plan.json'), JSON.stringify(updated))
  const completion = await completeStageWithSummary({
    dataDir: root, ...ref, card: normalizeCard({}, ''), recentMessages: [], client: null,
  })
  assert.equal(completion.completedStage?.status, 'completed')
  assert.equal(completion.completedStage?.keyPoints[0].quizTotal, 1)
  assert.equal(completion.completedStage?.progressReport?.pointEvaluations[0].quizTotal, 1)

  const previousPoints = listPoints(root)
  const ctx = { sessionId: 'local', cardId: 'one', source: '题组' as const, point: '词汇' }
  const q = { question: 'eager', options: ['安静', '渴望'], correctIndex: 1, explanation: '渴望' }
  assert.equal(recordPractice(root, ctx, [q,q], [1,9]), false)
  assert.equal(practiceView(root).total, 0)
  assert(recordPractice(root, ctx, [q,q], [1,0]))
  assert(!recordPractice(root, ctx, [q,q], [1,1]))
  const row = practiceView(root).rows[0]
  assert(!reviewPractice(root, { id: row.id, version: 1, option: -1 }))
  assert(reviewPractice(root, { id: row.id, version: 1, option: 1 }))
  assert(!reviewPractice(root, { id: row.id, version: 1, option: 1 }))
  assert.equal(practiceView(root).rows[0].stage, 'retest')
  assert(reviewPractice(root, { id: row.id, version: 2, option: 0 }))
  assert.equal(practiceView(root).rows[0].stage, 'passed')
  assert.equal(practiceView(root).firstCorrect, 1)
  assert.equal(practiceView(root, 'other').total, 0)
  const cross = join(root, 'objective')
  const plan = structuredClone(initial)
  plan.stages[1].keyPoints[0].name = '一元一次方程'
  savePlan(cross, plan)
  const cases: Array<[string,string,string]> = [
    ['方程 $x^2-5x+6=0$ 的两个根是什么？', '3 和 2', '1 和 6'],
    ['方程 x²+4x+4=0 的两个根是什么？', '−2 和 −2', '2 和 2'],
    ['计算：1 ÷ 4', '0.25', '4'], ['计算：12 × 3', '36', '4'],
    ['解方程：2x + 3 = 11', '4', '7'], ['解方程：-2x - 3 = 2', '-5/2', '5/2'],
    ['展开：(x + 2)(x - 3)', '-6 - x + x^2', 'x²+x-6'],
    ['欧姆定律：U=12 V，I=2 A，求R', '6 Ω', '24 Ω'],
    ['欧姆定律：R=200 Ω，U=12 V，求I', '60 mA', '6 mA'],
    ['匀速直线运动：s=120 m，t=10 s，求v', '43.2 km/h', '12 km/h'],
    ['执行 int s=0; for(int i=1;i<=5;i++){s+=i;} 后，s 的值是多少？', '15', '10'],
    ['执行 int s=2; for(int i=5;i<5;i++){s+=i;} 后，s 的值是多少？', '2', '7'],
    ['eager 的含义是什么？', '渴望的', '安静的'],
  ]
  const fence = String.fromCharCode(96).repeat(3)
  for (const [question,right,wrong] of cases) {
    const wire = JSON.stringify({ question, options:[wrong,right], correctIndex:0, explanation:'错误解析' })
    const item = takeLearnActivities(fence + 'costudy-quiz\n' + wire + '\n' + fence).quiz
    assert(item?.verified && item.options[item.correctIndex] === right && item.explanation !== '错误解析', question)
    if (item.point !== '一元一次方程' || right !== '4') continue
    const local: Parameters<typeof recordPractice>[1] = {...ctx, plan: ref, cardId:'algebra'}
    assert(!recordPractice(cross, local, [{...item, correctIndex:1-item.correctIndex}], [0]))
    assert(recordPractice(cross, local, [item], [1-item.correctIndex]))
    assert(!recordPractice(cross, local, [item], [item.correctIndex]))
    const missed = practiceView(cross).rows[0]
    assert(reviewPractice(cross, {id:missed.id, version:1, option:item.correctIndex}))
    const next = practiceView(cross).rows[0]
    assert(reviewPractice(cross, {id:next.id, version:2, option:next.options.indexOf(right)}))
    assert.equal(practiceView(cross).rows[0].stage,'passed')
    assert.equal(practiceView(cross).firstCorrect,0)
    assert.equal(getActivePlan(cross)?.stages[1].keyPoints[0].quizTotal,1)
    assert(lessonEvidence(cross,'local',ref).evidence.some(p => p.attempts.some(a => a.verified && !a.correct)))
  }
  assert.equal(checkObjective('方程 x²-5x+6=0 的两个根是什么？', ['3 和 2','2 和 3']), 'ambiguous')
  assert.equal(checkObjective('计算：1 ÷ 2', ['0.5','1/2']), 'ambiguous')
  assert.equal(checkObjective('计算：1 ÷ 0', ['0','1']), 'ambiguous')
  assert.equal(checkObjective('展开：(x+2)(x-3)', ['x²-x-6','x^2-6-x']), 'ambiguous')
  assert.equal(checkObjective('计算：2²+1', ['23','5']), undefined)
  assert.equal(checkObjective('欧姆定律：U=12 V，I=2 A，求R', ['6 A','6 V']), undefined)
  assert.equal(checkObjective('执行任意代码', ['0','1']), undefined)
  console.log('[QUIZTEST] PASS exact answers, units, algebra, C loops, vocabulary, correction and replay')
  const recovery = join(root, 'practice-recovery')
  const module = {version: 1 as const, id: 'module', title: '测试', topic: '练习', instruction: '', html: '', css: '', js: '', data: '{}'}
  const demo = {...module, id: 'comparison'}
  const change = (action: Parameters<typeof updateActivity>[3]) => updateActivity(recovery, 'test', demo, action)
  change({type:'start'})
  change({type:'save', state:'{"x":1}', samples:[{action:'x',from:0,to:1},{action:'bad data',clicks:1},{action:'y',from:0,to:Infinity}]})
  assert.deepEqual(change({type:'pin',slot:'A'}).snapshots?.A?.samples,[{action:'x',from:0,to:1}])
  change({type:'save', state:'{"x":2}'})
  assert.throws(() => change({type:'start',restore:'B'}))
  assert.throws(() => updateActivity(recovery, 'test', {...demo,questionCount:5}, {type:'pin',slot:'B'}))
  assert.throws(() => updateActivity(recovery, 'test', {...demo,questionCount:5}, {type:'start',restore:'A'}))
  assert.throws(() => change({type:'reflect',text:' '.repeat(3)}))
  assert.throws(() => change({type:'reflect',text:'x'.repeat(301)}))
  const note = change({type:'reflect',text:'观察到 x 改变'})
  assert(note.reflection?.controls.includes('A · x') && !note.score && !note.completedAt)
  const restored = change({type:'start',restore:'A'})
  assert.equal(restored.attempts,1)
  assert.equal(restored.state,'{"x":1}')
  assert.equal(restored.score, undefined)
  change({type:'pause'})
  updateActivity(recovery, 'test', module, {type: 'start'})
  const activityFile = join(recovery, '交互练习', 'test-module.json')
  writeFileSync(activityFile, '{')
  assert.equal(activityContext(recovery, 'test', module)?.attempts, 1)
  writeFileSync(activityFile, '{')
  writeFileSync(activityFile + '.bak', '{')
  assert.equal(activityContext(recovery, 'test', module), undefined)
  assert.throws(() => updateActivity(recovery, 'test', module, {type: 'start'}))
  assert.equal(readFileSync(activityFile, 'utf8'), '{')
  const log = join(recovery, '测验记录.json')
  assert(recordPractice(recovery, ctx, [q], [0]))
  writeFileSync(log, '{"version":1,"entries":[{}]}')
  assert.equal(practiceView(recovery).rows.length, 1)
  writeFileSync(log, '{')
  writeFileSync(log + '.bak', '{')
  assert(practiceView(recovery).unavailable)
  assert.throws(() => recordPractice(recovery, ctx, [q], [0]))
  assert.equal(readFileSync(log, 'utf8'), '{')
  assert.deepEqual(listPoints(root), previousPoints)
  const vocab = { ...ctx, source: '核验词库' as const, cardId: 'two' }
  const verified = { ...q, options: ['安静的', '渴望的'] }
  assert(!recordPractice(root, vocab, [{ ...verified, correctIndex: 0 }], [0]))
  assert(recordPractice(root, vocab, [verified], [1]))
  assert(!recordPractice(root, vocab, [verified], [0]))
  assert.equal(listPoints(root).find(p => p.name === 'eager')?.mastery, 0.35)
  const htmlReport = buildSessionReportHtml({ session: newLesson('初中'), practice: practiceView(root, 'local') })
  assert(htmlReport.includes('首答正确 2 / 3') && htmlReport.includes('复测通过 1') && htmlReport.includes('本地核验 1 题'))
  const trail = learningTrail(lessonEvidence(root, 'local').evidence.find(e => e.name === '词汇')!)
  assert.deepEqual(trail, {first:'1 / 2',correction:'1 / 1',retest:'1 / 1',status:'复测通过'})
  const roleA = createSession(root, '', { cardId: 'role-test-A' })
  const roleB = createSession(root, '', { cardId: 'role-test-B' })
  const scope = { planId: 'plan-algebra-test', stageId: 'intro' }
  appendMessage(root, roleA.id, 'assistant', '讲解', undefined, { studyPlan: scope, observed: { seen: ['概念'], taught: ['概念'] } })
  const unassessed = lessonEvidence(root, roleA.id, scope)
  assert.equal(unassessed.evidence[0].attempts.length, 0)
  assert.equal(unassessed.evidence[0].taught, true)
  assert.equal(unassessed.evidence[0].move?.step, 'probe')
  assert.equal(unassessed.due.length + unassessed.profile.weakPoints.length, 0)
  assert(recordPractice(root, { ...ctx, sessionId: roleA.id, plan: scope }, [q], [0]))
  assert.equal(lessonEvidence(root, roleA.id, scope).profile.weakPoints.length, 1)
  assert.equal(lessonEvidence(root, roleB.id, scope).evidence.length, 0)
  assert.equal(lessonEvidence(root, roleA.id, { ...scope, stageId: 'next' }).practice.total, 0)
  assert.equal(lessonEvidence(root, roleA.id, null).practice.total, 0)
  assert.equal(lessonEvidence(root, '').practice.total, 0)
  assert.equal(lessonEvidence(root).practice.total, 4)
  assert(recordPractice(root, { ...ctx, sessionId: roleB.id, plan: scope }, [q], [1]))
  assert.equal(lessonEvidence(root, roleB.id, scope).evidence[0].move?.step, 'retest')
  assert.equal(lessonEvidence(root, roleA.id, scope).evidence.find(e => e.name === '词汇')?.move?.step, 'hint')
  assert.equal(lessonEvidence(root, 'local').evidence.find(p => p.name === 'eager')?.mastery, 0.35)
  assert.equal(lessonEvidence(root, roleA.id, scope).evidence[0].mastery, undefined)
  const material: import('../../shared/practice').MaterialExcerpt[] = []
  const stamp = new Date().toISOString()
  savePlan(root, {id:scope.planId,title:'测试教材',course:'英语',stage:'高中',pace:'standard',sourceFiles:[],
    createdAt:stamp,updatedAt:stamp,activeStageIndex:0,stages:[{id:'intro',index:0,title:'词汇',goal:'eager',
      estimatedMinutes:20,sourceRefs:['第一章'],chunkIds:['c1'],keyPoints:[],status:'active'}]},
    [{id:'c1',fileName:'测试教材.pdf',sectionTitle:'第一章',page:3,text:'eager 词汇原文 <script>测试</script>'}])
  assert(buildStudyPlanPromptBlock(root, '怎么计算圆的面积', material).includes('不得声称来自教材'))
  assert.equal(material.length, 0)
  const sources = readPlanSources(root, scope.planId)
  assert.deepEqual(retrieveMaterialChunks(sources, 'eager', ['missing']), [])
  assert.deepEqual(retrieveMaterialChunks(sources, '为什么？'), [])
  const tail = { ...sources[0], text: '前'.repeat(1200) + 'eager' }
  assert(retrieveMaterialChunks([tail], 'eager')[0].text.endsWith('eager'))
  assert.deepEqual(retrieveMaterialChunks([{...tail, sectionTitle:'quiet'}], 'quiet'), [])
  console.log('[QUIZTEST] PASS practice evidence, matched citations, private boost advice and recovery')
  assert(buildStudyPlanPromptBlock(root, 'eager', material).includes('词汇原文'))
  assert.equal(material[0].location, '测试教材.pdf p.3 · 第一章')
  appendMessage(root, roleA.id, 'assistant', '测验', undefined, {studyPlan:scope,material,quiz:{id:'one',...q}})
  const nextDay = new Date()
  nextDay.setDate(nextDay.getDate()+1)
  const resume = resumeLesson(root, roleA.id, scope, practiceView(root,roleA.id,scope), nextDay)
  assert.equal(resume.mistakes.length, 1)
  assert(resume.pending.includes('一道题'))
  appendMessage(root, roleA.id, 'assistant', '角色讲解样例', undefined, {studyPlan:scope,explains:'one'})
  const traced = lessonEvidence(root, roleA.id, scope)
  const traceHtml = buildSessionReportHtml({session:newLesson('高中'),evidence:traced.evidence,practice:traced.practice})
  assert(traceHtml.includes('角色讲解样例') && traceHtml.includes('测试教材.pdf p.3') &&
    traceHtml.includes('词汇原文') && !traceHtml.includes('<script>测试'))
  assert(!lessonEvidence(root,roleB.id,scope).evidence[0].attempts[0].material)
  console.log('[QUIZTEST] PASS source snapshots, escaped report, role isolation, yesterday and retest counts')
  const unrelated = { ...scope, stageId:'other' }
  appendMessage(root,roleA.id,'assistant','其他阶段原文',undefined,{studyPlan:unrelated,observed:{seen:[],taught:['其他阶段']}})
  appendMessage(root,roleA.id,'user','怎样分解这个式子？')
  appendMessage(root,roleA.id,'assistant','提取公因式 <script>测试</script>',undefined,
    {studyPlan:scope,observed:{seen:[],taught:['因式分解','一元二次方程']},material})
  appendMessage(root,roleA.id,'assistant','比较两种新概念',undefined,
    {studyPlan:scope,observed:{seen:[],taught:['新概念甲','新概念乙']},adaptivePoint:'新概念甲',
      adaptiveStep:'visual',teaching:{label:'换种方式看',reason:'上次读图出现困难'}})
  const scoped = lessonEvidence(root,roleA.id,scope)
  const pdf = buildSessionReportHtml({session:newLesson('高中'), scopeLabel:'当前阶段', mixedSession:true,
    evidence:scoped.evidence,practice:scoped.practice})
  assert(pdf.includes('同次讲解') && pdf.includes('上次读图出现困难') && pdf.includes('尚无后续作答'))
  assert(pdf.includes('怎样分解这个式子') && pdf.includes('建议先学') && pdf.includes('同源 · 测试教材'))
  assert(!pdf.includes('其他阶段原文') && !pdf.includes('<script>测试') && pdf.includes('暂无核验首答'))
  const targets = [...pdf.matchAll(/href="#proof-(\d+)"/g)]
  assert(targets.length >= 3 && targets.every(m => pdf.includes('id="proof-'+m[1]+'"')))
  console.log('[QUIZTEST] PASS knowledge map, prerequisite links, scoped lesson, safe export and evidence anchors')
  const decisions: Decision[] = []
  const later = new Date(Date.now() + 25 * 3600000)
  const tomorrow = lessonEvidence(root, 'local', undefined, decisions, later)
  assert.equal(tomorrow.evidence.find(e => e.name === '词汇')?.move?.step, 'review')
  assert(tomorrow.due.some(d => d.name === '词汇'))
  assert.equal(selectDecision(decisions, '今天复习什么')?.move.step, 'review')
  assert.equal(selectDecision(decisions, '改成讲一下斜面受力'), undefined)
  assert.equal(selectDecision(decisions, '词汇只讲解不出题'), undefined)
  const feedbackPoint = '词汇'
  const feedback = (text: string, step: 'hint' | 'visual' | 'foundation') =>
    selectDecision(decisions, text, '', feedbackPoint, { step, lowPractice: true })?.move.step
  assert.equal(feedback('还是没听懂', 'hint'), 'visual')
  assert.equal(feedback('词汇，还是没听懂', 'visual'), 'foundation')
  assert.equal(feedback('我还是不懂', 'foundation'), 'probe')
  assert.equal(feedback('继续', 'hint'), 'probe')
  assert.equal(feedback('复测', 'hint'), 'retest')
  assert.equal(feedback('给个提示', 'visual'), 'hint')
  assert.equal(feedback('我还是不懂斜面受力', 'visual'), undefined)
  assert.equal(selectDecision(decisions, '继续', '', feedbackPoint, {step:'hint'})?.move.step, 'retest')
  assert.equal(selectDecision(decisions, '继续', '', '不存在的知识点', {step:'hint'}), undefined)
  assert.equal(decisions.find(d => d.move.point === feedbackPoint)?.move.step, 'review')
  console.log('[QUIZTEST] PASS repeated confusion, topic boundaries, low practice and explicit retest')
  assert.equal(selectDecision(decisions, '还是不懂', '', '词汇')?.move.step, 'visual')
  assert.equal(lessonEvidence(root, 'local').evidence.find(e => e.name === '词汇')?.move?.step, 'retest')
  console.log('[QUIZTEST] PASS next-day review, topic change, correction and explicit preferences')
  assert(dailyCounts(root).total > 0)
  writeAgentState(root, { enabled: true, lastAt: '', lastCount: 0, resetAt: new Date().toISOString() })
  assert.equal(dailyCounts(root).total, 0)
  assert(loadMessages(root, roleA.id).length > 0)
  console.log('[QUIZTEST] PASS unassessed, scoped mistakes, roles, stage and all subjects')
  console.log('[QUIZTEST] PASS verified mastery and session report')
  console.log('[QUIZTEST] PASS first attempts, replay and session isolation')
  const unbound = createSession(root)
  assert(appendMessage(root, unbound.id, 'user', '这是一段未标记角色的旧会话。').ok)
  assert(appendMessage(root, unbound.id, 'assistant', '这是旧版答复。').ok)
  const first = ensureSessionForCard(root, 'role-first')
  assert.notEqual(first.id, unbound.id)
  assert.equal(loadMessages(root, unbound.id).length, 2)
  assert.equal(collectChunks(root, 'role-first').length, 0)
  bindSessionCard(root, unbound.id, 'role-first')
  assert.equal(collectChunks(root, 'role-first')[0]?.sessionId, unbound.id)
  assert.equal(collectChunks(root, 'role-second').length, 0)
  console.log('[GENUITEST] PASS v1.0.29 history, legacy completion, concurrent report and role ownership')
}
