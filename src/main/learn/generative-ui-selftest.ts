import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, type WebFrameMain } from 'electron'
import { functionFixture, genUiFixtureFor } from './generative-ui-fixtures'
import type { StudyPlan, StudyPlanDraftRequest, StudyPlanDraftResult } from '../../shared/study-plan'
import { appendMessage, loadMessages } from './session-store'

const fence = '\x60\x60\x60'

export async function runGeneratedUiSelfTest(win: BrowserWindow): Promise<void> {
  let canary = ''
  const badRequests: string[] = []
  let retries = 0
  let emptyReplies = 0
  let shortQuiz = true
  let requests = 0
  const repairs: string[] = []
  let web: BrowserWindow | undefined
  const server = createServer((req, res) => {
    if (req.url === '/models' && req.method === 'GET' && req.headers.authorization === 'Bearer local-fixture') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"data":[{"id":"mock-genui"}]}')
      return
    }
    const path = (req.url ?? '').split('?')[0]
    if (req.method === 'GET' && (/^\/(?:app\.html|bridge\.js|build\.json)$/.test(path) ||
        /^\/assets\/[\w.-]+\.(?:js|css|woff2?|ttf)$/.test(path))) {
      const format = path.split('.').at(-1) ?? ''
      const mime: Record<string, string> = { js: 'text/javascript', css: 'text/css', html: 'text/html',
        json: 'application/json', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf' }
      try {
        res.writeHead(200, { 'Content-Type': mime[format] + (['js', 'css', 'html', 'json'].includes(format) ? '; charset=utf-8' : '') })
          .end(readFileSync(join(app.getAppPath(), 'docs', path.slice(1))))
      } catch {
        res.destroy()
      }
      return
    }
    if (req.method === 'GET' && path === '/favicon.ico') {
      res.writeHead(204).end()
      return
    }
    if (req.url !== '/chat/completions' || req.method !== 'POST') {
      badRequests.push(req.method + ' ' + req.url)
      res.writeHead(404).end()
      return
    }
    let body = ''
    req.setEncoding('utf8')
    req.on('data', (part: string) => { body += part })
    req.on('end', () => {
      const payload = JSON.parse(body) as { messages: Array<{ role: string; content: string }>; stream?: boolean; tools?: Array<{ function: { name: string } }> }
      const prompt = payload.messages.at(-1)?.content ?? ''
      const guide = payload.messages[0].content
      if (guide.includes('以学习搭子的身份简短试讲')) {
        res.writeHead(200, { 'Content-Type':'application/json' })
        res.end(JSON.stringify({choices:[{message:{content:'试答验证：' + prompt}}]}))
        return
      }
      if (prompt === '测试' && guide.includes('连接正常')) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: '连接正常' } }] }))
        return
      }
      if (prompt.includes('每次只问一个问题') || prompt.includes('我有点跟不上了')) {
        const content = prompt.includes('我有点跟不上了') ? '先停一下，刚才哪一步让你觉得突然跳过去了？' :
          JSON.stringify({name:'予安',personality:'耐心，擅长分步讲解',address:'小林',style:'每次只问一个问题'})
        res.writeHead(200, { 'Content-Type':'application/json' })
        res.end(JSON.stringify({choices:[{message:{content}}]}))
        return
      }
      requests++
      if (guide.includes('【演示修复】')) {
        if (prompt.startsWith('本轮要求：演示斜面滑块接口修复')) {
          if (!guide.includes('browser-api')) badRequests.push('Missing browser API diagnosis')
          const content = fence + 'costudy-ui\n' + JSON.stringify(functionFixture) + '\n' + fence
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({choices:[{message:{content}}]}))
          return
        }
        // Exercise the manual recovery path after exactly one failed automatic repair.
        repairs.push(prompt.split('\n')[0])
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          choices: [{ message: { content: fence + 'costudy-ui\n{}\n' + fence }, finish_reason: 'stop' }],
        }))
        return
      }
      if (guide.includes('分阶段学习方案（Mastery Path）')) {
        const stages = ['第一阶段：观察开口方向', '联系系数和图像'].map((title) => ({
          title,
          goal: '理解系数对抛物线开口的影响',
          chunkIds: ['ck-1'],
          keyPoints: Array.from({ length: 5 }, (_, i) =>
            '知识点 ' + (i + 1) + '。能够独立解释二次项系数发生变化时抛物线开口的方向和宽窄，并用示例说明理由。'.repeat(4)),
        }))
        const output = JSON.stringify({ title: '二次函数学习计划', course: '数学', stages })
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { content: output } }] }))
        return
      }
      if (prompt === '出一个英语小测' || prompt === '给我五道英语词汇题') {
        if (!guide.includes('questions 数组必须恰好有 5 项')) badRequests.push('Missing five-question instruction')
        const questions = ['eager', 'quiet', 'fragile', 'bridge', 'recipe'].map((word, index) => ({
          question: word + ' 的意思是什么？', options: [['渴望的', '安静的', '易碎的', '桥', '食谱'][index], '旅程'],
          correctIndex: 0, explanation: '结合句子记住 ' + word + ' 的含义。',
        }))
        const tooShort = prompt === '出一个英语小测' && shortQuiz
        if (tooShort) shortQuiz = false
        const output = tooShort ? '五道一次出完。\n\n' + fence + 'costudy-quiz\n' +
          JSON.stringify(questions[0]) + '\n' + fence :
          fence + 'costudy-quiz-set\n' + JSON.stringify({ title: '英语小测', questions }) + '\n' + fence
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: output } }] }))
        return
      }
      if (prompt === '演示斜面滑块接口修复') {
        const repaired = guide.includes('【修复上一张卡片】')
        const module = repaired ? { ...functionFixture, title: '可操作的参数演示' } :
          { ...functionFixture, title: '斜面受力示意', js: "document.getElementById('theta').value" }
        const output = fence + 'costudy-ui\n' + JSON.stringify(module) + '\n' + fence
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: output } }] }))
        return
      }
      if (prompt === '画一张斜面传送带上物块的受力示意图') {
        const exposed = payload.tools?.some(({ function: schema }) => /^(get_current_time|draw_forces|draw_diagram|render_experiment)$/.test(schema.name))
        if (exposed || guide.includes('直接调工具 render_experiment') || !guide.includes('普通教学示意图直接用 costudy-ui')) {
          badRequests.push('Unexpected lab capability with plugin off')
          res.writeHead(422).end()
          return
        }
        const markup = '<svg viewBox="0 0 260 180"><polygon points="10,165 240,40 240,165" fill="#dde5f1"/>' +
          '<rect x="111" y="88" width="35" height="28" transform="rotate(-28 130 100)" fill="#596ab0"/>' +
          '<line x1="130" y1="100" x2="130" y2="156" stroke="#c34c53"/><text x="134" y="157">G</text>' +
          '<line x1="130" y1="100" x2="102" y2="50" stroke="#28877c"/><text x="94" y="47">N</text>' +
          '<line x1="130" y1="100" x2="188" y2="69" stroke="#466cc4"/><text x="191" y="68">f</text></svg>'
        const module = { version: 1, title: '斜面受力示意', instruction: '观察三种力的方向。', topic: '斜面受力',
          html: markup + '<button data-action="show">查看说明</button>', css: 'svg{display:block;width:100%;max-width:480px}', js: 'ui.on(()=>ui.render(' + JSON.stringify(markup + '<p>摩擦力沿斜面向上。</p>') + '))' }
        const answer = '摩擦力沿斜面向上。\n\n' + fence + 'costudy-ui\n' + JSON.stringify(module) + '\n' + fence
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: answer }, finish_reason: 'stop' }] }) + '\n\n')
        return
      }
      if (prompt === '关闭插件后的旧式画图标记') {
        const answer = '图出来了，但如果没有图，请手动补。\n\n[画图:{"kind":"diagram","scene":{"elements":[{"type":"text","x":40,"y":40,"text":"受力"}]}}]\n\n重力竖直向下。'
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: answer } }] }))
        return
      }
      if (prompt === '流式同条' || prompt === '流式中断' || prompt.includes('流式工具接续') || payload.messages.at(-1)?.role === 'tool') {
        if (!payload.stream) {
          res.writeHead(422).end()
          return
        }
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        const frame = (delta: object, finish_reason?: string): string =>
          'data: ' + JSON.stringify({ choices: [{ delta, finish_reason }] }) + '\n\n'
        if (prompt === '流式同条') {
          res.write(frame({ content: '先看 [示例] 和 **\\(N\\) 那支箭，两张一样长。**' }))
          setTimeout(() => res.write(frame({ content: '\n\n然后看第二步。' })), 210)
          setTimeout(() => {
            res.write(frame({ content: '\n\n最后一步。' }, 'stop'))
            res.end('data: ' + JSON.stringify({ choices: [], usage: { prompt_tokens: 80, completion_tokens: 40, prompt_tokens_details: { cached_tokens: 30 } } }) + '\n\ndata: [DONE]\n\n')
          }, 460)
        } else if (prompt === '流式中断') {
          res.write(frame({ content: '连接中断前收到的正文。' }))
          setTimeout(() => res.end(), 180)
        } else if (prompt.includes('流式工具接续')) {
          res.write(frame({ content: '我先查一下。\n\n（顺手把时间记了一下：19:00）\n\n· 调用了 get_current_time' }))
          setTimeout(() => res.end(frame({ tool_calls: [{ index: 0, id: 'clock-1', type: 'function',
            function: { name: 'get_current_time', arguments: '{}' } }] }, 'tool_calls')), 170)
        } else {
          res.write(frame({ content: '时间已查到。' }))
          setTimeout(() => res.end(frame({ content: '这一步结束。' }, 'stop')), 160)
        }
        return
      }
      if (prompt === '正文恢复回归' && emptyReplies++ < 2) {
        setTimeout(() => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          choices: [{ message: { content: null, reasoning_content: '只返回推理' }, finish_reason: 'length' }],
        })), 180)
        return
      }
      const fixture = genUiFixtureFor(prompt, canary, prompt.includes('坏格式') && retries++ > 0)
      const wire = fixture === 'bad-format' ? fence + 'costudy-ui\n{"version":1}\n' + fence
        : typeof fixture === 'string' ? fixture
          : '先观察变化，再动手验证。\n\n' + fence + 'costudy-ui\n' + JSON.stringify(fixture) + '\n' + fence
      if (!guide.includes('动态交互演示') || !guide.includes('name: costudy-learning-ui')) {
        res.writeHead(422).end()
        return
      }
      if (payload.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: wire.slice(0, 30) } }] }) + '\n\n')
        setTimeout(() => {
          res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: wire.slice(30) }, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n')
        }, 75)
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { content: wire } }] }))
      }
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server not available')
  const local = 'http://127.0.0.1:' + address.port
  canary = local + '/blocked-canary'
  process.env.COSTUDY_LLM_BASE_URL = local
  process.env.COSTUDY_LLM_MODEL = 'mock-genui'
  process.env.COSTUDY_LLM_API_KEY = 'local-fixture'

  let surface = win
  const host = (script: string): Promise<unknown> => surface.webContents.executeJavaScript(script)
  const check = (ok: unknown, description: string): void => { if (!ok) throw new Error(description) }
  async function wait<T>(description: string, probe: () => T | Promise<T>): Promise<T> {
    for (let i = 0; i < 140; i++) {
      const result = await probe()
      if (result) return result
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    const status = await host('(' + card + ')?.querySelector("[role=status]")?.textContent')
    throw new Error(description + ' timed out. ' + String(status ?? ''))
  }
  const card = '[...document.querySelectorAll(".learn-generated")].at(-1)'
  const child = (): WebFrameMain | undefined =>
    surface.webContents.mainFrame.frames.find((frame) => frame.url === 'about:srcdoc' && !frame.detached)

  function inFrame(script: string): Promise<unknown> | undefined {
    return child()?.executeJavaScript(script)
  }
  const widget = (description: string, script: string) => wait(description, () => inFrame(script))
  function visualClick(action: string): Promise<unknown> | undefined {
    return inFrame('document.querySelector(' + JSON.stringify('button[data-action="' + action + '"]') + ')?.click()')
  }
  async function pickButton(label: string): Promise<void> {
    await host('(() => { const b = [...(' + card + ').querySelectorAll("button")].find(b => b.textContent === ' +
      JSON.stringify(label) + ' && !b.hidden); if(!b) throw Error("missing control"); b.click() })()')
  }
  async function send(text: string): Promise<void> {
    await host('(() => { const el=document.querySelector(".dock input.input"); el.value=' + JSON.stringify(text) +
      '; el.dispatchEvent(new Event("input",{bubbles:true})); document.querySelector(".dock .send").click() })()')
  }
  async function prompt(text: string): Promise<void> {
    const before = Number(await host('document.querySelectorAll(".learn-generated").length'))
    await send(text)
    await wait('new activity', () => host('document.querySelectorAll(".learn-generated").length > ' + before))
  }
  async function openChat(): Promise<void> {
    await wait('app ready', () => host('typeof window.__costudySetActive === "function"'))
    await host('document.querySelector("[data-ob-skip]")?.click(); window.__costudySetActive(2)')
    await wait('chat ready', () => host('Boolean(document.querySelector(".dock input.input:enabled"))'))
    check(await host('!document.querySelector("[data-learn-generated],[data-learn-quiz],[data-learn-practice]")'), 'Manual creation shortcuts are still present')
    await host('document.querySelector("[data-ob-skip]")?.click()')
  }
  async function screenshot(name: string): Promise<void> {
    const directory = process.env.COSTUDY_UI_SHOT_DIR
    if (!directory) return
    await host('document.getElementById("toasts")?.replaceChildren(); document.querySelector(".generated-frame iframe")?.scrollIntoView({block:"center",behavior:"instant"})')
    await new Promise((resolve) => setTimeout(resolve, 400))
    writeFileSync(join(directory, name), (await surface.webContents.capturePage()).toPNG())
  }
  async function stop(): Promise<void> {
    await pickButton('暂停并收起')
    await wait('frame destroyed', () => !child())
  }

  async function verifyStreaming(desktop: boolean): Promise<void> {
    const before = requests
    await send('流式同条')
    await wait('first Markdown chunk', () => host('(() => { const b=document.querySelector(".learn-pending-text"); if(!b?.textContent.includes("[示例]") || !b.querySelector("strong .katex") || b.textContent.includes("**")) return false; window.__streamingMessage=b.parentElement; return true })()'))
    await wait('second chunk still streaming', () => host('window.__streamingMessage.querySelector(".learn-pending-text")?.textContent.includes("然后看第二步")'))
    await wait('same reply finalized', () => host('window.__streamingMessage.isConnected && !window.__streamingMessage.querySelector(".learn-pending-text") && window.__streamingMessage.textContent.includes("最后一步") && Boolean(window.__streamingMessage.querySelector("strong .katex"))'))
    check(requests === before + 1, 'Streaming completed with an unexpected second request')
    if (desktop) {
      await send('现在几点？流式工具接续')
      await wait('tool update preserves the first chunk', () => host('(() => { const b=document.querySelector(".learn-pending-text"); return b?.textContent.includes("我先查一下") && b.textContent.includes("时间已查到") })()'))
      await wait('tool reply completed', () => host('!document.querySelector(".learn-pending-text") && document.querySelector(".learn-thread").textContent.includes("这一步结束")'))
      check(await host('!document.querySelector(".tool-tag") && !/get_current_time|顺手把时间/.test(document.querySelector(".learn-thread").textContent)'), 'A tool trace leaked into the conversation')
      check(requests === before + 3, 'Tool continuation should use exactly two model requests')
    }
    const beforeDisconnect = requests
    await send('流式中断')
    await wait('partial response retained', () => host('(() => { const b=document.querySelector(".learn-pending-text"); return b?.textContent.includes("连接中断前收到的正文") && b.parentElement.textContent.includes("输出已中断") })()'))
    check(requests === beforeDisconnect + 1, 'Interrupted response triggered an automatic regeneration')
    if (desktop) check(await host('Boolean(document.querySelector(".learn-retry button"))'), 'Interrupted desktop response cannot be retried')
    else check(await host('document.querySelector(".dock input.input").value === "流式中断"'), 'Interrupted web response did not restore the draft')
  }

  async function verifyDiagramFallback(): Promise<void> {
    await prompt('画一张斜面传送带上物块的受力示意图')
    await widget('force diagram SVG and labels', '[...document.querySelectorAll("svg text")].map(el=>el.textContent).join("")==="GNf"')
    await stop()
  }

  async function verifyInclineRetry(): Promise<void> {
    const before = requests
    const lastReply = '[...document.querySelectorAll(".learn-msg.ai")].at(-1)'
    await send('画一个倾角为37度、质量500g、摩擦系数为0.5的粗糙斜面受力图，g=10')
    await wait('native slope units and forces', () => host('(() => {const e=' + lastReply +
      ';return e?.textContent.includes("质量 0.5 kg") && e.textContent.includes("倾角 37°") && e.querySelector(".chart-box svg")?.textContent.includes("f=2")})()'))
    await send('画一张光滑斜面受力图，倾角 37°，m=1 kg，g=10')
    await wait('local smooth diagram', () => host(lastReply + '?.querySelector(".chart-box svg")?.textContent.includes("光滑斜面")'))
    await send('可以在画一个没有摩擦的吗')
    await wait('smooth follow-up', () => host('(() => {const e=' + lastReply +
      ';const svg=e?.querySelector(".chart-box svg");return e?.textContent.includes("倾角 37°") && svg?.textContent.includes("N=") && !svg.textContent.includes("f=")})()'))
    await send('把光滑和粗糙两张图并排画，μ=0.5')
    await wait('smooth and rough comparison', () => host('(() => {const e=' + lastReply +
      '; const svg=e?.querySelectorAll(".chart-box svg");return svg?.length===2 && !svg[0].textContent.includes("f=") && svg[1].textContent.includes("f=4")})()'))
    await send('重画吧')
    await wait('comparison redrawn', () => host('(() => {const e=' + lastReply +
      '; return e?.querySelectorAll(".chart-box svg").length===2 && e.textContent.includes("支持力相同")})()'))

    const sessionId = String(await host('(async()=> (await window.costudy.sessionEnsure()).id)()'))
    const dataDir = process.env.COSTUDY_DATA_DIR!
    const previous = loadMessages(dataDir, sessionId).at(-1)?.text ?? ''
    const priorCharts = [...previous.matchAll(/\[chart:(c-[a-f0-9]+)\]/g)].map(([, id]) => id)
    check(priorCharts.length === 2, 'Regression fixture is missing stored comparison charts')
    check(appendMessage(dataDir, sessionId, 'user', '重画').ok, 'Could not stage retry request')
    check(appendMessage(dataDir, sessionId, 'assistant', '上面已经画了光滑和粗糙两张图。', undefined,
      { generated: { status: 'invalid' } }).ok, 'Could not stage failed activity')
    await host('window.dispatchEvent(new Event("costudy:session-updated"))')
    await wait('historical redraw failure can be retried', () => host(lastReply + '?.textContent.includes("交互卡片暂不可用")'))
    await pickButton('重试')
    await wait('retry uses native comparison renderer', () => host('(() => {const e=' + lastReply +
      '; return e?.querySelectorAll(".chart-box svg").length===2 && !e.querySelector(".learn-generated")})()'))
    const reopened = loadMessages(dataDir, sessionId).at(-1)?.text ?? ''
    check(reopened.includes('倾角 37°') && reopened.includes('μ = 0.5') && priorCharts.every((id) => !reopened.includes(id)),
      'Retry changed comparison parameters or reused old charts')

    const forced = await host(`window.costudy.learnReply({sessionId:${JSON.stringify(sessionId)},text:"重画",interactive:true})`) as {
      ok?: boolean; reply?: string; generated?: unknown
    }
    check(forced.ok && !forced.generated && (forced.reply?.match(/\[chart:/g)?.length === 2),
      'A stale interactive retry flag bypassed the native chart renderer')
    check(requests === before, 'Slope drawing or redraw depended on the language model')
    console.log('[GENUITEST] PASS native smooth/rough charts, historical failed-card retry and stale interactive flag without model calls')
  }

  async function verifyResponsiveLayout(width: number, height: number, pairedCharts?: boolean): Promise<void> {
    surface.setContentSize(width, height)
    await wait('responsive viewport ' + width + '×' + height, () => host(
      `Math.abs(innerWidth - ${width}) <= 2 && Math.abs(innerHeight - ${height}) <= 2`,
    ))
    await host('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    const issues = await host(`(() => {
      const errors = []
      const rect = selector => document.querySelector(selector)?.getBoundingClientRect()
      const within = box => box && box.left >= -1 && box.right <= innerWidth + 1
      const overlaps = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1
        && a.top < b.bottom - 1 && b.top < a.bottom - 1
      const header = rect('.app-header')
      const account = rect('.acc-trigger')
      const home = rect('.home-pill')
      const nav = rect('.proto-picker')
      const title = rect('.learn-identity')
      const goals = rect('.goal-mini')
      const dock = rect('.dock')
      const input = rect('.dock input.input')
      const send = rect('.dock .send')
      if (![account, home, nav, title, goals, dock, input, send].every(within)) errors.push('outside viewport')
      if (!header || !title || header.bottom > title.top + 1) errors.push('app header obscures the title')
      if (overlaps(account, home) || overlaps(account, nav)) errors.push('account obscures navigation')
      if (overlaps(home, nav)) errors.push('navigation overlaps')
      if (dock && dock.bottom > innerHeight + 1) errors.push('composer bottom ' + dock.bottom + ' exceeds viewport height ' + innerHeight)
      if (input && send && input.right > send.left + 1) errors.push('input overlaps send')
      const controls = [...document.querySelectorAll('.v-comp button, .v-comp [role="button"]')]
      if (document.querySelector('.v-comp .mem-key, .v-comp .mem-pad') ||
          controls.some(b => [b.textContent, b.title, b.getAttribute('aria-label')].some(t =>
            ['忆', '记忆库', '生成交互演示', '出一道选择题', '生成一个选择题'].includes(t?.trim()))))
        errors.push('retired chat shortcut')
      const actions = [...document.querySelectorAll('.learn-actions button')]
      const desktop = document.documentElement.dataset.platform !== 'web'
      if (desktop) {
        const labels = ['联网搜索','语音','传图','公式','上下文']
        if (!labels.every(t => document.querySelector('.dock').textContent.includes(t))) errors.push('composer label missing')
        if (innerWidth >= 900 && (header.height > 64 || input.width < 200)) errors.push('compact layout too narrow')
        const modeBox = actions[0]?.getBoundingClientRect()
        if (actions.length !== 1 || !actions[0].hasAttribute('data-mode-toggle') || !within(modeBox)
          || modeBox.bottom > goals.top + 1 || overlaps(title, modeBox)) errors.push('lesson mode alignment')
      } else if (actions.length) errors.push('unexpected Web lesson header actions')
      if (document.querySelector('[data-drawer], [data-toggle-drawer], [data-learn-plan], [data-learn-tools], [data-topic-edit], [data-clear-thread], [data-learn-model], [data-learn-report], .learn-wrap [data-add-material]')
        || document.querySelectorAll('.v-comp [data-learn-goal]').length !== 1
        || document.querySelector('.dock').textContent.includes('计划')) errors.push('retired lesson controls returned')
      if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('horizontal overflow')
      if (${pairedCharts !== undefined}) {
        const charts = [...document.querySelectorAll('.chart-list')].at(-1)?.querySelectorAll('.chart-box')
        if (charts?.length !== 2) errors.push('comparison charts missing')
        else {
          const [left, right] = [...charts].map(el => el.getBoundingClientRect())
          if (![left, right].every(within) || ((Math.abs(left.top - right.top) < 2) !== ${Boolean(pairedCharts)})) errors.push('incorrect chart arrangement')
          for (const box of charts) {
            const tools = box.querySelector('.img-tools').getBoundingClientRect()
            const figure = box.querySelector('svg').getBoundingClientRect()
            const plot = box.querySelector('[data-study-plot="incline"]').getBoundingClientRect()
            if (tools.bottom > figure.top + 1) errors.push('chart controls cover diagram')
            if (box.getBoundingClientRect().bottom - figure.bottom > 24) errors.push('excess blank space below chart')
            if (Math.abs((figure.left + figure.right) - (plot.left + plot.right)) > figure.width * .16) errors.push('incline is off center')
          }
        }
      }
      return errors
    })()`) as string[]
    check(issues.length === 0, width + '×' + height + ': ' + issues.join(', '))
  }

  try {
    const startGuide = async (capture = false) => {
      await wait('first launch', () => host('!!document.querySelector("[data-welcome-start]")'))
      if (capture) {
        await new Promise(resolve => setTimeout(resolve,850))
        await screenshot('welcome.png')
      }
      await host('document.querySelector("[data-welcome-start]").click()')
      await host('document.querySelector("[data-welcome-name]").value="小林";document.querySelectorAll(".welcome-stages button")[3].click()')
      if (capture) {
        await new Promise(resolve => setTimeout(resolve,550))
        await screenshot('identity.png')
      }
      await host('document.querySelector(".welcome-step form").requestSubmit()')
      await wait('model after profile', () => host('!!document.querySelector(".ob-mask .set-panel")'))
    }
    const [originalWidth, originalHeight] = win.getContentSize()
    win.setContentSize(900, 640)
    await startGuide(true)
    check(await host('!document.querySelector("[data-acc-trigger]").offsetWidth && document.querySelector(".wincontrols").offsetWidth > 0'), 'Welcome titlebar layout')
    check(await host(`(() => {
      const q = s => document.querySelector('.ob-mask ' + s)
      return q('[data-set-key]').type === 'password' && !q('[data-set-key]').value &&
        !!q('[data-set-base]') && !!q('[data-set-model]') && !q('[data-set-clear]') && !q('[data-set-ws]')
    })()`), 'First-run model fields or key privacy')
    await screenshot('first-run.png')
    await host('document.querySelector("[data-set-base]").value="invalid"; document.querySelector("[data-set-save]").click()')
    await wait('connection error', () => host('!!document.querySelector(".ob-mask [data-tone=err]")'))
    await host('document.querySelector("[data-ob-skip]").click()')
    check(await host('localStorage.getItem("costudy.onboarding")==="done" && !document.querySelector(".ob-mask")'), 'Skip onboarding')
    await host('document.querySelector("[data-acc-trigger]").click()')
    await wait('account settings', () => host('!!document.querySelector("[data-acc-act=api]")'))
    await host('document.querySelector("[data-acc-act=api]").click()')
    await wait('normal model settings', () => host('!!document.querySelector("[data-set-ws]")'))
    await host('document.querySelector("[data-set-replay]").click()')
    await startGuide()
    await host('document.querySelector("[data-set-base]").value=' + JSON.stringify(local) +
      ';document.querySelector("[data-set-model]").value="mock-genui";document.querySelector("[data-set-test]").click()')
    await wait('test local model', () => host('!!document.querySelector(".ob-mask [data-tone=ok]")'))
    await host('document.querySelector("[data-set-save]").click()')
    await wait('role setup after save', () => host('!!document.querySelector("[data-welcome-brief]") && !document.querySelector(".ob-mask")'))
    await host('document.querySelectorAll(".welcome-flow [data-back]")[0].click()')
    await wait('return to settings', () => host('!!document.querySelector("[data-welcome-back]")'))
    await host('document.querySelector("[data-welcome-back]").click()')
    await host('document.querySelector(".welcome-step form").requestSubmit()')
    await wait('return model', () => host('!!document.querySelector("[data-set-save]")'))
    await host('document.querySelector("[data-set-save]").click()')
    await wait('ready to describe', () => host('!!document.querySelector("[data-welcome-brief]")'))
    await host('document.querySelector("[data-welcome-brief]").value="耐心的老师，每次只问一个问题"; document.querySelector("[data-welcome-brief]").dispatchEvent(new Event("input")); document.querySelector("[data-generate]").click()')
    await wait('role preview', () => host('document.querySelector(".welcome-draft p")?.textContent.includes("先停一下")'))
    await new Promise(resolve => setTimeout(resolve,550))
    await screenshot('custom-role.png')
    check(await host('document.querySelector("[data-generate]").getBoundingClientRect().bottom <= innerHeight - 48'), 'Preview overlaps footer')
    win.setContentSize(originalWidth, originalHeight)
    await host('document.querySelector("[data-generate]").click()')
    await wait('new role activated', () => host('!document.querySelector(".welcome-flow") && document.querySelector("[data-hm-name]")?.textContent === "予安"'))
    check(await host('(async()=>{const a=window.costudy;const t=await a.learnTopic();const c=await a.cards.get((await a.sessionEnsure()).cardId);return !t.goal && !t.course && t.stage==="大学" && c.address==="小林" && c.stage==="大学"})()'), 'Wrong role, stage or initial topic')
    console.log('[GENUITEST] PASS shared first-run settings, failure, skip, replay, test and save')
    await openChat()
    await host('window.costudy.profileSetEnabled(false)')
    await prompt('选择排序为什么要先记住最小值的位置？')
    check(await host('document.querySelector(".learn-thread .learn-bubble.ai, .learn-msg.ai .learn-bubble") !== null'), 'Explanation missing')
    check(await host(`(async () => {
      const bubble = document.querySelector('.learn-msg.ai .learn-bubble.has-copy')
      const box = document.querySelector('.v-comp .dock input.input')
      const bar = document.querySelector('.reply-selection')
      const selection = getSelection()
      const next = () => new Promise(resolve => setTimeout(resolve, 70))
      const draft = box.value
      let copied = ''
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { copied = t } } })
      try {
        bubble.querySelector('.msg-actions button').click()
        await next()
        if (bar.hidden || !selection.toString() || selection.toString().includes('选择文本')) return false
        const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT)
        let node
        while ((node = walker.nextNode()) && node.data.trim().length < 4) {}
        if (!node || getComputedStyle(node.parentElement).userSelect !== 'text') return false
        const offset = node.data.indexOf(node.data.trim())
        const snippet = node.data.slice(offset, offset + 3).trim()
        selection.setBaseAndExtent(node, offset, node, offset + 3)
        await next()
        if (bar.hidden) return false
        bar.firstElementChild.click()
        if (copied !== snippet) return false
        box.value = '这里为什么？'
        document.dispatchEvent(new Event('selectionchange'))
        bar.lastElementChild.click()
        if (box.value !== '引用「' + snippet + '」 这里为什么？' || !bar.hidden || document.activeElement !== box) return false
        bubble.querySelector('[data-copy]').click()
        return copied.includes(snippet) && copied.length > snippet.length
      } finally {
        delete navigator.clipboard
        selection.removeAllRanges()
        box.value = draft
        box.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })()`), 'Reply selection, copy, quote and draft retention')
    await widget('initial array', 'document.querySelector(".nums")?.textContent === "7351"')
    await widget('CoStudy theme overrides the generated primary button color',
      'getComputedStyle(document.querySelector(".study-primary")).backgroundColor === "rgb(47, 77, 65)"')
    check(await host('document.querySelector(".generated-frame iframe").sandbox.value === "allow-scripts"'), 'Wrong iframe sandbox')
    check(await host('document.querySelector(".generated-frame iframe").contentDocument === null'), 'Frame must have opaque origin')
    await visualClick('step')
    await widget('comparison and minimum', 'document.querySelector("#info")?.textContent.includes("当前最小值 3")')
    await visualClick('play')
    await widget('animation advances', 'document.querySelector("#info")?.textContent.includes("当前最小值 1")')
    await visualClick('pause')
    const paused = await inFrame('document.querySelector("#info").textContent')
    await new Promise((resolve) => setTimeout(resolve, 370))
    check(paused === await inFrame('document.querySelector("#info").textContent'), 'Pause failed')
    for (let i = 0; i < 13; i++) {
      await visualClick('step')
      await new Promise((resolve) => setTimeout(resolve, 42))
    }
    await widget('sorted array', 'document.querySelector(".nums")?.textContent === "1357" && document.querySelector("#info")?.textContent.includes("排序完成")')
    await stop()
    await new Promise<void>((resolve) => {
      win.webContents.once('did-finish-load', () => resolve())
      win.webContents.reload()
    })
    await openChat()
    await pickButton('继续演示')
    await widget('restored sorting state', 'document.querySelector(".nums")?.textContent === "1357"')
    await visualClick('reset')
    await widget('reset sorting', 'document.querySelector(".nums")?.textContent === "7351"')
    await stop()
    console.log('[GENUITEST] sorting and history PASS')

    await prompt('二次函数的 a、b、c 分别怎么改变图像？')
    await widget('initial curve', 'document.querySelector("#info")?.textContent.includes("开口向上")')
    const before = await inFrame('document.querySelector("polyline").getAttribute("points")')
    await inFrame('const a=document.querySelector("#a"); a.value="0"; a.dispatchEvent(new Event("input",{bubbles:true}))')
    await widget('linear case', 'document.querySelector("#info")?.textContent.includes("a = 0")')
    await inFrame('const b=document.querySelector("#b"); b.value="2"; b.dispatchEvent(new Event("input",{bubbles:true}))')
    await widget('linear slope', 'document.querySelector("polyline")?.getAttribute("points").startsWith("32,182")')
    await inFrame('const c=document.querySelector("#c"); c.value="1"; c.dispatchEvent(new Event("input",{bubbles:true}))')
    await widget('changed intercept', 'document.querySelector("polyline")?.getAttribute("points").split(" ")[20] === "160,101"')
    check(before !== await inFrame('document.querySelector("polyline").getAttribute("points")'), 'Chart did not update')
    await host('document.querySelector(".generated-frame iframe").style.width="320px"')
    await widget('narrow frame', 'innerWidth<=320 && document.documentElement.scrollWidth<=innerWidth')
    await host('document.querySelector(".generated-frame iframe").style.width=""')
    await host('(' + card + ').querySelector(".generated-compare").open=true')
    await pickButton('保存 A')
    await wait('three controls saved', () => host('["a = 0","b = 2","c = 1","覆盖 A"].every(x=>(' + card + ').querySelector(".generated-compare").textContent.includes(x))'))
    await inFrame('const secondA=document.querySelector("#a"); secondA.value="-2"; secondA.dispatchEvent(new Event("input",{bubbles:true}))')
    await widget('second curve', 'document.querySelector("#a")?.value === "-2" && document.querySelector("#info")?.textContent.includes("开口向下")')
    await pickButton('保存 B')
    await wait('compare parameter changes', () => host('(' + card + ').querySelector(".generated-compare").textContent.includes("0 → -2")'))
    await host('(' + card + ').querySelector("textarea[aria-label=实验观察]").value="开口方向随 a 改变"')
    await host('(' + card + ').querySelector("textarea[aria-label=实验观察]").closest("details").open=true')
    await pickButton('保存观察')
    await wait('experiment evidence', () => host('window.costudy.learnOverview("current").then(o=>o.evidence.some(p=>p.experiments?.some(e=>e.note==="开口方向随 a 改变" && e.controls.includes("B · "))))'))
    await pickButton('切回 A')
    await widget('restore A', 'document.querySelector("#info")?.textContent.includes("a = 0") && document.querySelector("#b").value==="2"')
    await stop()
    await pickButton('继续演示')
    await widget('resume A', 'document.querySelector("#info")?.textContent.includes("a = 0")')
    await pickButton('切回 B')
    await widget('restore B', 'document.querySelector("#a")?.value === "-2" && document.querySelector("#c").value==="1"')
    console.log('[GENUITEST] PASS compare two experiments, resume and swap')
    await screenshot('genui-function.png')
    await stop()
    console.log('[GENUITEST] quadratic and narrow layout PASS')

    await prompt('做英语词汇题，提交后记录已核验成绩。')
    await widget('five questions', 'document.querySelectorAll("fieldset").length === 5 && !document.querySelector("#score")')
    check(await host('!(' + card + ').querySelector(".generated-compare")'), 'No snapshot controls during assessment')
    for (const [index, answer] of [0, 1, 2, 0, 3].entries()) {
      await inFrame('document.querySelector(\'input[name="q' + index + '"][value="' + answer + '"]\').click()')
      await widget('choice saved', 'document.querySelector(\'input[name="q' + index + '"][value="' + answer + '"]\').checked')
      await new Promise((resolve) => setTimeout(resolve, 40))
    }
    await visualClick('submit')
    await widget('local result and explanation', 'document.querySelector("#score")?.textContent === "自测 5 / 5" && document.body.innerText.includes("解析")')
    await wait('trusted review', () => host('!document.querySelector(".generated-review").hidden || [...document.querySelectorAll(".generated-review")].some(r=>!r.hidden)'))
    check(await host(`(async()=>{const id=(await window.costudy.sessionEnsure()).id; const mid=(` + card + `).dataset.generatedId;
      const offered=await window.costudy.learnActivity(id,mid,{type:'offer',answers:[3,3,3,3,0]});
      const forged=await window.costudy.learnActivity(id,mid,{type:'finish',answers:[3,3,3,3,0]});
      return offered.record.pendingAnswers[0]===0 && !forged.ok})()`), 'First offer was overwritten before confirmation')
    await pickButton('确认并记录成绩')
    await wait('recorded score', () => host('(' + card + ').innerText.includes("首次有效成绩 5 / 5")'))
    check(await host('(' + card + ').querySelector("details summary")?.textContent === "查看核验结果"'), 'Missing independently verified explanations')
    await screenshot('genui-english.png')
    await visualClick('reset')
    await widget('reset hides explanation', '!document.querySelector("#score") && !document.querySelector("input:checked")')
    check(await host(`(async()=>{const id=(await window.costudy.sessionEnsure()).id; const mid=(` + card + `).dataset.generatedId; const r=await window.costudy.learnActivity(id,mid,{type:'finish',answers:[3,3,3,3,0]}); return r.record.score===5 && r.record.answers[0]===0})()`), 'Score changed on resubmission')
    await stop()
    console.log('[GENUITEST] vocabulary and score PASS')

    await prompt('坏格式')
    check(await host('(' + card + ').innerText.includes("演示未通过运行检查")'), 'Missing recovery UI')
    const beforeRetry = Number(await host('document.querySelectorAll(".learn-generated").length'))
    await pickButton('重试')
    await wait('retry produced valid module', () => host('document.querySelectorAll(".learn-generated").length > ' + beforeRetry + ' && Boolean((' + card + ').dataset.generatedId)'))

    await prompt('隔离检查')
    await widget('no host APIs', 'document.querySelector("#probe")?.textContent.split(",").length===8 && document.querySelector("#probe").textContent.split(",").every(s=>s==="undefined")')
    check(await inFrame('!document.querySelector("#exercise img, #exercise iframe, #exercise script, #exercise a")'), 'Unsafe markup rendered')
    await host('window.postMessage({type:"finish",score:5}, "*")')
    check(!(await host('(' + card + ').innerText.includes("已记录完成")')), 'Forged browser message accepted')
    await stop()
    check(!badRequests.length, 'Unexpected network egress: ' + badRequests.join(', '))
    console.log('[GENUITEST] generation retry and isolation PASS')

    for (const issue of ['运行异常', '死循环', '内存限制']) {
      await prompt(issue)
      const message = await wait('isolated ' + issue, () => host('(() => { const card = ' + card + '; const status = card.querySelector("[role=status]").textContent; return !card.querySelector("iframe") && /可以重试/.test(status) && status })()'))
      await wait('destroyed broken frame', () => !child())
      console.log('[GENUITEST] ' + issue + ' PASS ' + String(message))
    }
    await send('普通 Markdown')
    await wait('normal Markdown and code', () => host('document.querySelector(".learn-thread").innerText.includes("正常 Markdown") && document.querySelector(".learn-thread code")?.textContent.includes("const x = 2;")'))
    check(repairs.join('|') === ['坏格式','运行异常','死循环','内存限制'].map(v=>'本轮要求：'+v).join('|'), 'Unexpected repairs: '+repairs)
    check(requests === 14 && badRequests.length === 0, 'Unexpected desktop requests: ' + requests + '/' + badRequests.join(', '))
    await send('正文恢复回归')
    await wait('pending request', () => emptyReplies > 0)
    await send('早上好')
    check(await host('document.querySelector(".dock input").value === "早上好"'), 'The busy turn consumed the new draft')
    await wait('single retry', () => host('document.querySelectorAll(".learn-retry").length === 1'))
    check(emptyReplies === 2, 'Empty reasoning did not exercise both request paths')
    await host('document.querySelector(".learn-retry button").click()')
    await wait('outbox cleared', () => host('window.costudy.outboxList().then(items => items.length === 0)'))
    await wait('retry shows the response', () => host('!document.querySelector(".learn-retry")'))
    check(await host('document.querySelector(".dock input").value === "早上好"'), 'Retry consumed the draft')
    check(requests === 17, 'Unexpected requests during recovery: ' + requests)
    await verifyStreaming(true)
    check(await host('window.costudy.billingSummary().then(b => b.recent.some(r => !r.estimated && r.promptTokens === 80 && r.completionTokens === 40 && r.cachedTokens === 30))'), 'Billing did not capture the real usage packet after the stream finish')
    await host('Promise.all([window.costudy.pluginsSet("mcp-open-lab", false), window.costudy.pluginsSet("mcp-jsxgraph", false)])')
    await verifyDiagramFallback()
    const cards = Number(await host('document.querySelectorAll(".chart-box").length'))
    await send('关闭插件后的旧式画图标记')
    await wait('reported missing figure', () => host('document.querySelector(".learn-thread").textContent.includes("这条回复没有生成图形")'))
    check(await host('document.querySelectorAll(".chart-box").length === ' + cards + ' && !document.querySelector(".learn-thread").textContent.includes("[画图:")'), 'Legacy text invoked the disabled lab plugin or leaked its marker')
    await prompt('二次函数的 a、b、c 分别怎么改变图像？')
    await widget('function graph without math plugin', 'Boolean(document.querySelector("svg polyline"))')
    await stop()
    console.log('[GENUITEST] PASS diagram fallback, disabled plugin boundary and sandboxed math plot')
    await verifyInclineRetry()
    await verifyResponsiveLayout(900, 640, false)
    await verifyResponsiveLayout(1000, 690, true)
    await screenshot('compact56.png')
    await verifyResponsiveLayout(1280, 720, true)
    await verifyResponsiveLayout(1180, 800, true)
    await verifyResponsiveLayout(1650, 960, true)
    await screenshot('genui-desktop-layout.png')
    console.log('[GENUITEST] PASS responsive desktop header, controls and chart comparison')
    console.log('[GENUITEST] PASS continuous desktop Markdown, same message, tool continuation and interrupted stream')
    console.log('[GENUITEST] PASS sorting, pause/reload/reset, function a/b/c and linear case, vocabulary score/review, retry, sandbox, network, runtime error/timeout, normal chat')

    // Count all controls, including legacy shortcuts outside the two primary cards.
    const checkChooser = async () => {
      await wait('creation choices', () => host('!!document.querySelector(".mh-mask .mh-card")'))
      check(await host(`(() => {
        const panel = document.querySelector('.mh-mask .mh-panel')
        const actions = [...panel.querySelectorAll('button, a, [role="button"], input, select, textarea')]
        const labels = [...panel.querySelectorAll('.mh-card-name')].map(b => b.textContent.trim())
        // The card viewer shares .mh-entry styling with New Role.
        return [...document.querySelectorAll('.v-studio button')].filter(b => b.textContent.includes('新建角色')).length === 1 &&
          !document.querySelector('.v-studio [data-ce-act], [data-web-save-role]') &&
          !document.querySelector('.v-studio .tpl-entry, .v-studio [data-template], .v-studio [data-templates]') &&
          !document.querySelector('.v-studio').textContent.includes('模板起步') &&
          actions.length === 3 && actions.filter(b => b.matches('[data-mh-close]')).length === 1 &&
          actions.filter(b => b.matches('.mh-card')).length === 2 &&
          labels.join('|') === '自己调参数|让 AI 写' &&
          !panel.querySelector('[data-fill], [data-profile]') &&
          !/填一张卡|学情画像/.test(panel.textContent)
      })()`), 'New role must offer only manual and AI creation plus close')
    }
    web = new BrowserWindow({
      show: false, width: 390, height: 820,
      webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, backgroundThrottling: false, offscreen: true },
    })
    surface = web
    const docs = join(app.getAppPath(), 'docs')
    const manifest = JSON.parse(readFileSync(join(docs, 'build.json'), 'utf8'))
    const shell = readFileSync(join(docs, 'app.html'), 'utf8')
    for (const key of ['entry', 'css', 'v']) {
      check(Boolean(manifest[key]) && shell.includes(key + ": '" + manifest[key] + "'"), 'Stale Web fallback for ' + key)
    }
    check(shell.includes('id="boot-css" href="./' + manifest.css + '"'), 'Stale Web startup stylesheet')
    await web.loadURL(local + '/app.html')
    await openChat()
    await verifyResponsiveLayout(320, 640)
    await verifyResponsiveLayout(390, 820)
    console.log('[GENUITEST] PASS responsive Web header and composer at 320px and 390px')
    await host('window.costudy.settingsSave({baseUrl:' + JSON.stringify(local) + ',model:"mock-genui"})')
    await prompt('二次函数的 a、b、c 分别怎么改变图像？')
    await widget('web curve at 390px', 'document.querySelector("#info")?.textContent.includes("开口向上") && document.documentElement.scrollWidth <= innerWidth')
    await host('document.documentElement.dataset.theme="dark"')
    await widget('web dark mode', 'document.documentElement.dataset.theme === "dark" && getComputedStyle(document.querySelector("#exercise")).backgroundColor === "rgb(43, 49, 43)"')
    await host('document.documentElement.dataset.theme="light"')
    await inFrame('const a=document.querySelector("#a"); a.value="0"; a.dispatchEvent(new Event("input",{bubbles:true}))')
    await widget('web update', 'document.querySelector("#info")?.textContent.includes("a = 0")')
    await screenshot('genui-web-narrow.png')
    await stop()
    await new Promise<void>((resolve) => {
      surface.webContents.once('did-finish-load', () => resolve())
      surface.webContents.reload()
    })
    await openChat()
    await pickButton('继续演示')
    await widget('web history restored', 'document.querySelector("#info")?.textContent.includes("a = 0")')
    await stop()
    await verifyStreaming(false)
    await verifyDiagramFallback()
    check(requests === 28 && !badRequests.length, 'Unexpected web requests: ' + requests + '/' + badRequests.join(', '))
    await prompt('给我五道英语词汇题')
    await widget('five questions displayed on the Web', 'document.querySelectorAll("fieldset").length === 5')
    await stop()

    surface = win
    const beforeRepair = requests
    await prompt('演示斜面滑块接口修复')
    check(requests === beforeRepair + 2, 'Expected exactly one automatic browser API repair')
    await widget('repair requires and obtains a working script', 'Boolean(document.querySelector("input[type=range]"))')
    await inFrame('const a=document.querySelector("#a"); a.value="0"; a.dispatchEvent(new Event("input",{bubbles:true}))')
    await widget('repaired control updates the graph', 'document.querySelector("#info")?.textContent.includes("a = 0")')
    await stop()
    await prompt('出一个英语小测')
    check(await host('(' + card + ').textContent.includes("完整的 5 道题") && !(' + card + ').parentElement.textContent.includes("五道一次出完")'),
      'Partial quiz was presented as complete')
    await pickButton('重试')
    await widget('five actual questions and no leaked answers',
      'document.querySelectorAll("fieldset").length === 5 && !document.querySelector("fieldset p") && document.querySelector("[data-action=submit]").disabled')
    for (let i = 0; i < 5; i++) {
      await inFrame(`[...document.querySelectorAll('input[name=q${i}]')].find(el => !el.closest('label').textContent.includes('旅程')).click()`)
      await widget('answer ' + (i + 1) + ' saved',
        'document.querySelector("[role=status]").textContent.includes("已作答 ' + (i + 1) + ' / 5")')
    }
    await visualClick('submit')
    await widget('submit and show five explanations', 'document.querySelector("[role=status]").textContent.includes("自测得分 5 / 5") && document.querySelectorAll("fieldset p").length === 5')
    await stop()
    check(!badRequests.length, badRequests.join(', '))
    console.log('[GENUITEST] PASS browser API repair and full quiz count, submission and explanations on desktop and Web')
    console.log('[GENUITEST] PASS continuous web Markdown, same message and interrupted stream')
    console.log('[GENUITEST] PASS GitHub Pages static build, 390px Web layout, interaction and persisted history')

    surface = win
    const material = '二次函数 y = ax² + bx + c。a 的符号决定开口方向，绝对值影响开口宽窄。'
    const request: StudyPlanDraftRequest = {
      pace: 'standard', stage: '高中',
      materials: [{
        id: 'mat-review-test', fileName: '二次函数.txt', ext: '.txt', bytes: Buffer.byteLength(material),
        chars: material.length, sections: 1,
        chunks: [{ id: 'source-1', sectionTitle: '二次函数与抛物线', fileName: '二次函数.txt', text: material }],
      }],
    }
    const draft = await host('window.costudy.studyPlan.generate(' + JSON.stringify(request) + ')') as StudyPlanDraftResult
    if (!draft.ok || !draft.plan || !draft.usedModel) throw new Error('Study plan generation failed through IPC')
    check(draft.plan.stages[0]?.title === '第一阶段：观察开口方向' &&
      draft.plan.stages[1]?.title === '第 2 阶段：联系系数和图像', 'Study plan stage title prefixes are incorrect')
    const save = await host('window.costudy.studyPlan.save(' + JSON.stringify({ plan: draft.plan, chunks: draft.chunks }) + ')') as { ok: boolean; plan?: StudyPlan }
    if (!save.ok || !save.plan) throw new Error('Study plan save failed through IPC')
    const active = await host('window.costudy.studyPlan.active()') as StudyPlan | null
    check(active?.id === save.plan.id, 'Saved study plan was not active')
    const stageRef = { planId: save.plan.id, stageId: save.plan.stages[0].id }
    const preview = await host('window.costudy.studyPlan.sourcePreview(' + JSON.stringify(stageRef) + ')') as { chunks: Array<{ text: string }> } | null
    check(preview?.chunks[0]?.text === material, 'Saved textbook excerpt was not available through IPC')
    let studyPlan = save.plan
    const updateStudyPlan = (plan: StudyPlan | null): string =>
      'window.dispatchEvent(new CustomEvent("costudy:plan-changed", {detail:' + JSON.stringify(plan) + '}))'
    const railVisible = 'document.querySelector(".sp-rail")?.getBoundingClientRect().width > 0'
    const expandVisible = 'document.querySelector("[data-toggle-sp-rail]")?.getBoundingClientRect().width > 0'
    win.setContentSize(1180, 800)
    await wait('study plan wide viewport', () => host('innerWidth === 1180'))
    await host(updateStudyPlan(studyPlan))
    await wait('study plan sidebar mounted', () => host(railVisible))
    const railScroll = await host(`(() => {
      const rail = document.querySelector('.sp-rail')
      rail.style.maxHeight = '420px'
      const body = rail.querySelector('.sp-rail-body')
      body.scrollTop = 80
      const previous = body.scrollTop
      body.querySelector('[data-sp-kp]').click()
      return previous
    })()`)
    check(Number(railScroll) > 0, 'Study plan fixture is not tall enough to test scroll retention')
    await wait('checkbox persisted and sidebar retained scroll', () => host(`(() => {
      const body = document.querySelector('.sp-rail .sp-rail-body')
      return !!body.querySelector('[data-sp-kp]:checked') && body.scrollTop === ${Number(railScroll)}
    })()`))
    const progress = await host('window.costudy.studyPlan.active()') as StudyPlan | null
    if (!progress || !progress.stages[0].keyPoints[0].done) throw new Error('Study plan progress was not saved')
    studyPlan = progress
    await host('document.querySelector(".sp-rail [data-sp-collapse]").click()')
    check(await host('!document.querySelector("[data-drawer] [data-sp-kp]")'), 'Duplicate plan in wide drawer')
    await wait('standalone expand control after collapse', () => host('!(' + railVisible + ') && ' + expandVisible))
    check(await host(`(() => {
      const button = document.querySelector('[data-toggle-sp-rail]')
      const rect = button.getBoundingClientRect()
      return button.textContent === '展开学习计划' && button === document.activeElement
        && button.getAttribute('aria-controls') === document.querySelector('.sp-rail').id
        && !button.closest('[data-drawer], .learn-top')
        && document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === button
    })()`), 'Study plan expand control is not visible or reachable independently of the drawer')
    await host(updateStudyPlan({ ...studyPlan, updatedAt: new Date().toISOString() }))
    check(await host('!(' + railVisible + ') && ' + expandVisible), 'Updating the same plan reopened the collapsed sidebar')
    win.setContentSize(900, 720)
    await wait('study plan narrow viewport', () => host('innerWidth === 900'))
    await wait('same sidebar available on narrow screens', () => host(expandVisible))
    await host('document.querySelector("[data-toggle-sp-rail]").click()')
    await wait('single sidebar retained progress on narrow screens', () => host(
      'document.querySelectorAll(".sp-rail-body").length === 1 && !!document.querySelector(".sp-rail [data-sp-kp]:checked") && document.querySelector(".sp-rail").offsetWidth > 0 && !document.querySelector("[data-drawer], [data-toggle-sp-rail]")'))
    await host('document.querySelector(".sp-rail [data-sp-collapse]").click()')
    await wait('collapsed narrow sidebar', () => host(expandVisible))
    win.setContentSize(1180, 800)
    await wait('expand control returns after widening', () => host(expandVisible))
    await host('document.querySelector("[data-toggle-sp-rail]").click()')
    await wait('study plan restored with original progress',
      () => host(railVisible + ' && !!document.querySelector(".sp-rail [data-sp-kp]:checked") && !document.querySelector("[data-toggle-sp-rail]")'))
    await host(updateStudyPlan(null))
    check(await host('window.costudy.studyPlan.remove(' + JSON.stringify(studyPlan.id) + ')'), 'Study plan cleanup failed')
    check(await host('window.costudy.studyPlan.active().then(plan => plan === null)'), 'Removed study plan was still active')
    console.log('[GENUITEST] PASS study plan generation, stage numbering, storage, source preview, scrolling and restore')

    const roles = await host(`(async () => {
      const api = window.costudy
      const first = await api.cards.create('回归测试甲')
      const second = await api.cards.create('回归测试乙')
      await api.cards.setActive(first.id)
      const firstSession = await api.sessionEnsure()
      return { firstId: first.id, secondId: second.id, sessionId: firstSession.id }
    })()`) as { firstId: string; secondId: string; sessionId: string }
    check(appendMessage(process.env.COSTUDY_DATA_DIR!, roles.sessionId, 'user', '先学二次函数').ok, 'Cannot seed role history')
    const separated = await host(`(async () => {
      const api = window.costudy
      const other = await api.sessionSwitchRole({ targetCardId: ${JSON.stringify(roles.secondId)}, mode: 'handoff' })
      const otherMessages = await api.sessionMessages(other.session.id)
      const restored = await api.sessionSwitchRole({ targetCardId: ${JSON.stringify(roles.firstId)}, mode: 'resume' })
      return restored.session.id === ${JSON.stringify(roles.sessionId)} &&
        other.session.id !== restored.session.id && otherMessages.length === 0 &&
        typeof other.session.handoffBrief === 'string'
    })()`)
    check(separated, 'Role switching did not isolate sessions and restore the original history')
    await host('window.__costudySetActive(0)')
    await wait('original studio layout and role hydration', () => host(`Boolean(
      !document.querySelector('.v-studio [data-templates], .v-studio [data-template]') &&
      !document.querySelector('.v-studio')?.textContent.includes('模板起步') &&
      document.querySelector('.v-studio [data-ce-status]') &&
      document.querySelector('.v-studio [data-ce-retry][hidden]') &&
      document.querySelector('.ce-adv [data-ce="ageRating"]') &&
      document.querySelector('.ce-adv [data-ce="description"]') &&
      document.querySelector('.v-studio [data-card-del]') &&
      document.querySelector('.v-studio .rail .mh-entry-top')?.getBoundingClientRect().width > 0 &&
      [...document.querySelectorAll('.v-studio button')].filter(b => b.textContent.includes('新建角色')).length === 1 &&
      document.querySelector('.v-studio [data-in="name"]')?.value === '回归测试甲'
    )`))
    check(await host('!document.querySelector(".v-studio .footer-bar, .v-studio .rail-foot, .v-studio [data-ai], .v-studio [data-golearn], .pf-entry, .pol-entry, .m3-entry, .cv-entry")'), 'Retired workshop buttons recreated')
    await host('document.querySelector(".v-studio .mh-entry-top").click()')
    await checkChooser()
    await screenshot('role-choices.png')
    await host('document.querySelector(".mh-mask .mh-card").click()')
    await wait('manual editor opens', () => host('!!document.querySelector(".mh-wizard [data-wz-host] [data-tpl]")'))
    await host('document.querySelector("[data-wz-close]").click(); document.querySelector(".v-studio .mh-entry-top").click()')
    await checkChooser()
    await host('document.querySelectorAll(".mh-mask .mh-card")[1].click()')
    await wait('AI editor opens', () => host('!!document.querySelector(".m3-mask [data-m3-input]")'))
    await host('document.querySelector("[data-m3-close]").click()')
    await wait('shared teaching choices', () => host('document.querySelectorAll(".pl-teaching [data-pl-id]").length===3'))
    check(await host('Array.from(document.querySelectorAll(".proto-picker-item"),b=>b.textContent.trim()).join("|")==="角色工坊|伴学"'), 'Unexpected primary navigation')
    check(await host('document.querySelector("#stage [data-test-role]").offsetWidth > 0'), 'Role preview is hidden')
    await screenshot('studio54.png')
    await host('document.querySelector("[data-ask-idx=\\"1\\"]").click();document.querySelector("[data-test-role]").click()')
    await host('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))')
    await wait('role model reply', () => host('document.querySelector("[data-replytext]").textContent.includes("试答验证")'))
    await host(`(() => {
      const name = document.querySelector('.v-studio [data-in="name"]')
      name.value = '回归测试甲自动保存'
      name.dispatchEvent(new Event('input', {bubbles: true}))
    })()`)
    await wait('desktop role autosave', () => host(`Promise.all([
      window.costudy.cards.get(${JSON.stringify(roles.firstId)}),
      window.costudy.cards.get(${JSON.stringify(roles.secondId)})
    ]).then(([first, second]) => first?.name === '回归测试甲自动保存' && second?.name === '回归测试乙')`))
    await host('document.querySelector("[data-acc-trigger]").click()')
    await wait('permission settings', () => host('!!document.querySelector("[data-acc-act=permissions]")'))
    await host('document.querySelector("[data-acc-act=permissions]").click()')
    await wait('permission controls', () => host('document.querySelectorAll(".pl-wrap .pl-switch").length===4'))
    check(await host('[...document.querySelectorAll(".pl-row")].every(r=>r.querySelectorAll(".pl-badge").length<=1)'), 'Contradictory tool states')
    await screenshot('permissions54.png')
    surface = web
    await host('window.__costudySetActive(0)')
    await wait('Web workshop', () => host('!!document.querySelector(".v-studio .mh-entry-top")'))
    await host('document.querySelector(".v-studio .mh-entry-top").click()')
    await checkChooser()
    await host('document.querySelector(".mh-mask [data-mh-close]").click()')
    console.log('[GENUITEST] PASS desktop and Web creation choices, manual and AI entry, no retired shortcuts')
    console.log('[GENUITEST] PASS studio layout, scoped autosave, role switching and history resume')


  } finally {
    if (web && !web.isDestroyed()) web.destroy()
    server.close()
    server.closeAllConnections()
  }
}
