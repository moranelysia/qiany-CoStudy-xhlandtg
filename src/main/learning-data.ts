import type { WebContents } from 'electron'
import { DRAFT_PREFIX } from '../shared/learn-progress'
import { lstatSync, readdirSync, unlinkSync } from 'node:fs'
import { join, resolve, parse } from 'node:path'

// Never walk the user's material/notes tree. Match only files owned by learning features.
const files = new Set([
  '待发送.json', '学情.json', '画像.json', '画像历史.jsonl', '自动画像.json',
  '学习时长.json', '学习主题.json', '测验记录.json', '知识点.json', '错题本.json',
  '记忆库.json', '图片.json',
])
const groups: Record<string, RegExp> = {
  '会话': /^(索引\.json|s-[\w-]+\.jsonl?)$/,
  '摘要': /^s-[\w-]+\.json$/,
  '交互练习': /^s-[\w-]+\.json$/,
  '记忆': /^(事实|经历|小本子)\.json$/,
  '图表': /^c-[a-f0-9]{12}\.(svg|json)$/,
  '图片': /^i-[a-f0-9]{12}\.(png|jpg|webp|gif|bmp|svg)$/,
  '学习方案': /^index\.json$/,
}

export function learningFiles(dataDir: string, chatOnly = false): string[] {
  const root = resolve(dataDir)
  if (root === parse(root).root) throw Error('不能清理磁盘根目录')
  const result: string[] = []
  function scan(dir: string, matches: (file: string) => boolean) {
    const stat = lstatSync(dir, {throwIfNoEntry:false})
    if (!stat) return
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('学习目录异常')
    for (const file of readdirSync(dir)) {
      // Include recovery mirrors and atomic write remnants so stale data cannot be restored.
      const base = file.replace(/(?:\.[a-f0-9-]{36})?\.tmp$/, '').replace(/\.bak$/, '')
      const target = join(dir, file)
      if (matches(base)) {
        if (!lstatSync(target).isFile()) throw Error('学习文件异常')
        result.push(target)
      } else if (dir === join(root, '学习方案') && /^plan-[a-z0-9]+-[a-z0-9]+$/.test(file)) {
        scan(target, name => /^(plan\.json|sources\.json|progress\.pending)$/.test(name))
      }
    }
  }
  scan(root, file => chatOnly ? ['待发送.json','图片.json'].includes(file) : files.has(file) || /^学习报告-s-[\w-]+\.html$/.test(file))
  for (const [name, pattern] of Object.entries(groups)) {
    if (chatOnly && ['学习方案','记忆'].includes(name)) continue
    scan(join(root,name), file => pattern.test(file))
  }
  scan(join(root,'会话','已删除'), file => /^s-[\w-]+\.jsonl$/.test(file))
  return result
}

export function clearLearningData(dataDir: string, chatOnly = false): void {
  // Validate the complete list before unlinking anything. No recursive directory removal.
  for (const file of learningFiles(dataDir,chatOnly)) unlinkSync(file)
}

export async function removeDrafts(sender: WebContents) {
  await sender.executeJavaScript(`for (const key of Object.keys(localStorage)) {
    if (key.startsWith(${JSON.stringify(DRAFT_PREFIX)})) localStorage.removeItem(key)
  }`)
  sender.session.flushStorageData()
}
