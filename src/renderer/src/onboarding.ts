import { openModeHome } from './mode-home'

const KEY = 'costudy.onboarding'

export function showOnboarding(force = false): void {
  if ((!force && readDone()) || document.querySelector('.set-mask')) return
  void import('./settings-ui').then(({ openSettings }) => openSettings((connected) => {
    writeDone()
    if (connected) {
      window.__toast?.('模型已连接')
      openModeHome()
    } else {
      window.__toast?.(document.documentElement.dataset.platform === 'web'
        ? '稍后可通过「API Key」连接模型。'
        : '稍后可点击左上角头像，选择「API Key」连接模型。')
    }
  })).catch(() => window.__toast?.('暂时无法打开模型设置，请稍后重试。'))
}

function readDone(): boolean {
  try {
    return window.localStorage.getItem(KEY) === 'done'
  } catch {
    return false
  }
}

function writeDone(): void {
  try {
    window.localStorage.setItem(KEY, 'done')
  } catch {
    /* 忽略 */
  }
}
