/// <reference lib="dom" />
import { ipcRenderer } from 'electron'

if (process.isMainFrame) {
  const active = new Map<string, HTMLElement>()
  ipcRenderer.on('action:close', (_, id: string) => {
    active.get(id)?.remove()
    active.delete(id)
  })
  ipcRenderer.on('action:show', (_, id: string, preview: { kind: string; target: string; body?: string }) => {
    const saved = preview.kind === 'saved'
    const note = preview.kind === 'note'
    const box = document.createElement('dialog')
    box.className = 'action-confirm'
    box.setAttribute('aria-label', saved ? '笔记已保存' : note ? '保存笔记' : '运行代码')
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, value: string) => {
      const node = document.createElement(tag)
      node.textContent = value
      box.append(node)
      return node
    }
    const answer = (yes: boolean) => {
      if (!active.delete(id)) return
      box.remove()
      ipcRenderer.send('action:answer', id, yes)
    }
    add('strong', saved ? '笔记已保存' : note ? '保存这份笔记？' : '仅本次运行 JavaScript？')
    if (!saved) {
      add('small', (note ? '' : '可读写代码工作区 · ') + preview.target)
      add('pre', preview.body || '')
    }
    const cancel = add('button', saved ? '关闭' : '取消')
    const accept = add('button', saved ? '打开所在文件夹' : note ? '保存笔记' : '允许运行')
    cancel.onclick = e => { if (e.isTrusted) answer(false) }
    accept.onclick = e => { if (e.isTrusted) answer(true) }
    box.oncancel = () => answer(false)
    active.set(id, box)
    document.body.append(box)
    if (saved) box.show()
    else { box.showModal(); cancel.focus() }
  })
}
