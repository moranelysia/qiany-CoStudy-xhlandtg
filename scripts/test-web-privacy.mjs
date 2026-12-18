import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const src = readFileSync(new URL('../docs/bridge.js', import.meta.url),'utf8')
let data, calls = 0
const boot = () => {
  const window = {}
  runInNewContext(src, {
    window, URL, AbortController, setInterval() {}, setTimeout, clearTimeout,
    localStorage: { getItem: () => data, setItem: (_, s) => { data = s } },
    fetch: async (_, init) => {
      calls++
      assert.equal(init.redirect, 'error')
      assert.equal(init.headers.Authorization, 'Bearer demo-key')
      return { ok: true, json: async () => ({choices:[{message:{content:'OK'}}]}) }
    }
  })
  return window.costudy
}
const api = boot()
assert.equal((await api.settingsSave({apiKey:'demo-key',model:'example'})).ok,true)
assert(!data.includes('demo-key'))
assert((await api.settingsGet()).hasKey)
assert(!(await api.settingsSave({baseUrl:'http://remote.example'})).ok)
assert(!(await api.settingsTest({baseUrl:'https://other.example'})).ok)
assert.equal(calls,0)
assert((await api.settingsTest({})).ok)
assert.equal(calls,1)
const old = JSON.parse(data)
old.settings.apiKey = 'legacy-key'
data = JSON.stringify(old)
const info = await boot().settingsGet()
assert(!info.hasKey && !data.includes('legacy-key') && info.model === 'example')
console.log('Web privacy PASS')
