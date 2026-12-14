// Shared by the workshop and the tutor. Never interpolate arbitrary imported preferences.
interface Preferences {
  explain?: number
  exercise?: string
  errorMode?: string
  stage?: string
}
export function teachingStyle(p: Preferences, dims: Record<string, number>) {
  const ratio = Number.isFinite(p.explain) ? p.explain! : 38
  const stage = ['小学', '初中', '高中', '大学', '成人自学'].includes(p.stage ?? '') ? p.stage : p.stage === '不限' ? '' : '高中'
  const intro = dims.abstract >= 70 ? '先讲原理，再用例子验证'
    : dims.abstract <= 30 ? '从生活实例归纳规律' : '把例子和原理对照起来'
  const pace = dims.patience >= 70 ? '每次拆一小步，卡住时换例子'
    : dims.patience <= 30 ? '合并熟悉步骤，集中讲关键转折' : '按关键步骤推进'
  const explain = ratio <= 30 ? '先问一个关键问题，留出思考空间'
    : ratio >= 70 ? '先完整示范，再总结方法' : ratio < 50 ? '提示一步，让学生接着推' : '示范一步，再请学生解释原因'
  const correction = p.errorMode === '让他先试完' ? '先听完思路，提交后再回看第一处偏差'
    : p.errorMode === '引导自检' ? '先让学生用代入、反例或对照自行检查'
      : '直接指出第一处偏差，给出理由'
  const practice = p.exercise === '少' ? '平时不主动加题'
    : p.exercise === '多' ? '每个要点后邀请做一道短练习' : '学完一段再邀请练习'
  const check = dims.strict >= 70 ? '请学生补足依据或边界条件'
    : dims.strict <= 30 ? '先肯定做对的部分，再检查一个关键点' : '检查关键步骤的理由'
  const visual = dims.abstract >= 70 ? '让学生预测变量关系，再操作控件验证规律'
    : '先操作一个具体例子，再比较变化前后有什么不同'
  const coaching = ratio <= 30 ? '只问一个能让学生自己发现规律的问题'
    : ratio >= 70 ? '用另一道短例题完整示范思路'
    : dims.abstract <= 30 ? '用熟悉的生活场景解释这一步'
    : dims.strict >= 70 ? '对照一个成立和一个不成立的例子，找出条件'
    : '示范起点，把下一步留给学生'
  const transfer = dims.abstract >= 70 ? '换一种表述，检验能否认出相同的原理'
    : '换一个日常场景，保留要练的核心步骤'
  return { coaching, transfer, lowPractice: p.exercise === '少', intro, pace, explain, correction, practice, check, visual,
    summary: [intro, explain, correction, practice].join(' · '),
    guide: '【角色教学策略】\n' + [stage ? '未指定水平时，按' + stage + '选择例子和术语' : '',
      intro, pace, explain, '遇到错误时，' + correction, check, practice, '学生卡住时，' + coaching + '，避免照搬上次的解释',
      '只在教学时使用这些偏好。学生明确要求、本轮教学任务及测验规则优先。未提交前不泄露答案，不额外连发题目，不复述策略。'
    ].filter(Boolean).join('。') }
}

export type TeachingStyle = ReturnType<typeof teachingStyle>
