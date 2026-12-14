import { VOCABULARY } from './generative-ui'

// Recompute from what the learner sees. No model-supplied score, expression evaluator or code execution.
export const OBJECTIVE_GUIDE = [
  '单题和题组都适用：若正好是下列题型，优先按示例句式写 question，替换参数，应用会独立核验。不要强行改变学科或题型。其他题照常出。',
  '数学：计算：12 × 3；解方程：2x + 3 = 11；方程 x²-5x+6=0 的两个根是什么？（选项如 2 和 3）；展开：(x + 2)(x - 3)。用整数系数，展开题选项写成 x² - x - 6 等合并同类项的式子。数值选项可用整数、小数或分数。',
  '物理：欧姆定律：U=12 V，I=2 A，求R；匀速直线运动：s=120 m，t=10 s，求v。可换任意两个已知量，输入正整数，选项带对应国际单位，可用 mA、kΩ、km、min、km/h。',
  'C语言：执行 int s=0; for(int i=1;i<=5;i++){s+=i;} 后，s 的值是多少？改变起止整数（0到100）或用 <，选项写整数。',
  '词义练习可写 eager 的含义是什么？本地词库支持 ' + Object.keys(VOCABULARY).join('、') + '，选项用不同的词库中文释义。不得在正文提前泄露答案。',
].join('\n')

type Check = { point: string; correctIndex: number; explanation: string }
type Result = Check | 'ambiguous' | undefined
type Ratio = [number, number]
const units: Record<string, Ratio> = {
  '': [1,1], A: [1,1], mA: [1,1000], V: [1,1], mV: [1,1000], Ω: [1,1], kΩ: [1000,1],
  m: [1,1], km: [1000,1], s: [1,1], min: [60,1], h: [3600,1], 'm/s': [1,1], 'km/h': [5,18],
}
const compact = (s: string) => s.replace(/：/g, ':').replace(/，/g, ',').replace(/？/g, '?').replace(/[−–]/g, '-').replace(/\s+/g, '')
function ratio(value: string, allowed: string[]): Ratio | undefined {
  const m = /^([+-]?\d{1,7})(?:\.(\d{1,6})|\/([1-9]\d{0,6}))?([a-zA-ZΩ/]*)$/.exec(value)
  if (!m || !allowed.includes(m[4])) return
  const [p,q] = units[m[4]]
  return [Number(m[1] + (m[2] ?? '')) * p, Number(m[3] ?? 10 ** (m[2]?.length ?? 0)) * q]
}
function numeric(options: string[], point: string, n: number, d: number, formula: string,
  allowed = ['']): Result {
  if (!d) return 'ambiguous'
  const values = options.map(option => ratio(option, allowed))
  if (values.some(v => !v)) return
  const matches = values.map((v,i) => v && BigInt(v[0]) * BigInt(d) === BigInt(n) * BigInt(v[1]) ? i : -1).filter(i => i >= 0)
  if (matches.length !== 1) return 'ambiguous'
  return { point, correctIndex: matches[0], explanation: formula + ' = ' + options[matches[0]] + '。' }
}

// Compare polynomial coefficients exactly, without sampling x.
function polynomial(s: string): string | undefined {
  s = s.replace(/x\^2/g,'x²')
  const terms = s.match(/[+-]?[^+-]+/g)
  if (!terms || terms.join('') !== s) return
  const coefficients = [0,0,0]
  for (const term of terms) {
    const m = /^([+-]?)(\d{0,7})(x²|x)?$/.exec(term)
    if (!m || (!m[2] && !m[3])) return
    coefficients[m[3] === 'x²' ? 2 : m[3] ? 1 : 0] += (m[1] === '-' ? -1 : 1) * Number(m[2] || 1)
  }
  return coefficients.join(',')
}

export function checkObjective(question: string, choices: string[]): Result {
  if (question.length > 800 || choices.length < 2 || choices.length > 6) return
  const word = /^([a-z]+)\s*的含义是什么[?？]$/i.exec(question)?.[1].toLowerCase()
  if (word && Object.hasOwn(VOCABULARY, word) && choices.every(c => Object.values<string>(VOCABULARY).includes(c))) {
    const meaning = VOCABULARY[word as keyof typeof VOCABULARY]
    if (choices.filter(c => c === meaning).length !== 1) return 'ambiguous'
    return {point: word, correctIndex: choices.indexOf(meaning), explanation: word + ' 的含义是“' + meaning + '”。'}
  }

  // Do not merge separate numbers, identifiers or C tokens by stripping spaces.
  if ([question, ...choices].some(s => /\d\s+\d/.test(s))) return
  const options = choices.map(compact)
  const loop = /^执行\s*int\s+s\s*=\s*([0-9]{1,3})\s*;\s*for\s*\(\s*int\s+i\s*=\s*(0|[1-9]\d{0,2})\s*;\s*i\s*(<=?)\s*(0|[1-9]\d{0,2})\s*;\s*i\+\+\s*\)\s*\{\s*s\s*\+=\s*i\s*;\s*\}\s*后[，,]\s*s\s*的值是多少[?？]$/.exec(question)
  if (loop && !/^0\d/.test(loop[1])) {
    const start = Number(loop[2]), last = Number(loop[4]) - Number(loop[3] === '<')
    if (last > 100 || start > 100) return
    const count = Math.max(0,last - start + 1)
    const total = Number(loop[1]) + (start + last) * count / 2
    return numeric(options, 'for 循环累加', total, 1, '循环执行 ' + count + ' 次，s = ' + loop[1] + ' + (' + start + ' + ' + last + ') × ' + count + ' ÷ 2')
  }
  const q = compact(question).replace(/[?。]$/, '')
  const calc = /^(?:计算:?)?(-?\d{1,5})([+\-×÷*/])(-?\d{1,5})(?:=|=多少)?$/.exec(q)
  if (calc) {
    const a = Number(calc[1]), b = Number(calc[3]), op = calc[2]
    const [n,d] = '+-'.includes(op) ? [op === '+' ? a+b : a-b,1] : '÷/'.includes(op) ? [a,b] : [a*b,1]
    return numeric(options, '四则运算', n, d, a + ' ' + op + ' (' + b + ')')
  }
  const linear = /^(?:解方程:?)?(-?\d{1,5})x([+-]\d{1,5})=(-?\d{1,5})$/.exec(q)
  if (linear) {
    const [,a,b,c] = linear
    return numeric(options, '一元一次方程', Number(c)-Number(b), Number(a), '移项后 ' + a + 'x = ' + (Number(c)-Number(b)) + '，x = ' + (Number(c)-Number(b)) + ' ÷ (' + a + ')')
  }
  // For a monic quadratic, sum and product identify the unordered pair, including repeated roots.
  const quadratic = /^方程x(?:\^2|²)([+-]\d{1,5})x([+-]\d{1,5})=0的两个根是什么$/.exec(q.replace(/^方程\$(.+)\$的两个根是什么$/, '方程$1的两个根是什么'))
  if (quadratic) {
    const sum = -Number(quadratic[1]), product = Number(quadratic[2])
    const pairs = options.map(s => /^(-?\d{1,6})(?:和|,|、)(-?\d{1,6})$/.exec(s))
    if (pairs.some(pair => !pair)) return
    const matches = pairs.map((pair,i) => {
      const a = Number(pair![1]), b = Number(pair![2])
      return a+b === sum && a*b === product ? i : -1
    }).filter(i => i >= 0)
    if (matches.length !== 1) return 'ambiguous'
    return {point:'一元二次方程', correctIndex: matches[0], explanation:
      '由根与系数的关系，两根之和为 ' + sum + '，两根之积为 ' + product + '。同时满足这两个条件的是 ' + choices[matches[0]] + '。'}
  }
  const expand = /^展开:?\(x([+-]\d{1,3})\)\(x([+-]\d{1,3})\)$/.exec(q)
  if (expand) {
    const a = Number(expand[1]), b = Number(expand[2])
    const keys = options.map(polynomial)
    if (keys.includes(undefined)) return
    const target = [a*b,a+b,1].join(',')
    if (keys.filter(k => k === target).length !== 1) return 'ambiguous'
    return {point:'多项式乘法', correctIndex: keys.indexOf(target), explanation:'按分配律展开，二次项为 x²，一次项系数为 ' + (a+b) + '，常数项为 ' + a*b + '。'}
  }
  for (const [point, names, labels] of [
    ['欧姆定律', 'UIR', [['V','mV'],['A','mA'],['Ω','kΩ']]],
    ['匀速直线运动', 'svt', [['m','km'],['m/s','km/h'],['s','min','h']]],
  ] as const) {
    const [x,y,z] = names.split('')
    if (!q.startsWith(point + ':')) continue
    const m = /^([UIRsvt])=([1-9]\d{0,5})(V|A|Ω|m|s|m\/s),([UIRsvt])=([1-9]\d{0,5})(V|A|Ω|m|s|m\/s),求([UIRsvt])$/.exec(q.slice(point.length+1))
    if (!m || new Set([m[1],m[4],m[7]]).size !== 3 || !names.includes(m[7]) ||
        labels[names.indexOf(m[1])]?.[0] !== m[3] || labels[names.indexOf(m[4])]?.[0] !== m[6]) return
    const v = {[m[1]]: Number(m[2]), [m[4]]: Number(m[5])}
    const target = m[7], divisor = target === y ? z : y
    const [n,d] = target === x ? [v[y]*v[z],1] : [v[x],v[divisor]]
    const eq = target === x ? y + ' × ' + z : x + ' ÷ ' + divisor
    return numeric(options, point, n, d, target + ' = ' + eq + ' = ' + n + (d === 1 ? '' : '/' + d) + ' ' + labels[names.indexOf(target)][0], [...labels[names.indexOf(target)]])
  }
}

/** Only newly parsed quizzes receive this marker. Submission also recomputes the answer. */
export function resolveObjective<T extends {question: string; options: string[]; correctIndex: number; explanation: string}>(item: T) {
  const check = checkObjective(item.question, item.options)
  if (check === 'ambiguous') return undefined
  return check ? { ...item, ...check, verified: true } : item
}
