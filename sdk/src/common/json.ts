/** 可序列化 JSON 值校验与克隆。所有进入描述模型/事件 payload 的业务数据都必须通过这里。 */

export class SerializationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SerializationError'
  }
}

function isPlainObject(value: object): boolean {
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * 校验并深拷贝为纯 JSON 值：
 * - 允许 string / number(有限) / boolean / null / 数组 / 普通对象
 * - 拒绝 undefined、函数、symbol、bigint、NaN/Infinity、Date/Map/Set 等非纯对象
 * - 对象中值为 undefined 的键会被忽略（与 JSON.stringify 保持一致）
 * - 检测循环引用
 */
export function toJsonValue<T = unknown>(value: unknown, label = 'value', seen = new Set<object>()): T {
  if (value === null) return null as T
  const type = typeof value
  if (type === 'string' || type === 'boolean') return value as T
  if (type === 'number') {
    if (!Number.isFinite(value as number)) throw new SerializationError(`${label} 包含非有限数值（NaN/Infinity），无法序列化`)
    return value as T
  }
  if (type === 'undefined') throw new SerializationError(`${label} 不能是 undefined`)
  if (type === 'function' || type === 'symbol' || type === 'bigint') {
    throw new SerializationError(`${label} 包含不可序列化的 ${type} 值`)
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) throw new SerializationError(`${label} 存在循环引用`)
    seen.add(value)
    const result = value.map((item, index) => {
      if (item === undefined) throw new SerializationError(`${label}[${index}] 不能是 undefined`)
      return toJsonValue(item, `${label}[${index}]`, seen)
    })
    seen.delete(value)
    return result as T
  }
  if (typeof value === 'object') {
    if (!isPlainObject(value)) {
      throw new SerializationError(
        `${label} 必须是纯 JSON 对象（当前为 ${Object.prototype.toString.call(value)}），不能是 Cesium 对象/Date/Map/Set 等`,
      )
    }
    if (seen.has(value)) throw new SerializationError(`${label} 存在循环引用`)
    seen.add(value)
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item === undefined) continue
      result[key] = toJsonValue(item, `${label}.${key}`, seen)
    }
    seen.delete(value)
    return result as T
  }
  throw new SerializationError(`${label} 不是可序列化值`)
}

/** 深拷贝 JSON 数据；用于返回值与内部状态隔离 */
export function cloneJson<T>(value: T): T {
  if (value === undefined) return value
  return toJsonValue<T>(value, 'value')
}

/** 规范化 meta：undefined 视为未设置；其余必须是 JSON 值并克隆 */
export function normalizeMeta(meta: unknown, label = 'meta'): unknown {
  if (meta === undefined) return undefined
  return toJsonValue(meta, label)
}

/**
 * 校验对象允许的键并返回 JSON 克隆。
 * 未列出的键视为拼写错误直接报错，避免静默无效配置。
 */
export function normalizeObjectStyle(
  style: unknown,
  allowedKeys: readonly string[],
  typeName: string,
): Record<string, unknown> {
  if (style === undefined || style === null) return {}
  if (typeof style !== 'object' || Array.isArray(style)) {
    throw new TypeError(`${typeName} 的 style 必须是对象`)
  }
  const allowed = new Set(allowedKeys)
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(style as Record<string, unknown>)) {
    if (!allowed.has(key)) {
      throw new TypeError(`${typeName} 的 style 不支持字段 "${key}"`)
    }
    if (value === undefined) continue
    result[key] = toJsonValue(value, `${typeName}.style.${key}`)
  }
  return result
}
