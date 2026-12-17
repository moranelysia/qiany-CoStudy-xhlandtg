import { ipcMain, shell, type WebContents, type IpcMainEvent } from 'electron'
import { randomUUID } from 'node:crypto'
import type { ActionPreview } from './tools'

// One request belongs to one main frame. Never accept a renderer-provided path or command.
function request(sender: WebContents, preview: ActionPreview | { kind: 'saved'; target: string }): Promise<boolean> {
  if (sender.isDestroyed()) return Promise.resolve(false)
  const id = randomUUID()
  const frame = sender.mainFrame
  return new Promise(resolve => {
    const finish = (allow: boolean) => {
      clearTimeout(timer)
      ipcMain.off('action:answer', answer)
      sender.off('destroyed', cancel)
      sender.off('did-start-navigation', cancel)
      if (!sender.isDestroyed()) sender.send('action:close', id)
      resolve(allow)
    }
    const cancel = () => finish(false)
    const answer = (event: IpcMainEvent, token: unknown, yes: unknown) => {
      if (event.sender === sender && event.senderFrame === frame && token === id) finish(yes === true)
    }
    const timer = setTimeout(cancel, preview.kind === 'saved' ? 15000 : 90000)
    ipcMain.on('action:answer', answer)
    sender.once('destroyed', cancel)
    sender.once('did-start-navigation', cancel)
    try { sender.send('action:show', id, preview) } catch { cancel() }
  })
}

export function approvalFor(sender: WebContents) {
  let pendingNote = ''
  const asked = new Set<string>()
  return {
    async approve(preview: ActionPreview) {
      if (asked.has(preview.kind)) return false
      asked.add(preview.kind)
      const accepted = await request(sender, preview)
      if (accepted && preview.kind === 'note') pendingNote = preview.target
      return accepted
    },
    saved() {
      const target = pendingNote
      pendingNote = ''
      if (target) void request(sender, { kind: 'saved', target }).then(open => {
        if (open) shell.showItemInFolder(target)
      })
    },
  }
}
