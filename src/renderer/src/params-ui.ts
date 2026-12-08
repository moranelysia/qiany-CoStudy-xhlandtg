/**
 * 性格维度与教学取向默认保持常展开（已移除「收起参数」按钮）。
 * 保留导出函数以兼容启动入口，同时清理历史 localStorage 折叠标记。
 */
const STORE_KEY = 'costudy.params.collapsed'

function paramsPanel(): HTMLElement | null {
  const dims = document.querySelector<HTMLElement>('.v-studio [data-dims]')
  return dims ? dims.closest<HTMLElement>('section.panel') : null
}

export function installParamsToggle(): void {
  try {
    localStorage.removeItem(STORE_KEY)
  } catch {
    /* ignore */
  }
  const section = paramsPanel()
  if (section) section.removeAttribute('data-params-collapsed')
}
