import { ipcMain, type WebContents, type IpcMainEvent } from 'electron'
import { randomUUID } from 'node:crypto'
import type { UiTrial } from '../../shared/generative-ui'

export function checkUi(sender: WebContents, input: UiTrial): Promise<string> {
  return new Promise(resolve => {
    const key = randomUUID()
    const finish = (status: string) => {
      clearTimeout(timer)
      ipcMain.removeListener('learn:trial-result', receive)
      resolve(status)
    }
    function receive(event: IpcMainEvent, token: unknown, result: unknown) {
      if (event.sender !== sender || event.senderFrame !== sender.mainFrame || token !== key) return
      if (typeof result === 'string' && ['ok','browser-api','script','listener','controls','timeout','unavailable'].includes(result))
        finish(result)
    }
    const timer = setTimeout(() => finish('unavailable'), 7000)
    ipcMain.on('learn:trial-result', receive)
    try { sender.send('learn:trial', key, input) } catch { finish('unavailable') }
  })
}
