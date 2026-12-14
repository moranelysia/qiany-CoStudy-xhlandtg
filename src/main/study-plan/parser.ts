/**
 * 教材 / 教学文件零依赖解析与分块引擎（参考 DeepTutor Document Grounding）。
 *
 * 支持格式：
 *   · .md / .txt —— UTF-8（自动兼容 GB18030 中文编码）按标题与段落切分
 *   · .docx      —— 复用项目自带 adm-zip 解压 word/document.xml 提取段落与标题
 *   · .pptx      —— 复用 adm-zip 按页序解析 ppt/slides/slideN.xml 提取幻灯片正文
 *   · .pdf       —— 纯 Node/zlib 解析 PDF 内容流（支持 FlateDecode、TJ/Tj、UTF-16BE 及 ToUnicode CMap），
 *                   扫描图片型 PDF 明确返回提示而非静默空数据
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import AdmZip from 'adm-zip'
import type { MaterialChunk, ParsedMaterialFile } from '../../shared/study-plan'
import { tokenize } from '../learn/retrieval'

const MAX_FILE_BYTES = 25 * 1024 * 1024
const CHUNK_TARGET_CHARS = 900
const CHUNK_MAX_CHARS = 1350

function uid(prefix: string): string {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
}

function decodeTextBuffer(buf: Buffer): string {
  // UTF-8 BOM
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8')
  }
  const utf8 = buf.toString('utf8')
  const badChars = (utf8.match(/\uFFFD/g) ?? []).length
  if (badChars > 4 && badChars / Math.max(utf8.length, 1) > 0.01) {
    try {
      return new TextDecoder('gb18030').decode(buf)
    } catch {
      /* 退回 utf8 */
    }
  }
  return utf8
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

interface RawSection {
  title: string
  page?: number
  text: string
}

const HEADING_RE =
  /^(?:#{1,4}\s+.+|第[一二三四五六七八九十百零\d]+[章节讲课单元模块节篇][：:、.\s]?.*|(?:Chapter|Section|Unit|Lesson|Part)\s+\d+.*|\d+(?:\.\d+){0,2}[、.\s]+[^\d\s].{1,48})$/i

/** 把长段文本按章节标题与字数上限切成带锚点的块 */
function buildChunksFromSections(fileName: string, sections: RawSection[]): MaterialChunk[] {
  const chunks: MaterialChunk[] = []
  let idx = 0

  for (const sec of sections) {
    const body = cleanText(sec.text)
    if (!body) continue
    if (body.length <= CHUNK_MAX_CHARS) {
      chunks.push({
        id: 'ck-' + String(++idx),
        fileName,
        sectionTitle: sec.title || '正文',
        page: sec.page,
        text: body,
      })
      continue
    }

    const paras = body.split(/\n{2,}/)
    let buf = ''
    for (const para of paras) {
      const p = para.trim()
      if (!p) continue
      if (buf && buf.length + p.length + 2 > CHUNK_TARGET_CHARS) {
        chunks.push({
          id: 'ck-' + String(++idx),
          fileName,
          sectionTitle: sec.title || '正文',
          page: sec.page,
          text: buf,
        })
        buf = ''
      }
      if (p.length > CHUNK_MAX_CHARS) {
        for (let i = 0; i < p.length; i += CHUNK_TARGET_CHARS) {
          const piece = p.slice(i, i + CHUNK_TARGET_CHARS).trim()
          if (piece) {
            chunks.push({
              id: 'ck-' + String(++idx),
              fileName,
              sectionTitle: sec.title || '正文',
              page: sec.page,
              text: piece,
            })
          }
        }
      } else {
        buf = buf ? buf + '\n\n' + p : p
      }
    }
    if (buf) {
      chunks.push({
        id: 'ck-' + String(++idx),
        fileName,
        sectionTitle: sec.title || '正文',
        page: sec.page,
        text: buf,
      })
    }
  }

  return chunks
}

function splitPlainTextToSections(text: string, fallbackTitle: string): RawSection[] {
  const lines = cleanText(text).split('\n')
  const sections: RawSection[] = []
  let currentTitle = fallbackTitle
  let currentLines: string[] = []

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (line && line.length <= 72 && HEADING_RE.test(line)) {
      if (currentLines.join('\n').trim()) {
        sections.push({ title: currentTitle, text: currentLines.join('\n') })
      }
      currentTitle = line.replace(/^#{1,4}\s+/, '').trim()
      currentLines = []
    } else {
      currentLines.push(rawLine)
    }
  }
  if (currentLines.join('\n').trim()) {
    sections.push({ title: currentTitle, text: currentLines.join('\n') })
  }
  return sections
}

function parseDocx(buf: Buffer, fallbackTitle: string): RawSection[] {
  const zip = new AdmZip(buf)
  const entry = zip.getEntry('word/document.xml')
  if (!entry) return []
  const xml = entry.getData().toString('utf8')
  const sections: RawSection[] = []
  let currentTitle = fallbackTitle
  let currentParas: string[] = []

  const paraRe = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g
  let m: RegExpExecArray | null
  while ((m = paraRe.exec(xml)) !== null) {
    const inner = m[1] ?? ''
    const isHeading =
      /<w:pStyle\b[^>]*w:val="(?:Heading|标题|\d)/i.test(inner) ||
      /<w:outlineLvl\b/i.test(inner)
    const texts: string[] = []
    const tRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g
    let tm: RegExpExecArray | null
    while ((tm = tRe.exec(inner)) !== null) {
      texts.push(decodeXmlEntities(tm[1] ?? ''))
    }
    const line = texts.join('').trim()
    if (!line) continue
    if ((isHeading && line.length <= 80) || (line.length <= 64 && HEADING_RE.test(line))) {
      if (currentParas.length) {
        sections.push({ title: currentTitle, text: currentParas.join('\n\n') })
      }
      currentTitle = line
      currentParas = []
    } else {
      currentParas.push(line)
    }
  }
  if (currentParas.length) {
    sections.push({ title: currentTitle, text: currentParas.join('\n\n') })
  }
  return sections
}

function parsePptx(buf: Buffer): { sections: RawSection[]; pages: number } {
  const zip = new AdmZip(buf)
  const slides = zip
    .getEntries()
    .filter((e) => /^ppt\/slides\/slide\d+\.xml$/i.test(e.entryName))
    .sort((a, b) => {
      const na = parseInt(a.entryName.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10)
      const nb = parseInt(b.entryName.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10)
      return na - nb
    })

  const sections: RawSection[] = []
  slides.forEach((entry, idx) => {
    const xml = entry.getData().toString('utf8')
    const paras: string[] = []
    const pRe = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g
    let pm: RegExpExecArray | null
    while ((pm = pRe.exec(xml)) !== null) {
      const inner = pm[1] ?? ''
      const runs: string[] = []
      const tRe = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g
      let tm: RegExpExecArray | null
      while ((tm = tRe.exec(inner)) !== null) {
        runs.push(decodeXmlEntities(tm[1] ?? ''))
      }
      const text = runs.join('').trim()
      if (text) paras.push(text)
    }
    if (paras.length) {
      const title = paras[0].length <= 60 ? paras[0] : `第 ${idx + 1} 页幻灯片`
      sections.push({
        title,
        page: idx + 1,
        text: paras.join('\n'),
      })
    }
  })

  return { sections, pages: slides.length }
}

/** 解码 PDF 括号字符串（含转义与 UTF-16BE BOM） */
function decodePdfLiteralString(raw: string): string {
  const bytes: number[] = []
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (ch !== '\\') {
      bytes.push(raw.charCodeAt(i) & 0xff)
      continue
    }
    const next = raw[++i]
    if (next === undefined) break
    if (next === 'n') bytes.push(10)
    else if (next === 'r') bytes.push(13)
    else if (next === 't') bytes.push(9)
    else if (next === 'b') bytes.push(8)
    else if (next === 'f') bytes.push(12)
    else if (next === '(' || next === ')' || next === '\\') bytes.push(next.charCodeAt(0))
    else if (next === '\n' || next === '\r') {
      if (next === '\r' && raw[i + 1] === '\n') i++
    } else if (/[0-7]/.test(next)) {
      let oct = next
      if (/[0-7]/.test(raw[i + 1] ?? '')) oct += raw[++i]
      if (/[0-7]/.test(raw[i + 1] ?? '')) oct += raw[++i]
      bytes.push(parseInt(oct, 8) & 0xff)
    } else {
      bytes.push(next.charCodeAt(0) & 0xff)
    }
  }
  const b = Buffer.from(bytes)
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) {
    let out = ''
    for (let i = 2; i + 1 < b.length; i += 2) {
      out += String.fromCharCode((b[i] << 8) | b[i + 1])
    }
    return out
  }
  return b.toString('latin1')
}

function decodeHexToUnicode(hex: string, cmap: Map<string, string>): string {
  const clean = hex.replace(/\s+/g, '').toUpperCase()
  if (!clean) return ''
  // 先查 ToUnicode CMap（优先 4 位双字节，再试 2 位单字节）
  if (cmap.size > 0) {
    let mapped = ''
    let hit = 0
    if (clean.length % 4 === 0) {
      for (let i = 0; i + 3 < clean.length; i += 4) {
        const key = clean.slice(i, i + 4)
        const val = cmap.get(key)
        if (val !== undefined) {
          mapped += val
          hit++
        }
      }
      if (hit > 0) return mapped
    }
    if (clean.length % 2 === 0) {
      for (let i = 0; i + 1 < clean.length; i += 2) {
        const key = clean.slice(i, i + 2)
        const val = cmap.get(key)
        if (val !== undefined) {
          mapped += val
          hit++
        }
      }
      if (hit > 0) return mapped
    }
  }
  // UTF-16BE
  if (clean.startsWith('FEFF') && clean.length >= 8) {
    let out = ''
    for (let i = 4; i + 3 < clean.length; i += 4) {
      out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16))
    }
    return out
  }
  // ASCII / Latin hex
  let out = ''
  for (let i = 0; i + 1 < clean.length; i += 2) {
    const code = parseInt(clean.slice(i, i + 2), 16)
    if (code >= 32 && code <= 126) out += String.fromCharCode(code)
  }
  return out
}

function hexUtf16ToStr(hex: string): string {
  const clean = hex.replace(/\s+/g, '')
  if (clean.length === 2) return String.fromCharCode(parseInt(clean, 16))
  let out = ''
  for (let i = 0; i + 3 < clean.length; i += 4) {
    out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16))
  }
  return out
}

function parseCMap(streamText: string, cmap: Map<string, string>): void {
  const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g
  let m: RegExpExecArray | null
  while ((m = bfcharRe.exec(streamText)) !== null) {
    const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g
    let pm: RegExpExecArray | null
    while ((pm = pairRe.exec(m[1] ?? '')) !== null) {
      cmap.set(pm[1].toUpperCase(), hexUtf16ToStr(pm[2]))
    }
  }
  const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g
  while ((m = bfrangeRe.exec(streamText)) !== null) {
    const rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g
    let rm: RegExpExecArray | null
    while ((rm = rangeRe.exec(m[1] ?? '')) !== null) {
      const start = parseInt(rm[1], 16)
      const end = parseInt(rm[2], 16)
      let target = parseInt(rm[3], 16)
      const pad = rm[1].length
      if (end - start > 512) continue
      for (let code = start; code <= end; code++) {
        cmap.set(code.toString(16).toUpperCase().padStart(pad, '0'), String.fromCodePoint(target++))
      }
    }
  }
}

function extractTextFromPdfStream(content: string, cmap: Map<string, string>): string {
  const out: string[] = []
  const btRe = /BT([\s\S]*?)ET/g
  let bm: RegExpExecArray | null
  while ((bm = btRe.exec(content)) !== null) {
    const block = bm[1] ?? ''
    const lineParts: string[] = []
    // 提取括号字符串 (...) Tj 或 <...> Tj 或数组 [...] TJ
    const tokenRe = /\((?:\\.|[^\\()])*\)\s*Tj|<([0-9a-fA-F\s]+)>\s*Tj|\[([\s\S]*?)\]\s*TJ/g
    let tm: RegExpExecArray | null
    while ((tm = tokenRe.exec(block)) !== null) {
      const whole = tm[0]
      if (tm[1] !== undefined) {
        lineParts.push(decodeHexToUnicode(tm[1], cmap))
      } else if (tm[2] !== undefined) {
        const inner = tm[2]
        const itemRe = /\((?:\\.|[^\\()])*\)|<([0-9a-fA-F\s]+)>/g
        let im: RegExpExecArray | null
        while ((im = itemRe.exec(inner)) !== null) {
          if (im[1] !== undefined) lineParts.push(decodeHexToUnicode(im[1], cmap))
          else lineParts.push(decodePdfLiteralString(im[0].slice(1, -1)))
        }
      } else {
        const lit = whole.replace(/\s*Tj$/, '').trim()
        if (lit.startsWith('(') && lit.endsWith(')')) {
          lineParts.push(decodePdfLiteralString(lit.slice(1, -1)))
        }
      }
    }
    const joined = lineParts.join('').replace(/\s{2,}/g, ' ').trim()
    if (joined) out.push(joined)
  }
  return out.join('\n')
}

function parsePdf(buf: Buffer, fallbackTitle: string): { sections: RawSection[]; pages: number; warning?: string } {
  const raw = buf.toString('latin1')
  const pageMatches = raw.match(/\/Type\s*\/Page\b/g)
  const pageCount = Math.max(1, pageMatches ? pageMatches.length : 1)

  const streams: string[] = []
  const cmap = new Map<string, string>()

  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  let sm: RegExpExecArray | null
  while ((sm = streamRe.exec(raw)) !== null) {
    const startIdx = sm.index
    const headerSlice = raw.slice(Math.max(0, startIdx - 280), startIdx)
    const bodyRaw = sm[1] ?? ''
    const rawBuf = Buffer.from(bodyRaw, 'latin1')
    let decoded = ''
    if (/\/FlateDecode\b/.test(headerSlice)) {
      try {
        decoded = zlib.inflateSync(rawBuf).toString('latin1')
      } catch {
        try {
          decoded = zlib.inflateRawSync(rawBuf).toString('latin1')
        } catch {
          continue
        }
      }
    } else if (!/\/DCTDecode|\/JPXDecode|\/CCITTFaxDecode/.test(headerSlice)) {
      decoded = bodyRaw
    } else {
      continue
    }

    if (decoded.includes('begincmap') || decoded.includes('beginbfchar') || decoded.includes('beginbfrange')) {
      parseCMap(decoded, cmap)
    } else if (decoded.includes('BT') && decoded.includes('ET')) {
      streams.push(decoded)
    }
  }

  const pageTexts: RawSection[] = []
  streams.forEach((streamText, idx) => {
    const extracted = extractTextFromPdfStream(streamText, cmap)
    // 过滤只有乱码控制符的流
    const readable = extracted.replace(/[^\u4e00-\u9fa5a-zA-Z0-9\s.,;:!?()[\]{}+\-*/=<>，。；：！？（）【】《》、·%$'"`~]/g, '')
    if (readable.trim().length >= 20) {
      const pageNo = Math.min(pageCount, idx + 1)
      const firstLine = readable.trim().split('\n')[0]?.trim() ?? ''
      const title =
        firstLine.length >= 2 && firstLine.length <= 42 && HEADING_RE.test(firstLine)
          ? firstLine
          : `${fallbackTitle} · 第 ${pageNo} 页`
      pageTexts.push({
        title,
        page: pageNo,
        text: readable.trim(),
      })
    }
  })

  const totalChars = pageTexts.reduce((s, p) => s + p.text.length, 0)
  if (totalChars < 40) {
    return {
      sections: [],
      pages: pageCount,
      warning: '该 PDF 可能是扫描图片版或采用了特殊加密字体，纯本地未能提取足够文字。建议先转为 Markdown / Word / TXT 或粘贴讲义文本后导入。',
    }
  }

  return { sections: pageTexts, pages: pageCount }
}

/** 解析单个本地教材文件并返回分块结果 */
export function parseMaterialFile(filePath: string): ParsedMaterialFile {
  const fileName = path.basename(filePath)
  const ext = path.extname(fileName).toLowerCase()
  const baseTitle = path.basename(fileName, ext)
  const stat = fs.statSync(filePath)
  if (stat.size > MAX_FILE_BYTES) {
    throw new Error(`文件「${fileName}」超过 25 MB 大小限制`)
  }
  const buf = fs.readFileSync(filePath)
  let sections: RawSection[] = []
  let pages: number | undefined
  let warning: string | undefined

  if (ext === '.md' || ext === '.markdown' || ext === '.txt' || ext === '.csv' || ext === '.json') {
    const text = decodeTextBuffer(buf)
    sections = splitPlainTextToSections(text, baseTitle)
  } else if (ext === '.docx') {
    sections = parseDocx(buf, baseTitle)
    if (!sections.length) warning = '未能从该 Word 文档中读取到正文文本。'
  } else if (ext === '.pptx') {
    const res = parsePptx(buf)
    sections = res.sections
    pages = res.pages
    if (!sections.length) warning = '未能从该 PPT 幻灯片中读取到正文文本。'
  } else if (ext === '.pdf') {
    const res = parsePdf(buf, baseTitle)
    sections = res.sections
    pages = res.pages
    warning = res.warning
  } else {
    throw new Error(`暂不支持「${ext || '未知'}」格式，支持 PDF / DOCX / PPTX / MD / TXT`)
  }

  const chunks = buildChunksFromSections(fileName, sections)
  const chars = chunks.reduce((sum, c) => sum + c.text.length, 0)
  const uniqueSections = new Set(chunks.map((c) => c.sectionTitle)).size

  return {
    id: uid('mat'),
    fileName,
    ext: ext.replace(/^\./, ''),
    bytes: stat.size,
    chars,
    pages,
    sections: uniqueSections,
    warning,
    chunks,
  }
}

/** 从教材分块中按 BM25 精准检索与当前提问最相关的 Top-K 原文片段 */
export function retrieveMaterialChunks(
  chunks: MaterialChunk[],
  query: string,
  preferredIds: string[] = [],
  topK = 3,
): MaterialChunk[] {
  if (!chunks.length) return []
  const preferredSet = new Set(preferredIds)
  const pool = preferredSet.size ? chunks.filter((c) => preferredSet.has(c.id)) : chunks
  if (!pool.length || topK <= 0) return []
  const candidates = pool

  const keywords = query.replace(/请问|为什么|怎么|什么|如何|解释|一下|帮我|这个|讲解|一道|题目|练习|例子|继续|请你|出题|关于|可以|能否/g, ' ')
  const qTokens = Array.from(new Set(tokenize(keywords))).filter(t =>
    t.length > 1 && !/^\d+$/.test(t) && !['the', 'is', 'of', 'in', 'what', 'to', 'and', 'an'].includes(t))
  if (!qTokens.length) return []

  const docs = candidates.map((chunk) => {
    // Rank what the student will actually see, including matches near the end of a chunk.
    const lower = chunk.text.toLowerCase()
    const offsets = [0, Math.max(0, lower.length - 750)]
    const relevance = (start: number) => {
      const part = lower.slice(start, start + 750)
      return qTokens.reduce((n, token) => n + Number(part.includes(token)), 0)
    }
    const start = offsets[1] && relevance(offsets[1]) > relevance(0) ? offsets[1] : 0
    const excerpt = { ...chunk, text: chunk.text.slice(start, start + 750) }
    const tokens = tokenize(excerpt.text)
    const tf = new Map<string, number>()
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1)
    return { chunk: excerpt, tf, len: tokens.length }
  })
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / docs.length || 1
  const df = new Map<string, number>()
  for (const d of docs) {
    for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1)
  }

  const K1 = 1.5
  const B = 0.75
  const N = docs.length
  const scored = docs.map((d) => {
    let score = 0
    let matches = 0
    for (const qt of qTokens) {
      const f = d.tf.get(qt) ?? 0
      if (!f) continue
      matches++
      const n = df.get(qt) ?? 0
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5))
      score += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.len) / avgLen)))
    }
    // Require corroborating terms for long queries. Keep single vocabulary lookups.
    return { chunk: d.chunk, score: matches >= Math.min(2, Math.ceil(qTokens.length / 3)) ? score : 0 }
  })

  scored.sort((a, b) => b.score - a.score)
  const hits = scored.filter((s) => s.score > 0).slice(0, topK).map((s) => s.chunk)
  return hits
}
