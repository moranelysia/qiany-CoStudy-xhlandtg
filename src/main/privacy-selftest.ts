import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { checkChange, serviceUrl, serviceFetch, privateText } from './privacy'
import { readPrivate, unseal } from './secrets'
import { saveSettings, settingsFile } from './settings'
import { activeModel, upsertProfile } from './models'
import { generateStudyPlanDraft } from './study-plan/generator'
import { savePlan, buildStudyPlanPromptBlock, deletePlan, readPlanSources } from './study-plan/store'

export async function privacyTest(): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'cs-privacy-'))
  let requests = 0
  const server = createServer((req, res) => {
    requests++
    if (req.url === '/start') res.writeHead(307, { location: '/end' })
    res.end()
  })
  try {
    for (const address of ['https://example.org/v1','http://127.0.0.1:8000','http://localhost:11434','http://[::1]']) serviceUrl(address)
    for (const address of ['http://localhost.example','file:///test','http://remote.example','https://foo@host','https://host/?token=x']) {
      assert.throws(() => serviceUrl(address))
    }
    assert.throws(() => checkChange('https://new.example','https://old.example',true))
    await new Promise<void>(resolve => server.listen(0,'127.0.0.1',resolve))
    const addr = server.address()
    assert(addr && typeof addr !== 'string')
    await assert.rejects(serviceFetch('http://127.0.0.1:' + addr.port + '/start', { method:'POST', body:'test' }))
    assert.equal(requests, 1)
    console.log('URL and redirect PASS')

    const key = 'fixture-secret'
    assert(saveSettings(dir,{apiKey:key}).ok)
    assert(activeModel(dir).apiKey === key && !readFileSync(settingsFile(dir),'utf8').includes(key))
    assert(!saveSettings(dir,{baseUrl:'https://other.example'}).ok)
    assert.throws(() => upsertProfile(dir,{baseUrl:'http://remote.example'}))
    const legacy = 'raw:' + Buffer.from(key).toString('base64')
    for (const file of ['models.json','tts.json','asr.json']) {
      const path = join(dir,file)
      writeFileSync(path, JSON.stringify({ profiles:[{id:'m',keyRef:legacy,baseUrl:'https://example.org'}], minimax:{apiKey:legacy} }))
      const data = JSON.parse(readPrivate(path))
      assert(unseal(data.profiles[0].keyRef) === key && unseal(data.minimax.apiKey) === key)
      assert(!readFileSync(path,'utf8').includes('raw:'))
    }
    assert.throws(() => upsertProfile(dir,{id:'m',baseUrl:'https://other.example'}))
    console.log('Key migration PASS')

    const text = '有理函数的积分方法 姓名：测试者 学号：123456 13800000001 a@example.org Bearer credential C:\\Users\\student\\notes.txt'
    const sensitive = /测试者|123456|13800000001|example.org|credential|student/
    assert(!sensitive.test(privateText(text)))
    let prompt = ''
    const fileName = 'student.txt'
    const result = await generateStudyPlanDraft({ name:'test',model:'test',async complete(messages) {
      prompt = JSON.stringify(messages)
      return '{}'
    } }, {pace:'standard',stage:'大学',materials:[{id:'1',fileName,ext:'.txt',bytes:200,chars:text.length,sections:1,
      chunks:[{id:'a',fileName,sectionTitle:'有理函数的积分方法',text}]}]})
    assert(prompt.includes('有理函数') && !sensitive.test(prompt))
    assert(result.plan && result.chunks)
    const original = join(dir,fileName)
    writeFileSync(original,text)
    const plan = savePlan(dir,result.plan,result.chunks)
    const context = buildStudyPlanPromptBlock(dir,'有理函数的积分方法')
    assert(context.includes('有理函数') && !sensitive.test(context) && !context.includes("Users"))
    assert(deletePlan(dir,plan.id) && !readPlanSources(dir,plan.id).length && existsSync(original))
    console.log('Material privacy and deletion PASS')
  } finally {
    server.close()
    rmSync(dir,{recursive:true,force:true})
  }
}
