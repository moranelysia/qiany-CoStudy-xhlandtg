import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import type { WebContents } from 'electron'
import { clearLearningData, learningFiles, removeDrafts } from './learning-data'
import { appendMessage, createSession, listSessions, loadMessages } from './learn/session-store'
import { collectChunks } from './learn/retrieval'

export async function learningDataTest(wc: WebContents) {
  const root = mkdtempSync(join(tmpdir(),'cs-data-'))
  try {
    const put = (name: string) => {
      const file = join(root,name)
      mkdirSync(dirname(file),{recursive:true})
      writeFileSync(file,'fixture')
    }
    const keep = ['笔记/知识点.md','材料/讲义.pdf','cards/active.card.json','设置/模型.json','账单/明细.jsonl','会话/自存文件.txt','models.json']
    keep.forEach(put)
    const session = createSession(root,'test')
    appendMessage(root,session.id,'user','练习有理函数积分并完成复测')
    assert(loadMessages(root,session.id).length)
    const stale = ['会话/已删除/s-a-b-2026-12-18T01-30-30-abc.jsonl','摘要/s-a-b.json','记忆/事实.json',
      '交互练习/s-a-b-question.json','图表/c-0123456789ab.svg','图片/i-0123456789ab.png','待发送.json',
      '学习方案/index.json.bak','学习方案/plan-a-b/sources.json.bak','学习方案/plan-a-b/progress.pending',
      '测验记录.json.bak','学习报告-s-a-b.html','画像历史.jsonl','记忆库.json','知识点.json']
    stale.forEach(put)
    symlinkSync(join(root,'材料'),join(root,'学习方案','plan-x-y'),'junction')
    assert.throws(() => clearLearningData(root))
    assert.equal(listSessions(root).length,1)
    unlinkSync(join(root,'学习方案','plan-x-y'))
    const targets = learningFiles(root)
    assert(stale.every(name => targets.includes(join(root,name))))
    clearLearningData(root,true)
    assert.equal(learningFiles(root,true).length,0)
    for (const name of ['记忆/事实.json','学习方案/index.json.bak','知识点.json','测验记录.json.bak']) {
      assert.equal(readFileSync(join(root,name),'utf8'),'fixture')
    }
    clearLearningData(root)
    assert.equal(learningFiles(root).length,0)
    assert(!listSessions(root).length && !loadMessages(root,session.id).length && !collectChunks(root).length)
    for (const name of keep) assert.equal(readFileSync(join(root,name),'utf8'),'fixture')
    console.log('Clear, recovery files, retention, recall and link guard PASS')
  } finally { rmSync(root,{recursive:true,force:true}) }

  await wc.executeJavaScript('localStorage.setItem("costudy.learn-draft.test","fixture");localStorage.setItem("costudy.onboarding","done")')
  const ui = await wc.executeJavaScript(`(() => {
    const q = selector => document.querySelector(selector)
    q('[data-acc-trigger]').click()
    if (document.querySelectorAll('[data-acc-act=privacy]').length !== 1) return false
    q('[data-acc-act=privacy]').click()
    const panel = q('.acc-panel')
    if (panel.scrollWidth > panel.clientWidth || !q('[data-clear-scope]').hidden) return false
    q('[data-local=chat]').click()
    if (q('[data-chat-scope]').hidden || !q('[data-all-scope]').hidden) return false
    q('[data-local=cancel]').click()
    q('[data-local=clear]').click()
    if (!q('[data-chat-scope]').hidden || q('[data-all-scope]').hidden) return false
    if (q('[data-clear-scope]').hidden) return false
    q('[data-local=cancel]').click()
    if (!q('[data-clear-scope]').hidden) return false
    q('[data-local=back]').click()
    return !!q('[data-acc-act=permissions]') && !!localStorage.getItem('costudy.learn-draft.test')
  })()`)
  assert(ui)
  assert.equal(await wc.executeJavaScript("window.costudy.privacyOpen('../')"),false)
  assert(await wc.executeJavaScript("window.costudy.privacyClear('invalid')"))
  await removeDrafts(wc)
  assert(await wc.executeJavaScript("!localStorage.getItem('costudy.learn-draft.test') && localStorage.getItem('costudy.onboarding')==='done'"))
  console.log('Privacy menu, cancel, folder restrictions and drafts PASS')
}
