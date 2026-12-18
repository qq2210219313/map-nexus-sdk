/** 实例内 id 生成：带 clientId 前缀，避免多端场景同步时自动生成 id 冲突 */

export function createDefaultClientId(): string {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  let random: string
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(4)
    cryptoObj.getRandomValues(bytes)
    random = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  } else {
    random = Math.floor(Math.random() * 0xffffffff)
      .toString(16)
      .padStart(8, '0')
  }
  return `c${random}`
}

export function normalizeClientId(input: string | undefined): string {
  if (input === undefined) return createDefaultClientId()
  if (typeof input !== 'string') throw new TypeError('clientId 必须是字符串')
  const trimmed = input.trim()
  if (!trimmed) throw new Error('clientId 不能为空字符串')
  if (/\s/.test(trimmed)) throw new Error('clientId 不能包含空白字符')
  return trimmed
}

export class IdGenerator {
  private readonly counters = new Map<string, number>()

  constructor(private readonly clientId: string) {}

  next(kind: string): string {
    const current = this.counters.get(kind) ?? 0
    const next = current + 1
    this.counters.set(kind, next)
    return `${this.clientId}-${kind}-${next}`
  }
}
