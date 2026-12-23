import type { EventHandler, ShadowInfo, ShadowSetOptions } from '../types/public'
import type { SceneContext } from './context'

const SHADOW_KEYS = [
  'enabled',
  'darkness',
  'size',
  'softShadows',
  'normalOffset',
  'fadingEnabled',
  'maximumDistance',
] as const

/**
 * 场景级阴影地图管理（地图级，不进内容同步）。
 * 只配置 scene.shadowMap，不自动修改各类内容对象的阴影模式；
 * Cesium 默认下 3D Tiles 与 Model 参与投影，Globe 仅接收，Entity 几何体和普通 Primitive 默认不投影。
 */
export class ShadowManager {
  private readonly ctx: SceneContext

  constructor(ctx: SceneContext) {
    this.ctx = ctx
  }

  set(options: ShadowSetOptions): void {
    this.ctx.assertAlive()
    const patch = normalizeShadowSetOptions(options)
    const shadowMap = this.ctx.viewer.scene.shadowMap
    if (patch.enabled !== undefined) shadowMap.enabled = patch.enabled
    if (patch.darkness !== undefined) shadowMap.darkness = patch.darkness
    if (patch.size !== undefined) shadowMap.size = patch.size
    if (patch.softShadows !== undefined) shadowMap.softShadows = patch.softShadows
    if (patch.normalOffset !== undefined) shadowMap.normalOffset = patch.normalOffset
    if (patch.fadingEnabled !== undefined) shadowMap.fadingEnabled = patch.fadingEnabled
    if (patch.maximumDistance !== undefined) shadowMap.maximumDistance = patch.maximumDistance
    this.ctx.bus.emit('shadow', 'change', { snapshot: this.get() })
  }

  /** 更新阴影配置（与 set 相同，只修改传入字段） */
  update(patch: ShadowSetOptions): void {
    this.set(patch)
  }

  get(): ShadowInfo {
    this.ctx.assertAlive()
    const shadowMap = this.ctx.viewer.scene.shadowMap
    return {
      enabled: shadowMap.enabled,
      darkness: shadowMap.darkness,
      size: shadowMap.size,
      softShadows: shadowMap.softShadows,
      normalOffset: shadowMap.normalOffset,
      fadingEnabled: shadowMap.fadingEnabled,
      maximumDistance: shadowMap.maximumDistance,
    }
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `shadow:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }
}

/** 校验并归一化场景阴影配置入口（仅保留显式提供的字段） */
export function normalizeShadowSetOptions(options: unknown): ShadowSetOptions {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('shadow 参数必须是对象')
  }
  const source = options as Record<string, unknown>
  const allowed = new Set<string>(SHADOW_KEYS)
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`shadow 不支持字段 "${key}"`)
  }
  const result: ShadowSetOptions = {}
  assignBoolean(result, 'enabled', source.enabled, 'shadow.enabled')
  assignNumber(result, 'darkness', source.darkness, 'shadow.darkness', { min: 0, max: 1 })
  assignNumber(result, 'size', source.size, 'shadow.size', { integer: true, min: 1 })
  assignBoolean(result, 'softShadows', source.softShadows, 'shadow.softShadows')
  assignBoolean(result, 'normalOffset', source.normalOffset, 'shadow.normalOffset')
  assignBoolean(result, 'fadingEnabled', source.fadingEnabled, 'shadow.fadingEnabled')
  assignNumber(result, 'maximumDistance', source.maximumDistance, 'shadow.maximumDistance', { exclusiveMin: 0 })
  return result
}

function assignBoolean<T extends object>(target: T, key: keyof T & string, value: unknown, label: string): void {
  if (value === undefined) return
  if (typeof value !== 'boolean') throw new TypeError(`${label} 必须是布尔值`)
  ;(target as Record<string, unknown>)[key] = value
}

function assignNumber<T extends object>(
  target: T,
  key: keyof T & string,
  value: unknown,
  label: string,
  options: { min?: number; max?: number; exclusiveMin?: number; integer?: boolean } = {},
): void {
  if (value === undefined) return
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${label} 必须是有限数字`)
  if (options.integer && !Number.isInteger(value)) throw new TypeError(`${label} 必须是整数`)
  if (options.min !== undefined && value < options.min) throw new TypeError(`${label} 不能小于 ${options.min}`)
  if (options.exclusiveMin !== undefined && value <= options.exclusiveMin) {
    throw new TypeError(`${label} 必须大于 ${options.exclusiveMin}`)
  }
  if (options.max !== undefined && value > options.max) throw new TypeError(`${label} 不能大于 ${options.max}`)
  ;(target as Record<string, unknown>)[key] = value
}
