/** 角色切换与上下文隔离共享类型 */

export type RoleSwitchMode = 'resume' | 'handoff' | 'fresh'

export interface RoleSwitchInfo {
  ok: boolean
  same?: boolean
  fromCardId?: string
  fromCardName?: string
  fromHasMessages?: boolean
  fromMessageCount?: number
  targetCardId?: string
  targetCardName?: string
  targetEmoji?: string
  targetHasHistory?: boolean
  targetSessionId?: string
  targetMessageCount?: number
  targetUpdatedAt?: string
  error?: string
}

export interface RoleSwitchResult {
  ok: boolean
  mode?: RoleSwitchMode
  session?: unknown
  card?: unknown
  error?: string
}
