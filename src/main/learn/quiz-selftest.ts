import { verifyReleaseCompatibility } from './release-compat-selftest'
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserWindow } from 'electron'

const fence = '\x60\x60\x60'
const wrap = (card: object): string => fence + 'costudy-quiz\n' + JSON.stringify(card) + '\n' + fence

// Real Chromium input through the frame + Worker render loop, not a synthetic input event.
async function verifyRangeDrag(win: BrowserWindow) {
  const wc = win.webContents
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  for (let i=0; i<60; i++) {
    await wait(50)
    const frame = wc.mainFrame.frames.find(f => f.url === 'about:srcdoc')
    if (!frame || !(await frame.executeJavaScript('!!document.getElementById("reading")'))) continue
    await wait(700)
    await wc.executeJavaScript("document.querySelector('.learn-generated iframe').scrollIntoView({block:'center',behavior:'instant'})")
    await wait(150)
    const box = await wc.executeJavaScript(`(() => {
      const f=document.querySelector('.learn-generated iframe')
      const r=f.getBoundingClientRect()
      return {x:r.x+f.clientLeft,y:r.y+f.clientTop}
    })()`)
    const rect = await frame.executeJavaScript(`(() => {
      const r=document.querySelector('input[type=range]').getBoundingClientRect()
      return {x:r.x,y:r.y+r.height/2,w:r.width}
    })()`) as {x:number;y:number;w:number}
    const at = (portion: number) => ({ x:Math.round(box.x+rect.x+portion*rect.w),y:Math.round(box.y+rect.y) })
    const read = () => frame.executeJavaScript('Number(document.getElementById("reading").textContent)')
    const values: number[] = []
    wc.debugger.attach()
    const mouse = (type:string, pos:number) => wc.debugger.sendCommand('Input.dispatchMouseEvent',
      { type, button:'left', buttons:type==='mouseReleased'?0:1, clickCount:1, ...at(pos) })
    try {
      await mouse('mousePressed', .5)
      await wait(60)
      for (const fraction of [.64,.82,.32,.15]) {
        await mouse('mouseMoved', fraction)
        await wait(110)
        values.push(Number(await read()))
      }
    } finally {
      try { await mouse('mouseReleased', .15) } finally { wc.debugger.detach() }
    }
    await wait(120)
    if (!(values[0] > 52 && values[1] > values[0] && values[2] < 45 && values[3] < values[2] && await read() === values[3]))
      throw Error('Slider drag interrupted: ' + values)
    console.log('[QUIZTEST] PASS continuous slider drag and live redraw', values)
    return
  }
  throw Error('Missing slider frame')
}

export async function runQuizSelfTest(win: BrowserWindow): Promise<void> {
  await verifyReleaseCompatibility()
  const quiz = {
    question: '方程 $x^2-7x+12=0$ 的两个根是什么？',
    options: ['3 和 4', '2 和 6', '−3 和 −4', '1 和 12'],
    correctIndex: 0,
    explanation: '拆成 $(x-3)(x-4)$，回代也可以确认。',
    ignored: '<tool_call>get_current_time</tool_call>',
  }
  const followUp = {
    ...quiz,
    question: '方程 $x^2-9x+20=0$ 的两个根是什么？',
    options: ['4 和 5', '2 和 10', '−4 和 −5', '1 和 20'],
    explanation: '拆成 $(x-4)(x-5)$。两个因式中至少有一个等于零。',
  }
  const faults: string[] = []
  let revisions = 0
  const moves: string[] = []
  const styles: string[] = []
  let continuationSeen = false, repairs = 0, statusSeen = false
  const requests: Array<{ text: string; guide: boolean; followup: boolean }> = []
  const server = createServer((req, res) => {
    if (req.method !== 'POST') { res.writeHead(404).end(); return }
    let body = ''
    req.setEncoding('utf8')
    req.on('data', (part: string) => { body += part })
    req.on('end', () => {
      const { messages, stream } = JSON.parse(body) as { messages: Array<{ content: string }>; stream?: boolean }
      const text = messages.at(-1)?.content ?? ''
      const followup = messages[0].content.includes('【测验讲解】')
      requests.push({ text, followup, guide: messages[0].content.includes('costudy-quiz') })
      const guide = messages[0].content
      if (followup) styles.push(guide)
      if (followup) moves.push(/【本轮教学决策】([^。]+)/.exec(guide)?.[1] ?? 'none')
      const fixing = guide.includes('【测验补全】')
      if (fixing) repairs++
      if (text === '再出五到吧') continuationSeen = guide.includes('最近一组已提交') &&
        guide.includes('自测 5/5') && guide.includes('questions 数组必须恰好有 5 项')
      if (text === '为什么没有') statusSeen = guide.includes('未生成有效卡片') && guide.includes('questions 数组必须恰好有 5 项')
      const set = (title: string) => fence + 'costudy-quiz-set\n' + JSON.stringify({ title, questions:
        Array.from({length:5}, (_,i) => ({question: title + '第' + i + '题', options:['正确词义','错词一','错词二','错词三'],
          correctIndex:0, explanation:'正确答案是A。'})) }) + '\n' + fence
      const trialFault = /【演示修复】沙箱检查失败：(\S+)/.exec(guide)?.[1]
      if (trialFault) faults.push(trialFault)
      const editDemo = guide.includes('【连续修改演示】') && !trialFault
      if (editDemo && guide.includes('"from":2,"to":-2') && guide.includes('ui.load().a') &&
          guide.includes('"A":[{"action":"a"') && guide.includes('"B":[{"action":"a"') &&
          !guide.includes('privateSnapshotValue')) revisions++
      const demo = (js: string, html = '<button data-action="plot">画图</button>') =>
        fence + 'costudy-ui\n' + JSON.stringify({version:1,title:'二次函数',topic:'函数',instruction:'改变参数',css:'',data:{a:2},html,js}) + '\n' + fence
      const working = demo('let a=ui.load().a;ui.on(()=>{ui.save({a});ui.render("<p>完成</p>")})')
      const output = trialFault ? (text.includes('故障') ? demo('throw Error()') : working) :
        text === '出两道跨学科选择题' ? fence + 'costudy-quiz-set\n' + JSON.stringify({ title: '跨学科检查', questions: [
          {question:'计算：8 × 7', options:['49','56'], correctIndex:0, explanation:'错误解析'},
          {question:'哪一项描述更贴切？', options:['甲','乙'], correctIndex:1, explanation:'按题意比较',verified:true},
        ]}) + '\n' + fence :
        text === '滑块连续拖动测试' ? demo(`
          function draw(v) {
            ui.save({a:v})
            ui.render('<div><label>a<input type="range" data-action="a" min="0" max="100" value="'+v+'"></label><span id="reading">'+v+'</span></div>')
          }
          ui.on(e=>draw(Number(e.value)))
          draw(50)
        `) :
        text === '空按钮' ? demo('ui.on(()=>{})') :
        text === '无监听' ? demo('let a=1') :
        text === '空图演示' ? demo('ui.on(()=>{})','<svg></svg>') :
        text === '脚本测试' ? demo('ui.on(()=>document.body)') :
        text === '格式测试' ? fence + 'costudy-ui\n{}\n' + fence :
        text.includes('故障') ? demo('ui.on(()=>{throw Error()})') :
        editDemo ? working : text.startsWith('分解训练') ? wrap({ ...quiz, point: '分解专题', question: text + quiz.question }) :
        followup && guide.includes('【本轮教学决策】换种方式看') ? fence + 'costudy-ui\n' + JSON.stringify({
          version: 1, title: '观察因式', topic: '分解专题', instruction: '点开观察乘积', css: '',
          html: '<button data-action="open">展开</button>', js: 'ui.on(()=>ui.render("<p>(x-3)(x-4)</p>"))',
        }) + '\n' + fence :
        guide.includes('【错题变式】') ? wrap(followUp) : fixing ? (repairs === 1 ? set('第二组') : '仍然只有文字')
        : text === '再出五到吧' ? set('续题组')
        : text === '考我五个单词' ? set('第一组')
        : text === '再来五个吧' ? '五个词。\n【交互演示】第二组｜词汇。共 5 题，全部作答后查看自测结果和解析。'
        : text === '再出五道选择题' ? '题目都在这里了。'
        : text === '为什么没有' ? set('补发组')
        : followup ? '接着讲解刚才的作答。' : text.includes('坏格式')
        ? wrap({ answer: 1 })
        : text.includes('普通代码')
          ? fence + 'js\nconst n = 1;\n' + fence + '\n' + fence + '`md\n' + wrap({ ...quiz, ignored: '' }) + '\n' + fence + '`'
          : wrap(messages.some((message) => message.content.includes(quiz.question)) ? followUp : quiz)
      if (stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: output.slice(0, 17) } }] }) + '\n\n')
        res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: output.slice(17) }, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n')
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: output }, finish_reason: 'stop' }] }))
      }
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('无法启动本地测试模型')
  process.env.COSTUDY_LLM_BASE_URL = 'http://127.0.0.1:' + address.port
  process.env.COSTUDY_LLM_MODEL = 'mock-quiz'
  process.env.COSTUDY_LLM_API_KEY = 'local-test-placeholder'
  try {
    const result = await win.webContents.executeJavaScript('(async () => {' + ANSWER_FLOW + '})()')
    if (requests.length !== 8 || requests.filter((request) => request.followup).length !== 2 ||
      !requests.every((request) => request.guide)) {
      throw new Error('首次提交应各接续一次，重试和恢复历史不得重复讲解，测试请求：' + JSON.stringify(requests))
    }
    const host = (js: string) => win.webContents.executeJavaScript(js)
    const send = async (text: string) => {
      const before = await host('document.querySelectorAll(".learn-generated").length')
      await host(`(() => {const el=document.querySelector('.dock input.input'); el.value=${JSON.stringify(text)};
        el.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.dock .send').click()})()`)
      for (let i = 0; i < 140; i++) {
        if (await host('document.querySelectorAll(".learn-generated").length > ' + before)) return
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      throw Error('No card: ' + text + ' ' + JSON.stringify(requests.slice(-3)))
    }
    await send('考我五个单词')
    await send('再来五个吧')
    const latest = async () => host('(async()=>{const a=window.costudy;return (await a.sessionMessages((await a.sessionEnsure()).id)).at(-1)})()')
    const second = await latest()
    if (second.generated?.module?.questionCount !== 5 || repairs !== 1 ||
        await host('document.querySelector(".learn-thread").innerText.includes("【交互演示】")')) throw Error('Quiz repair failed')
    const options = JSON.parse(second.generated.module.js.split(';\n')[0].slice('const questions = '.length))
    if (options.some((q: {correctIndex:number; explanation:string}) =>
      q.explanation !== '正确答案是' + String.fromCharCode(65 + q.correctIndex) + '。')) throw Error('Stale option letter')
    const slots = options.map((q: {correctIndex:number}) => q.correctIndex)
    if (new Set(slots).size !== 4 || slots.some((v: number, i: number) => v === slots[i-1])) throw Error('Unbalanced quiz')
    const widget = async (js: string, title = '第二组') => {
      for (let i = 0; i < 120; i++) {
        for (const frame of win.webContents.mainFrame.frames.filter(f => !f.detached && f.url === 'about:srcdoc')) {
          if (await frame.executeJavaScript('document.body.innerText.includes(' + JSON.stringify(title) + ') && (' + js + ')')) return
        }
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      throw Error('Repaired quiz interaction failed: ' + js)
    }
    for (let i = 0; i < slots.length; i++) {
      await widget(`(() => {const el=document.querySelector('input[name=q${i}][value="${slots[i]}"]');
        if (!el || !el.closest('label').textContent.includes('正确词义')) return false;
        el.click(); return true})()`)
      await widget(`document.body.innerText.includes('已作答 ${i+1} / 5')`)
      if (i === 1) {
        await host('document.querySelector(".home-pill").click()')
        for (let n=0; n<80 && !await host('document.querySelector("[data-hm-start]")?.dataset.module'); n++)
          await new Promise(resolve => setTimeout(resolve,50))
        if (await host('document.querySelector("[data-hm-start]")?.dataset.module') !== second.generated.module.id)
          throw Error('Missing home resume target')
        await host('document.querySelector("[data-hm-start]").click()')
        await widget("document.body.innerText.includes('已作答 2 / 5')")
        console.log('[QUIZTEST] PASS home resume returns to partially completed quiz')
      }
    }
    await widget('(() => {document.querySelector("[data-action=submit]").click();return true})()')
    await widget('document.body.innerText.includes("自测得分 5 / 5")')
    for (let i=0; i<60 && !await host('!!document.querySelector(".generated-next button")'); i++)
      await new Promise(resolve => setTimeout(resolve, 50))
    if (!await host('document.querySelector(".generated-next button")?.textContent.includes("变式提升")'))
      throw Error('Missing targeted next action')
    const beforeSet = await host('window.costudy.learnOverview().then(o=>o.practice.total)')
    await send('再出五到吧')
    const afterSet = await host('window.costudy.learnOverview().then(o=>o.practice.total)')
    if (afterSet < 7 || afterSet !== beforeSet) throw Error('Set missing or duplicated')
    if (!continuationSeen || (await latest()).generated?.module?.questionCount !== 5 || Number(repairs) !== 1)
      throw Error('Missing submission context or typo continuation')
    await send('再出五道选择题')
    if ((await latest()).generated?.status !== 'invalid' || Number(repairs) !== 2) throw Error('Missing repair limit')
    await send('为什么没有')
    if ((await latest()).generated?.module?.questionCount !== 5 || !statusSeen || Number(repairs) !== 2) throw Error('Recovery failed')
    if (moves[0] !== '分步提示') throw Error('Missing first hint ' + moves)
    const baseline = await host('window.costudy.learnOverview().then(o=>o.practice.verified)')
    await send('出两道跨学科选择题')
    for (const label of ['56','乙']) {
      await widget('(() => {const input=[...document.querySelectorAll("label")].find(l=>l.textContent.trim()==="' + label + '")?.querySelector("input");if(!input)return false;input.click();return true})()', '哪一项描述更贴切')
      await widget('document.body.innerText.includes("已作答 ' + (label === '56' ? 1 : 2) + ' / 2")', '哪一项描述更贴切')
    }
    await widget('(() => {document.querySelector("[data-action=submit]").click();return true})()', '哪一项描述更贴切')
    await widget('["自测得分 2 / 2","本地核验","模型参考"].every(t=>document.body.innerText.includes(t))', '哪一项描述更贴切')
    for (let n=0;n<60 && await host('window.costudy.learnOverview().then(o=>o.practice.verified)') === baseline;n++)
      await new Promise(resolve=>setTimeout(resolve,50))
    if (await host('window.costudy.learnOverview().then(o=>o.practice.verified)') !== baseline + 1) throw Error('Mixed set verification')
    console.log('[QUIZTEST] PASS mixed set with wrong key and forged marker through desktop chat')
    const planReady = await host(`(async () => {
      const now = new Date().toISOString()
      return (await window.costudy.studyPlan.save({plan:{ id:'plan-demo-trace',title:'测试讲义',course:'数学',stage:'高中',
        pace:'standard',sourceFiles:[],createdAt:now,updatedAt:now,activeStageIndex:0,
        stages:[{id:'st1',index:0,title:'二次函数',goal:'滑块连续拖动测试',estimatedMinutes:20,sourceRefs:['第一节'],
          chunkIds:['c1'],keyPoints:[],status:'active'}]},
        chunks:[{id:'c1',fileName:'数学讲义.pdf',sectionTitle:'第一节',page:6,text:'滑块连续拖动测试 · 二次函数原文'}]})).ok
    })()`)
    if (!planReady) throw Error('Missing study plan')
    await send('滑块连续拖动测试')
    await verifyRangeDrag(win)
    const quoted = await host(`(() => {
      const group = document.querySelector('.learn-thread .lesson-excerpts')
      if (!group) return "missing"
      group.querySelector('summary').click()
      group.querySelector(':scope > details > summary').click()
      const box = document.querySelector('.v-comp .dock input.input')
      box.value='为什么？'
      group.querySelector('button').click()
      const valid = group.open && group.querySelector('details').open && box.value.includes('数学讲义.pdf p.6') &&
        box.value.includes('二次函数原文') && box.value.endsWith('为什么？')
      box.value=''
      box.dispatchEvent(new Event('input',{bubbles:true}))
      return valid
    })()`)
    if (quoted !== true) throw Error('Source expansion or draft insertion failed')
    console.log('[QUIZTEST] PASS material retrieval, source expansion and question draft')
    const visual = await host(`(async () => {
      const api = window.costudy
      const id = (await api.cards.create('教学策略测试', {exercise:'中'}))?.id
      const sessionId = (await api.sessionEnsure()).id
      if (!id) throw Error('Missing test role')
      let visual = false
      for (let i=0; i<3; i++) {
        const patch = i === 0 ? { explain: 10, errorMode: '引导自检', exercise:'少', dims:{abstract:10} }
          : { explain: 90, errorMode: '让他先试完', exercise:'多', dims:{abstract:90,patience:90} }
        if (!(await api.cards.save(id, patch)).ok) throw Error('Role save failed')
        const { quiz } = await api.learnReply({ sessionId, text:'分解训练' + i })
        const saved = await api.learnQuizAnswer(sessionId, {quizId:quiz.id, optionIndex:(quiz.correctIndex+1)%4})
        if (!saved.newlyRecorded) return false
        const result = await api.learnReply({sessionId,text:'请讲解刚提交的答案。',quizFollowupId:quiz.id})
        const turn = (await api.sessionMessages(sessionId)).at(-1)
        if (!turn.teaching?.reason || !turn.teaching.label || !turn.adaptivePoint || turn.adaptiveStep !== ['hint','visual','foundation'][i]) return false
        if (i===1) visual = result.generated?.status === 'ready' && result.generated.module.title === '观察因式'
      }
      return visual
    })()`)
    if (!visual || moves.slice(-3).join('/') !== '分步提示/换种方式看/补前置知识') throw Error('Unexpected teaching sequence: '+moves)
    const [hint, demo, basics] = styles.slice(-3)
    if (!hint.includes('本次带练方式：先让学生用代入') || !hint.includes('平时不主动加题') ||
        !hint.includes('先问一个关键问题') || !demo.includes('先完整示范') || !demo.includes('先听完思路') ||
        !demo.includes('每个要点后邀请') || demo.includes('平时不主动加题') ||
        !demo.includes('本次带练方式：让学生预测变量关系') || !basics.includes('本次带练方式：先讲原理，再用例子验证，每次拆一小步'))
      throw Error('Role-specific tutoring instructions missing or stale')
    console.log('[QUIZTEST] PASS role changes, practice frequency, correction and role-specific adaptive methods')
    console.log('[QUIZTEST] PASS adaptive hint, interactive visualization, prerequisites and next action')
    console.log('[QUIZTEST] PASS consecutive sets, balanced keys, 5/5, one repair, failure feedback and recovery')
    const screenshotDir = process.env.COSTUDY_UI_SHOT_DIR
    if (screenshotDir) {
      const image = await win.webContents.capturePage()
      writeFileSync(join(screenshotDir, 'quiz-review.png'), image.toPNG())
    }
    const continuity = await host(`(async () => {
      const api = window.costudy, sessionId = (await api.sessionEnsure()).id
      const ask = async text => (await api.learnReply({sessionId,text,interactive:true})).generated
      for (const prompt of ['格式测试','无监听','空按钮','空图演示','脚本测试']) {
        const result = await ask(prompt)
        if (result?.status !== 'ready') return prompt + ' failed'
      }
      const messages = () => api.sessionMessages(sessionId)
      const id = (await messages()).at(-1).generated.module.id
      const activity = async action => (await api.learnActivity(sessionId,id,action)).record
      if ((await activity({type:'read'})).attempts !== 0) return 'trial leaked'
      await activity({type:'start'})
      await activity({type:'save',state:'{"a":2,"privateSnapshotValue":1}',control:{action:'a',from:1,to:2}})
      await activity({type:'pin',slot:'A'})
      await activity({type:'save',state:'{"a":-2}',control:{action:'a',from:2,to:-2}})
      await activity({type:'pin',slot:'B'})
      for (const text of ['加一条对称轴','把顶点也标出来']) {
        if ((await ask(text))?.module?.id !== id) return 'new id'
      }
      if (!(await ask('增加故障演示'))?.updateFailed) return 'no fallback'
      if ((await ask('加一条辅助线'))?.module?.id !== id) return 'lost after failure'
      const stored = await activity({type:'read'})
      if (stored.attempts !== 1 || JSON.parse(stored.state).a !== -2) return 'state lost'
      return (await messages()).filter(m=>m.generated?.module?.id===id).length
    })()`)
    if (continuity !== 1 || revisions !== 4 || faults.join('/') !== 'protocol/listener/controls/controls/browser-api/script')
      throw Error('Demo checks: '+JSON.stringify({continuity,revisions,faults}))
    console.log('[QUIZTEST] PASS isolated trial, bounded repair, repeated edits, control context and failed revision recovery')
    const workshop = await host(`(async () => {
      document.querySelector('.proto-picker-item')?.click()
      const wait = () => new Promise(r => setTimeout(r, 50))
      const read = s => document.querySelector('#stage .v-studio ' + s)
      const note = () => read('[data-teaching-style]')
      // Slider hydration and the editor's save listeners attach independently.
      const ready = () => note()?.textContent.includes('先完整示范') && !window.__ceHydrating &&
        read('[data-in="name"]')?.value === '教学策略测试' && read('[data-ce-status]')?.textContent === '已保存'
      for (let i=0; i<80 && !ready(); i++) await wait()
      if (!ready()) return 'editor not ready'
      if (!note()?.offsetWidth || !note().textContent.includes('先完整示范')) return note()?.textContent || 'missing'
      read('[data-errormode] [data-value="引导自检"]').click()
      read('[data-exercise] [data-value="少"]').click()
      const slider = read('[data-dim="explain"] [data-slider]')
      slider.value='15'
      slider.dispatchEvent(new Event('input',{bubbles:true}))
      for (let i=0; i<60; i++) {
        await wait()
        const card = await window.costudy.cards.get((await window.costudy.sessionEnsure()).cardId)
        if (card?.explain===15 && card.exercise==='少' && card.errorMode==='引导自检' &&
            note().textContent.includes('先问一个关键问题') && note().textContent.includes('自行检查') &&
            note().textContent.includes('卡住时，只问一个')) return 'ok'
      }
      return note().textContent + ' ' + read('[data-ce-status]')?.textContent
    })()`)
    if (workshop !== 'ok') throw Error('Workshop strategy sync: ' + workshop)
    console.log('[QUIZTEST] PASS live workshop preview and persisted teaching preferences')
    console.log('[QUIZTEST] ' + JSON.stringify(result))
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

const ANSWER_FLOW = String.raw`
const api = window.costudy;
const q = (selector) => document.querySelector(selector);
const check = (condition, message) => { if (!condition) throw new Error(message); };
const wait = async (predicate) => {
  for (let i = 0; i < 160; i++) {
    const value = predicate();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  throw new Error('Timed out at ' + String(predicate).slice(0, 160));
};
const switchTo = async (view) => {
  q('[data-ob-skip]')?.click();
  window.__costudySetActive(view);
  await wait(() => view === 2 ? q('.learn-thread') : !q('.learn-thread'));
  q('[data-ob-skip]')?.click();
};
const send = async (text) => {
  const input = await wait(() => q('.dock input.input:enabled'));
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  q('.dock .send').click();
  return input;
};

await switchTo(2);
await api.profileSetEnabled(false);
const session = await api.sessionEnsure();
for (const phase of ['goal', 'probe', 'breakdown', 'teach', 'check']) {
  check((await api.sessionAdvance(session.id, phase)).ok, 'Failed to set test phase ' + phase);
}
window.dispatchEvent(new Event('costudy:session-updated'));
check(!q('[data-learn-practice], [data-learn-quiz]'), 'Manual quiz buttons should be absent');
const input = await send('给我一道同类题，我想自己试试。');
input.value = '保持草稿';
input.dispatchEvent(new Event('input', { bubbles: true }));

const first = await wait(() => q('.learn-quiz[data-quiz-pending]'));
check(first.querySelectorAll('input[type=radio]').length === 4, 'Missing options');
check(first.querySelector('.quiz-explanation').hidden && !first.textContent.includes('回代'), 'Leaked the solution');
check(first.querySelector('button').disabled && first.querySelector('.katex'), 'Submission guard or formula missing');
check(!q('.learn-thread').innerText.includes('correctIndex'), 'JSON leaked into visible thread');
const firstId = first.dataset.quizId;
check(!(await api.learnQuizAnswer(session.id, { quizId: firstId, optionIndex: 8 })).ok, 'Invalid option accepted');
check(!(await api.learnQuizAnswer('wrong-session', { quizId: firstId, optionIndex: 2 })).ok, 'Wrong session accepted');
const byText = (form, label) => [...form.querySelectorAll('label')].find(row => row.textContent.includes(label)).querySelector('input');
const wrong = Number(byText(first,'2 和 6').value);
const right = Number(byText(first,'3 和 4').value);
first.querySelector('select').value = '看过提示';
byText(first,'2 和 6').click();
first.querySelector('button').click();
await wait(() => q('.learn-quiz[data-quiz-state=wrong]'));
check(first.querySelector('[data-result=correct] input').value === String(right), 'Incorrect answer key revealed');
check(!first.querySelector('.quiz-explanation').hidden, 'Missing explanation');
check(input.value === '保持草稿', 'Quiz changed composer draft');
check((await api.sessionEnsure()).phase === 'teach', 'Wrong response did not return to teaching');
check((await api.learnQuizAnswer(session.id, { quizId: firstId, optionIndex: wrong })).ok, 'Retry was not idempotent');
check(!(await api.learnQuizAnswer(session.id, { quizId: firstId, optionIndex: right })).ok, 'Answer can be overwritten');
const history = await api.sessionMessages(session.id);
check(history.filter(item => item.quizAnswer?.quizId === firstId).length === 1, 'Duplicate answers persisted');
await wait(() => q('.learn-thread').textContent.includes('接着讲解刚才的作答。'));
check((await api.sessionMessages(session.id)).filter(item => item.role === 'user').length === 2, 'Automatic explanation added a duplicate user turn');

const overview = await api.learnOverview();
check(overview.evidence.some(p=>p.attempts.some(a=>a.mode==='看过提示')), 'Missing self-report');
check(overview.practice.total === 1 && overview.practice.rows.length === 1 && overview.profile.counts.openMistakes === 1, 'Duplicate or missing mistake');
q('[data-acc-trigger]').click();
(await wait(() => q('[data-acc-act=profile]'))).click();
await wait(() => q('[data-scope=current][aria-pressed=true]'));
check(!q('.ov-panel').textContent.includes('45%') && q('.ov-proof').textContent.includes('2 和 6'), 'Missing answer evidence');
q('[data-ov-tab=map]').click();
check(q('.km-node') && q('.km-action').textContent.includes('订正'), 'Missing evidence-based action');
q('.km-action [data-knowledge]').click();
check(q('[data-proof] details[open] .ov-proof')?.textContent.includes('2 和 6'), 'Map did not open first answer');
const profileBox = q('.ov-panel'), backdrop = q('.ov-mask'), scopeAll = q('[data-scope=all]');
const listHeight = q('[data-ov-list]').offsetHeight;
q('[data-ov-tab=map]').click();
scopeAll.focus();
scopeAll.click();
check(profileBox.isConnected && backdrop.isConnected && q('.km-node'), 'Profile disappeared while changing scope');
await wait(() => q('[data-scope=all][aria-pressed=true]'));
check(profileBox === q('.ov-panel') && backdrop === q('.ov-mask') && document.activeElement === scopeAll,
  'Scope change replaced panel, backdrop or focus');
check(q('[data-ov-tab=map][aria-selected=true]') && q('.km-node') && q('.ov-sub').textContent.includes('全部学科'),
  'Profile lost selected tab or did not refresh scope');
q('[data-scope=current]').click();
await wait(() => q('[data-scope=current][aria-pressed=true]'));
scopeAll.click();
q('[data-scope=current]').click();
await new Promise(resolve => setTimeout(resolve, 100));
check(q('[data-scope=current][aria-pressed=true]') && !profileBox.hasAttribute('aria-busy'), 'Late scope response replaced current scope');
for (const key of ['weak', 'due', 'map', 'mistakes']) {
  q('[data-ov-tab=' + key + ']').click();
  check(q('.ov-panel') === profileBox && q('[data-ov-list]').offsetHeight === listHeight, 'Profile layout jumped on ' + key);
}
(await wait(() => q('[data-ov-tab=mistakes]'))).click();
q('[data-ov-close]').click();
await switchTo(3);
const correction = await wait(() => q('[data-hm-start][data-action=correction]'));
check(correction.textContent.includes('订正错题'), 'Missing correction action');
correction.click();
const attempt = async (version, answer) => {
  const form = await wait(() => q('.ov-practice form[data-version="' + version + '"]'));
  form.closest('details').open = true;
  byText(form, answer).click();
  form.querySelector('button').click();
  await wait(() => !form.isConnected);
};
await attempt(1,'3 和 4');
check(!q('.ov-practice').textContent.includes('回代'), 'Explanation shown during retest');
await attempt(2,'2 和 6');
await attempt(3,'3 和 4');
q('[data-variant]').click();
await attempt(-4,'4 和 5');
const reviewed = await api.learnOverview();
check(reviewed.practice.rows[0].stage === 'passed' && reviewed.practice.rows[0].history.length === 5 &&
  reviewed.practice.rows[0].history.at(-1).variant.includes('x^2-9x') && reviewed.profile.weakPoints.length === 0 && reviewed.practice.firstCorrect === 0 && reviewed.profile.counts.openMistakes === 0, 'Review loop failed');
q('[data-ov-tab=map]').click();
check(q('.km-node').textContent.includes('复测通过'), 'Map did not refresh retest');
q('.km-node [data-knowledge]').click();
check(q('[data-proof] details[open] .ov-proof').textContent.includes('x^2-9x'), 'Missing retest variant');
q('[data-ov-close]').click();
await switchTo(3);
check(!q('[data-hm-results]') && !api.learnReportOpen, 'Retired results shortcut or report API');
(await wait(() => q('[data-acc-trigger]'))).click();
(await wait(() => q('[data-acc-act=profile]'))).click();
await wait(() => q('.ov-panel'));
check(!q('[data-ov-report]') && q('[data-ov-tab=map]'), 'Unexpected report or missing map');
q('[data-ov-close]').click();
await switchTo(2);
const restored = await wait(() => q('.learn-quiz[data-quiz-state=wrong]'));
check(byText(restored,'2 和 6').checked && restored.querySelector('fieldset').disabled, 'History did not restore answer');
check((await api.sessionAdvance(session.id,'check')).ok, 'Failed to re-enter check phase');
window.dispatchEvent(new Event('costudy:session-updated'));
await send('换一道同类题。');
const next = await wait(() => q('.learn-quiz[data-quiz-pending]'));
check(next.textContent.includes('4 和 5'), 'Next turn did not receive the previous question as context');
byText(next,'4 和 5').click();
next.querySelector('button').click();
await wait(() => q('.learn-quiz[data-quiz-state=correct]'));
await wait(() => q('.learn-thread').textContent.split('接着讲解刚才的作答。').length === 3);
check((await api.sessionEnsure()).phase === 'wrap', 'Correct response did not complete the assessment');
const malformed = await api.learnReply({ sessionId: session.id, text: '坏格式' });
check(malformed.ok && !malformed.quiz && malformed.reply.includes('没生成完整'), 'Malformed widget had no fallback');
const ordinary = await api.learnReply({ sessionId: session.id, text: '普通代码' });
check(ordinary.ok && !ordinary.quiz && ordinary.reply.includes('const n = 1'), 'Normal fenced code was changed');
await send('我想自己选一个答案，给我一道题。');
await wait(() => q('.learn-quiz[data-quiz-pending]'));
const currentInput = q('.dock input.input');
currentInput.value = '';
currentInput.dispatchEvent(new Event('input', { bubbles: true }));
await new Promise(resolve => setTimeout(resolve, 300));
q('#toasts')?.replaceChildren();
return { answerHidden: true, formula: true, wrongAndCorrect: true, idempotent: true, restore: true, fallback: true, plainCode: true, draft: true };
`
