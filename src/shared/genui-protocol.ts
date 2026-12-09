import { UI_LIMITS, VOCABULARY, validState, verifyVocabulary, type GeneratedActivity } from './generative-ui'
import learningUiSkill from './skills/costudy-learning-ui/SKILL.md?raw'

export const GENERATIVE_UI_GUIDE = [
  '【动态交互演示】每轮根据学生的目标自行选择呈现方式。只要亲手操作能帮助理解或落实任务，就在这次讲解中直接附上 costudy-ui，不用等学生说出「交互」之类的关键词，也不要问是否需要生成。明确要求可操作时直接提供。普通问答、寒暄或只要求源代码时保持正常回复。桌面端的单道普通选择题可用 costudy-quiz。每轮最多一个模块，两种格式不要混用。',
  '例如：学生问「数组两项交换为什么要 temp」，用简短讲解配上可前进、回退的变量变化；学生说「明天只有 100 分钟，帮我安排」，可以给出可勾选的计划和完成进度；学生发来几次练习的正确率，可以在反馈里呈现已有数据，不编造成绩。学生只问语法定义时直接解释。',
  '交互卡片会直接出现在回复里。标题用教学内容，控件用具体动作。先写一段即使卡片无法打开也能理解的简短讲解；题目解析只在作答后显示。首屏填入有意义的初始示例，避免冗长说明、重复标题或无教学价值的控件。',
  learningUiSkill.trim(),
  '可在模块前后写正常 Markdown。模块必须是独立的 ```costudy-ui 围栏，里面仅有合法 JSON。不要写完整 HTML 文档。第一行和最后一行围栏必须闭合。字段：version=1，title，instruction，topic，html（初始页面片段），css，js，data（可选初始对象），assessment（可选词汇测验字段）。',
  '你可以自行设计布局、表单、滑块、表格、SVG 和交互逻辑。禁用网络、普通浏览器 DOM API、第三方库、HTML 内联事件与脚本。用 data-action="自定义名称" 标记按钮和输入。radio 的 value 自定；range/select 用 value；SVG 可绘制实时图形。不要依赖 CSS url、外链、视频或 Canvas。适应窄屏，明确按钮及标签，文字清晰；多步内容提供重置。',
  'JS 运行在独立解释器。可用 ui.on(function(evt){…}) 注册一个处理器，evt={type:"click"|"input"|"change",action,value}。ui.render(htmlString) 更新页面片段。ui.load() 读取保存状态或初始 data；ui.save(plainObject) 持久化本模块的状态。ui.every(function(){…},ms) 启动一个计时器（至少 120ms），ui.stop() 停止。代码可直接使用 JS 基础运算、数组、Math 和 JSON。不要依赖 document、window、setTimeout、fetch。',
  '例如 html="<button type=\\"button\\" data-action=\\"next\\">下一步</button><p>0</p>"，js="let n=ui.load().n||0; function paint(){ui.render(\\u0027<button type=\\u0022button\\u0022 data-action=\\u0022next\\u0022>下一步</button><p>\\u0027+n+\\u0027</p>\\u0027)}; ui.on(e=>{if(e.type===\\u0027click\\u0027&&e.action===\\u0027next\\u0027){n++;ui.save({n});paint()}});paint();"。这个例子只说明接口，按本次教学需求编写真正的逻辑。',
  '英语词汇测验可用 assessment=[{word:"apple",options:["苹果","桥","旅程","食谱"]},...]，必须有 5 个不同词，每题 4 个不重复中文义项，从校验词库挑选词条：' + JSON.stringify(VOCABULARY) + '。选项以 0 开始编号。模块内可先让用户自测并在提交后展示本地解析，调用 ui.answer([0,1,2,3,0]) 可向宿主提供待确认的作答。宿主独立评分，仅首次确认计入已验证成绩。不要在初始界面显示答案。',
  '无可验证答案时也可以做练习，但只提供自测反馈。在模型代码里自查关键计算和边界条件，例如排序交换是否正确和 a=0 是否变为线性。',
].join('\n')

export function parseGeneratedUi(wire: string): GeneratedActivity {
  if (wire.length > UI_LIMITS.wire) return { status: 'invalid' }
  try {
    const raw = JSON.parse(wire)
    if (!raw || raw.version !== 1) return { status: 'invalid' }
    const fields = { title: 90, instruction: 700, topic: 80, html: UI_LIMITS.html, css: UI_LIMITS.css, js: UI_LIMITS.js } as const
    for (const field of Object.keys(fields) as Array<keyof typeof fields>) {
      if (typeof raw[field] !== 'string' || raw[field].length > fields[field] ||
          (field !== 'css' && !raw[field].trim())) return { status: 'invalid' }
    }
    const data = JSON.stringify(raw.data ?? {})
    if (!validState(data)) return { status: 'invalid' }
    const assessment = raw.assessment === undefined ? undefined : verifyVocabulary(raw.assessment)
    if (raw.assessment !== undefined && !assessment) return { status: 'invalid' }
    return {
      status: 'ready',
      module: { id: crypto.randomUUID(), version: 1, title: raw.title.trim(), instruction: raw.instruction.trim(),
        topic: raw.topic.trim(), html: raw.html, css: raw.css, js: raw.js, data, assessment },
    }
  } catch {
    return { status: 'invalid' }
  }
}

// Treat an activity only as a top-level Markdown fence. Examples nested in
// longer code fences remain regular explanatory code.
export function splitActivityFences(reply: string, accepted: readonly string[]): {
  text: string
  blocks: Array<{ tag: string; wire?: string }>
} {
  const lines = reply.split('\n')
  const display: string[] = []
  const blocks: Array<{ tag: string; wire?: string }> = []
  for (let index = 0; index < lines.length; index++) {
    const opening = /^ {0,3}(`{3,}|~{3,})([^`~]*)$/.exec(lines[index])
    if (!opening) {
      display.push(lines[index])
      continue
    }
    const fence = opening[1]
    const close = new RegExp('^ {0,3}' + fence[0] + '{' + fence.length + ',}[ \\t\\r]*$')
    let end = index + 1
    while (end < lines.length && !close.test(lines[end])) end += 1
    const tag = opening[2].trim().toLowerCase()
    if (accepted.includes(tag)) {
      blocks.push({ tag, wire: end < lines.length ? lines.slice(index + 1, end).join('\n') : undefined })
    } else {
      display.push(...lines.slice(index, end + 1))
    }
    index = end
  }
  return { text: display.join('\n').trim(), blocks }
}

export function parseWebGeneratedReply(reply: string): { text: string; generated?: GeneratedActivity } {
  const { text, blocks } = splitActivityFences(reply, ['costudy-ui'])
  return { text, generated: blocks.length ? parseGeneratedUi(blocks[0].wire ?? '') : undefined }
}
