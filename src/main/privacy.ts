/** Only explicit loopback model deployments may use cleartext HTTP. */
export function serviceUrl(value: string): URL {
  let url: URL
  try { url = new URL(value) } catch { throw new Error('服务地址格式不正确。') }
  if (!/^https?:\/\//i.test(value) || /[\\?#\s]/.test(value) || url.username || url.password) {
    throw new Error('请填写不含账号、参数或片段的服务地址。')
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw new Error('远程服务需要使用 HTTPS。')
  }
  return url
}

export function checkChange(next: string, previous?: string, reuse?: boolean): void {
  const target = serviceUrl(next)
  if (reuse && previous && target.origin !== new URL(previous).origin) {
    throw new Error('更换服务时，请重新填写对应密钥。')
  }
}

export async function serviceFetch(value: string, init: RequestInit): Promise<Response> {
  return fetch(serviceUrl(value), { ...init, redirect: 'error' })
}

export function redact(text: string): string {
  return text.replace(/(bearer\s+|(?:api[_-]?key|accessKeySecret|authorization|token|password)["']?\s*[:=]\s*["']?)(?:bearer\s+)?[^\s"',}]+/gi, '$1[已隐藏]')
    .replace(/\bsk-[\w-]{8,}/gi, '[密钥]')
}

export function privateText(text: string): string {
  return redact(text)
    .replace(/(?:[a-z]:[\\/]|\\\\[^\\\s]+\\|\/(?:Users|home|private|tmp)\/)[^\r\n，。；、"<>|]+/gi, '[本机路径]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[邮箱]')
    .replace(/(?<!\d)(?:\d{17}[\dXx]|1[3-9]\d{9})(?!\d)/g, '[个人号码]')
    .replace(/(姓名|学号|身份证号|联系电话)[：:]\s*[^\s，,。；;]+/g, '$1：[已隐藏]')
}

/** File names stay in the local citation. Offline plans may reuse their stems as titles. */
export function materialText(value: string, files: {fileName:string}[]): string {
  let text = value
  files?.forEach(({fileName}, index) => {
    const label = '资料' + (index + 1)
    if (fileName) text = text.replaceAll(fileName, label)
    const stem = fileName.replace(/\.[^.]+$/, '')
    if (stem && (stem.length >= 3 || text.includes(stem + ' · 分阶段学习方案'))) {
      text = text.replaceAll(stem + ' · 分阶段学习方案', label + ' · 分阶段学习方案')
        .replaceAll('（' + stem + ' · ', '（' + label + ' · ')
        .replaceAll(' · ' + stem + ']', ' · ' + label + ']')
    }
  })
  return privateText(text)
}
