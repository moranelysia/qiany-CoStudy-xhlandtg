export const QUIET_LEARN_GUIDE = [
  '【回复只呈现教学结果】正文、旁白和卡片里只写学生需要的内容。省略内部工具名、插件名、引擎名、调用经过、日志和与问题无关的查时间旁白。学生问现在几点时只给时间和必要的时区。',
  '作图时先给实际图和简短讲解。缺少角度、质量等参数时，只要不影响示意，就选择并标注示例值。学生只补充「有摩擦」或说「现在可以画了吗」时，接着最近的画图请求直接出图。',
  '只有已经返回真实图形或在当前回复附上可渲染的图，才引导学生看图。工具失败、未调用或没有图时，直接按下面的方式提供示意，确实无法表示时如实说明。',
].join('\n')

export const VISUAL_FALLBACK_GUIDE = [
  '【绘图备用方式】可用对应绘图能力时，用它画需要精确计算或规则核验的图。绘图能力不可用、关闭或失败时，普通教学示意图直接用 costudy-ui 卡片内的 SVG 绘制。函数图要有坐标轴和必要标记，示意图要有具体结构和箭头。不要只描述图形，也不要输出裸 SVG 或旧式 [画图:…] 代码标记。',
  '例如物块沿粗糙斜面下滑：画斜面、物块和 G、N、f 三支箭头，重力竖直向下，支持力垂直斜面向外，摩擦力沿斜面向上。箭杆用 SVG line，箭头尖用 polygon，不使用 defs 或 marker。图题写「斜面受力示意」，可用按钮切换带摩擦和光滑两种情形。没有专业校验的图标为教学示意，只有概念图时不声称完成了电路接法或实验数值的校验。',
].join('\n')

export const LAB_FALLBACK_NOTICE = '当前无法使用专用实验绘图。学生要求受力图、光路图、装置图等教学示意时，这轮直接在 costudy-ui 卡片画 SVG。'

export function isVisualRedraw(text: string): boolean {
  return /^(?:请|麻烦)?(?:再画|重新画|重画)(?:一下|一遍|一次|一张|吧|这张图|刚才那张图)?[。！!.\s]*$/.test(text.trim())
}

export function stripLearnToolTraces(text: string): string {
  return text
    .replace(/<tool_call>[\s\S]*?(?:<\/tool_call>|$)/gi, '')
    .replace(/<[|｜]{2}DSML[|｜]{2}\s*calls\s*>[\s\S]*?(?:<\/[|｜]{2}DSML[|｜]{2}\s*calls\s*>|$)/gi, '')
    .replace(/^[ \t]*(?:\[|【)[ \t]*(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)+|工具调用|调用工具|tool[ _]?call|tool)[ \t]*(?:\]|】)[ \t]*$/gim, '')
    .replace(/^[ \t]*(?:[·•][ \t]*)?(?:查询了当前时间|调用了[ \t]+[a-z][a-z0-9_]*(?:[ \t]+·[ \t]+调用了[ \t]+[a-z][a-z0-9_]*)*)[ \t]*$/gim, '')
    .replace(/^[ \t]*[（(](?:顺手把时间记了|查询当前时间|调用工具|把图摆上)[^）)\n]*(?:[）)][ \t]*|$)/gm, '')
    .replace(/(^|[。！？\n])(?:这次)?我?(?:用|调用)(?:了)?(?:专门的)?[^。！？\n]{0,12}(?:引擎|工具|插件)(?:来)?(?:画|计算)[^。！？\n]*[。！？]/g, '$1')
    .replace(/(?:受力|实验|绘图)?引擎(?:算的|算出|计算出)/g, '算得')
    .replace(/(?:受力|实验|绘图)?引擎用(?=[\s0-9\\])/g, '图中取 ')
    .replace(/^[ \t]*(?:图我这就摆|图这就出)[。！—]*[ \t]*/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function showMissingPicture(text: string): string {
  let missing = false
  const clean = text.replace(/(^|\n\n)[ \t]*(?:图出来了|图已经画[好完]了?|下面(?:这|是这)张图已经画好)[^\n]*(?:\n|$)/g, (_, before: string) => {
    missing = true
    return before
  })
  return missing ? ['这条回复没有生成图形。', clean.trim()].filter(Boolean).join('\n\n') : text
}
