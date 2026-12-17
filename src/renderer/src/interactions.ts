import { openOverview } from './overview'

/** 切到 Companion 并进入学习模式 */
function goLearn(): void {
  const setActive = (window as unknown as Record<string, unknown>).__costudySetActive as
    | ((i: number) => void)
    | undefined
  if (!setActive) {
    window.__toast?.('切换界面失败（入口未就绪）')
    return
  }
  setActive(2)
}

let installed = false
export function installInteractions(): void {
  if (installed) return
  installed = true
  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (target.closest('[data-profile]')) void openOverview()
    else if (target.closest('[data-start], [data-skip]')) goLearn()
  }, { capture: true })
}
