import { learningTrail, type TopicEvidence } from './practice'

// Exact topic pairs only. A shared source is not evidence of a prerequisite.
const prerequisites = [
  ['因式分解', '一元二次方程'], ['一元一次方程', '一元二次方程'],
  ['配方法', '二次函数'], ['函数极限', '导数'], ['导数', '不定积分'],
  ['受力分析', '牛顿第二定律'], ['欧姆定律', '伏安法测电阻'],
  ['数组', '选择排序'], ['循环', '选择排序'], ['循环', '冒泡排序'],
  ['主谓一致', '一般现在时'], ['化合价', '化学式'],
]

export function knowledgeMap(points: TopicEvidence[], esc: (value: string) => string, interactive = false) {
  if (!points.length) return '<p class="km-empty">本范围还没有知识点。讲解或提交练习后可查看关联。</p>'
  const aliases = new Map([
    ['求导','导数'], ['求导法','导数'], ['二次方程（一元）','一元二次方程'],
    ['分解因式','因式分解'], ['选择排序法','选择排序'], ['牛顿运动第二定律','牛顿第二定律'],
    ['伏安法测量电阻','伏安法测电阻'], ['主谓一致性','主谓一致']
  ])
  const canonical = (s: string) => aliases.get(s.trim()) ?? s.trim()
  const names = new Map(points.map((p,i) => [p.name, i]))
  const concepts = new Map<string,number[]>()
  points.forEach((p,i) => {
    const key = canonical(p.name)
    const members = concepts.get(key) ?? []
    members.push(i)
    concepts.set(key,members)
  })
  const sources = new Map<string, number[]>()
  const materials = points.map((p,i) => {
    const keys = new Map<string,string>()
    for (const item of [...(p.lesson?.material ?? []), ...p.attempts.flatMap(a => a.material ?? [])]) {
      if (!item.location?.trim() || !item.text?.trim()) continue
      const key = JSON.stringify([item.location, item.text])
      if (keys.has(key)) continue
      keys.set(key, item.location)
      const members = sources.get(key) ?? []
      members.push(i)
      sources.set(key, members)
    }
    return keys
  })
  const nodes = points.map((p,i) => {
    const trail = learningTrail(p)
    const verified = p.attempts.filter(a => a.verified)
    const status = p.pending ? '待订正' : trail.status === '待复测' ? '待复测' :
      p.passed ? '有复测通过记录' : verified.length ? '有核验首答' :
      p.attempts.length ? '仅自测' : p.taught ? '已讲解 · 未测评' : '未测评'
    const priority = p.pending ? 0 : trail.status === '待复测' ? 1 : !p.attempts.length ? 2 : !verified.length ? 3 : 4
    const next = ['回看首个错误步骤并订正', '换一道同类题独立复测', '独立完成一道基础题', '用可核验的题目再检查一次', '换个条件，验证能否迁移'][priority]
    const proof = verified.length ? '核验首答正确 ' + verified.filter(a => a.correct).length + ' / ' + verified.length : '暂无核验首答'
    return {i, p, priority, status, next, proof}
  })
  const order = nodes.slice().sort((a,b) => a.priority-b.priority || b.p.pending-a.p.pending)
  function link(i: number) {
    const name = esc(points[i].name)
    return interactive ? '<button type="button" data-knowledge="'+i+'">'+name+'</button>' :
      '<a href="#proof-'+i+'">'+name+'</a>'
  }
  const first = order[0]
  const verified = points.flatMap(p => p.attempts.filter(a => a.verified))
  const summary = [
    '本地核验首答正确 ' + (verified.length ? verified.filter(a => a.correct).length + ' / ' + verified.length : '—'),
    '待订正 ' + nodes.filter(n => n.priority === 0).length + ' 个知识点',
    '待复测 ' + nodes.filter(n => n.priority === 1).length + ' 个知识点',
  ].join('　·　')
  const paths: string[] = []
  const pairs = new Set<string>()
  const cards = order.map(({i,p,priority,status,proof}) => {
    const edges = new Map<number,string>()
    const concept = canonical(p.name)
    for (const [start,end] of prerequisites) {
      if (start !== concept && end !== concept) continue
      for (const target of concepts.get(start === concept ? end : start) ?? [])
        edges.set(target, start === concept ? '后续应用' : '建议先学')
    }
    for (const other of concepts.get(concept) ?? []) if (other !== i) edges.set(other,'别名')
    for (const name of p.related ?? []) {
      const other = names.get(name)
      if (other !== undefined && other !== i && !edges.has(other) && edges.size < 4) edges.set(other,'同次讲解')
    }
    for (const [key,location] of materials[i]) {
      for (const other of sources.get(key) ?? []) {
        if (edges.size >= 4) break
        if (other !== i && !edges.has(other)) edges.set(other,'同源 · '+location)
      }
      if (edges.size >= 4) break
    }
    for (const [j,why] of edges) {
      const key = [i,j].sort().join('-')
      if (pairs.has(key) || paths.length >= 5) continue
      pairs.add(key)
      const reverse = why === '建议先学'
      const directed = reverse || why === '后续应用'
      paths.push('<div class="km-path">'+link(reverse ? j : i)+'<span>'+
        (directed ? '先修建议 →' : '— '+esc(why.split(' · ')[0])+' —')+'</span>'+link(reverse ? i : j)+'</div>')
    }
    const related = [...edges].map(([j,why]) => '<div class="km-edge">'+esc(why)+' · '+link(j)+'</div>').join('')
    return '<div class="km-node" data-level="'+priority+'"><strong>'+link(i)+'</strong><div>'+status+
      (p.pending ? ' '+p.pending+' 道' : '')+'</div><small>'+proof+'</small>'+related+'</div>'
  }).join('')
  return '<div class="km"><p>'+summary+'</p><div class="km-action"><b>下一步</b>　'+link(first.i)+' · '+first.next+
    '</div>'+paths.join('')+'<p>点知识点查看依据。先修为课程建议，同次讲解与同源仅表示关联。</p><div class="km-grid">'+cards+'</div></div>'
}

export const knowledgeStyles = `
.km { min-width:0; overflow-wrap:anywhere; text-align:left; font-size:14px; line-height:1.6 }
.km-action { padding:12px 14px; border-radius:12px; background:rgba(92,145,119,.12) }
.km-path {display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:8px; margin:8px 0; text-align:center}
.km-path span {font-size:12px; color:#53695e}
.km .km-path :is(button,a) {background:rgba(90,130,110,.09); border-radius:10px; padding:6px; text-decoration:none}
.km-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,218px),1fr)); gap:12px; align-items:start }
.km-node { padding:12px 14px; border:1px solid rgba(127,127,127,.25); border-top:3px solid #668576; border-radius:12px; break-inside:avoid }
.km-node[data-level="0"] { border-top-color:#bb7744 }
.km-node[data-level="1"] { border-top-color:#ae914c }
.km-node small,.km p,.km-edge { font-size:13px; opacity:.85 }
.km-edge { margin-top:7px; border-left:2px solid #809c90; padding-left:9px }
.km a,.km button { font:inherit; color:inherit; background:none; padding:2px 0; border:0; text-decoration:underline; text-underline-offset:3px; cursor:pointer; overflow-wrap:anywhere; text-align:left }
.km strong { font-size:16px }
.km a:hover,.km button:hover { text-decoration-thickness:2px }
`
