export interface ChatToolCall {
  id?: string
  type?: string
  function?: { name?: string; arguments?: string }
}

interface ChatStreamChoice {
  delta?: {
    content?: string | null
    tool_calls?: Array<ChatToolCall & { index?: number }>
  }
  finish_reason?: string
}

export async function readChatStream(
  response: Response,
  onText?: (text: string) => void,
  onChunk?: () => void,
): Promise<{ content: string; toolCalls: ChatToolCall[] }> {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('模型没有返回流式正文')
  const decoder = new TextDecoder()
  const calls = new Map<number, ChatToolCall>()
  let content = ''
  let buffer = ''
  let finished = false
  let receivedBytes = 0

  const readLine = (line: string): void => {
    if (!line.startsWith('data:')) return
    const data = line.slice(5).trim()
    if (!data) return
    if (data === '[DONE]') {
      finished = true
      return
    }

    const chunk = JSON.parse(data) as { choices?: ChatStreamChoice[]; error?: unknown }
    if (chunk.error) throw new Error('模型流式请求失败')
    const choice = chunk.choices?.[0]
    if (!choice) return
    onChunk?.()
    if (choice.finish_reason) finished = true
    for (const part of choice.delta?.tool_calls ?? []) {
      const index = part.index ?? 0
      const call = calls.get(index) ?? { id: '', type: 'function', function: { name: '', arguments: '' } }
      if (part.id) call.id = part.id
      if (part.type) call.type = part.type
      if (part.function && call.function) {
        call.function.name += part.function.name ?? ''
        call.function.arguments += part.function.arguments ?? ''
      }
      calls.set(index, call)
    }
    if (choice.delta?.content) {
      content += choice.delta.content
      onText?.(content)
    }
  }

  try {
    while (!finished) {
      const { done, value } = await reader.read()
      receivedBytes += value?.byteLength ?? 0
      if (receivedBytes > 2_000_000) throw new Error('模型流式输出超出长度限制')
      buffer += decoder.decode(value, { stream: !done })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) readLine(line)
      if (done) {
        readLine(buffer)
        break
      }
    }
    if (!finished) throw new Error('模型流式连接提前结束')
    return { content, toolCalls: [...calls.entries()].sort(([a], [b]) => a - b).map(([, call]) => call) }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}
