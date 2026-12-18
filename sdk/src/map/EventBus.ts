import type { EventHandler, EventModule, EventPayload } from '../types/public'

interface BufferedEvent {
  event: string
  payload: EventPayload
}

interface ListenerRecord {
  event: string | null // null 表示 onAny
  handler: EventHandler
}

const AGGREGATABLE_MODULES = new Set<EventModule>(['layer', 'entity', 'primitive', 'tileset', 'dataSource'])
const AGGREGATABLE_ACTIONS = new Set(['add', 'remove'])
const ANY_EXCLUDED_MODULES = new Set<EventModule>(['sceneEvent', 'mouseEvent'])

/**
 * 轻量事件总线：
 * - 事件名 {module}:{action}，额外支持 {module}:*
 * - on/off/onAny/offAny
 * - batch 期间缓存，结束后对连续同类 add/remove 聚合为 batchAdd/batchRemove
 * - 单个监听器抛错不会中断其他监听器
 */
export class EventBus {
  private readonly listeners = new Map<string, Map<string, EventHandler>>()
  private readonly anyListeners = new Map<string, EventHandler>()
  private readonly tokens = new Map<string, ListenerRecord>()
  private buffer: BufferedEvent[] = []
  private batchDepth = 0
  private tokenSeq = 0

  on(event: string, handler: EventHandler): string {
    if (typeof handler !== 'function') throw new TypeError('事件回调必须是函数')
    let map = this.listeners.get(event)
    if (!map) {
      map = new Map()
      this.listeners.set(event, map)
    }
    const token = this.nextToken()
    map.set(token, handler)
    this.tokens.set(token, { event, handler })
    return token
  }

  onAny(handler: EventHandler): string {
    if (typeof handler !== 'function') throw new TypeError('事件回调必须是函数')
    const token = this.nextToken()
    this.anyListeners.set(token, handler)
    this.tokens.set(token, { event: null, handler })
    return token
  }

  off(token: string): void {
    const record = this.tokens.get(token)
    if (!record) return
    this.tokens.delete(token)
    if (record.event === null) {
      this.anyListeners.delete(token)
    } else {
      const map = this.listeners.get(record.event)
      if (map) {
        map.delete(token)
        if (map.size === 0) this.listeners.delete(record.event)
      }
    }
  }

  emit(module: EventModule, action: string, data: Omit<EventPayload, 'module' | 'action' | 'timestamp'> = {}): void {
    const payload: EventPayload = { ...data, module, action, timestamp: Date.now() }
    const event = `${module}:${action}`
    if (this.batchDepth > 0) {
      this.buffer.push({ event, payload })
      return
    }
    this.dispatch(event, payload)
  }

  batch<T>(fn: () => T): T {
    if (typeof fn !== 'function') throw new TypeError('batch 参数必须是函数')
    this.batchDepth += 1
    try {
      return fn()
    } finally {
      this.batchDepth -= 1
      if (this.batchDepth === 0) this.flush()
    }
  }

  get isBatching(): boolean {
    return this.batchDepth > 0
  }

  /** 是否存在监听该事件的订阅者（含模块通配与 onAny），用于跳过高频空转事件 */
  hasListeners(module: EventModule, action: string): boolean {
    if (this.listeners.get(`${module}:${action}`)?.size) return true
    if (this.listeners.get(`${module}:*`)?.size) return true
    return this.anyListeners.size > 0 && !ANY_EXCLUDED_MODULES.has(module)
  }

  private flush(): void {
    const events = this.buffer
    this.buffer = []
    let index = 0
    while (index < events.length) {
      const current = events[index]!
      const payload = current.payload
      if (AGGREGATABLE_MODULES.has(payload.module) && AGGREGATABLE_ACTIONS.has(payload.action)) {
        const items: EventPayload[] = [payload]
        let next = index + 1
        while (next < events.length) {
          const candidate = events[next]!.payload
          if (candidate.module !== payload.module || candidate.action !== payload.action) break
          items.push(candidate)
          next += 1
        }
        index = next
        const action = payload.action === 'add' ? 'batchAdd' : 'batchRemove'
        const aggregated: EventPayload = {
          module: payload.module,
          action,
          items,
          timestamp: Date.now(),
        }
        this.dispatch(`${payload.module}:${action}`, aggregated)
      } else {
        index += 1
        this.dispatch(current.event, payload)
      }
    }
  }

  private dispatch(event: string, payload: EventPayload): void {
    const colon = event.indexOf(':')
    const module = (colon >= 0 ? event.slice(0, colon) : event) as EventModule

    const exact = this.listeners.get(event)
    if (exact) {
      for (const handler of [...exact.values()]) this.invoke(handler, payload, event)
    }
    const wildcard = this.listeners.get(`${payload.module}:*`)
    if (wildcard) {
      for (const handler of [...wildcard.values()]) this.invoke(handler, payload, `${payload.module}:*`)
    }
    if (!ANY_EXCLUDED_MODULES.has(module)) {
      for (const handler of [...this.anyListeners.values()]) this.invoke(handler, payload, 'onAny')
    }
  }

  private invoke(handler: EventHandler, payload: EventPayload, label: string): void {
    try {
      handler(payload)
    } catch (error) {
      console.error(`[xingshu-sdk] 事件监听器执行失败 (${label})`, error)
    }
  }

  private nextToken(): string {
    this.tokenSeq += 1
    return `evt-${this.tokenSeq}`
  }

  clear(): void {
    this.listeners.clear()
    this.anyListeners.clear()
    this.tokens.clear()
    this.buffer = []
    this.batchDepth = 0
  }
}
