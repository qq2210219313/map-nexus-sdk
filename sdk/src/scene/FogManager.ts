import type { EventHandler, FogInfo, FogSetOptions } from '../types/public'
import type { SceneContext } from './context'

const FOG_KEYS = [
  'enabled',
  'renderable',
  'density',
  'heightScalar',
  'heightFalloff',
  'maxHeight',
  'visualDensityScalar',
  'screenSpaceErrorFactor',
  'minimumBrightness',
] as const

/** 原生大气距离雾管理（地图级，不进内容同步） */
export class FogManager {
  private readonly ctx: SceneContext

  constructor(ctx: SceneContext) {
    this.ctx = ctx
  }

  set(options: FogSetOptions): void {
    this.ctx.assertAlive()
    const patch = normalizeFogSetOptions(options)
    const fog = this.ctx.viewer.scene.fog
    if (patch.enabled !== undefined) fog.enabled = patch.enabled
    if (patch.renderable !== undefined) fog.renderable = patch.renderable
    if (patch.density !== undefined) fog.density = patch.density
    if (patch.heightScalar !== undefined) fog.heightScalar = patch.heightScalar
    if (patch.heightFalloff !== undefined) fog.heightFalloff = patch.heightFalloff
    if (patch.maxHeight !== undefined) fog.maxHeight = patch.maxHeight
    if (patch.visualDensityScalar !== undefined) fog.visualDensityScalar = patch.visualDensityScalar
    if (patch.screenSpaceErrorFactor !== undefined) fog.screenSpaceErrorFactor = patch.screenSpaceErrorFactor
    if (patch.minimumBrightness !== undefined) fog.minimumBrightness = patch.minimumBrightness
    this.ctx.bus.emit('fog', 'change', { snapshot: this.get() })
  }

  /** 更新雾配置（与 set 相同，只修改传入字段） */
  update(patch: FogSetOptions): void {
    this.set(patch)
  }

  get(): FogInfo {
    this.ctx.assertAlive()
    const fog = this.ctx.viewer.scene.fog
    return {
      enabled: fog.enabled,
      renderable: fog.renderable,
      density: fog.density,
      heightScalar: fog.heightScalar,
      heightFalloff: fog.heightFalloff,
      maxHeight: fog.maxHeight,
      visualDensityScalar: fog.visualDensityScalar,
      screenSpaceErrorFactor: fog.screenSpaceErrorFactor,
      minimumBrightness: fog.minimumBrightness,
    }
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `fog:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }
}

/** 校验并归一化雾配置入口（仅保留显式提供的字段） */
export function normalizeFogSetOptions(options: unknown): FogSetOptions {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('fog 参数必须是对象')
  }
  const source = options as Record<string, unknown>
  const allowed = new Set<string>(FOG_KEYS)
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`fog 不支持字段 "${key}"`)
  }
  const result: FogSetOptions = {}
  assignBoolean(result, 'enabled', source.enabled, 'fog.enabled')
  assignBoolean(result, 'renderable', source.renderable, 'fog.renderable')
  assignNumber(result, 'density', source.density, 'fog.density', { min: 0 })
  assignNumber(result, 'heightScalar', source.heightScalar, 'fog.heightScalar', { min: 0 })
  assignNumber(result, 'heightFalloff', source.heightFalloff, 'fog.heightFalloff', { exclusiveMin: 0 })
  assignNumber(result, 'maxHeight', source.maxHeight, 'fog.maxHeight', { min: 0 })
  assignNumber(result, 'visualDensityScalar', source.visualDensityScalar, 'fog.visualDensityScalar', { min: 0 })
  assignNumber(result, 'screenSpaceErrorFactor', source.screenSpaceErrorFactor, 'fog.screenSpaceErrorFactor', { min: 0 })
  assignNumber(result, 'minimumBrightness', source.minimumBrightness, 'fog.minimumBrightness', { min: 0, max: 1 })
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
  options: { min?: number; max?: number; exclusiveMin?: number } = {},
): void {
  if (value === undefined) return
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${label} 必须是有限数字`)
  if (options.min !== undefined && value < options.min) throw new TypeError(`${label} 不能小于 ${options.min}`)
  if (options.exclusiveMin !== undefined && value <= options.exclusiveMin) {
    throw new TypeError(`${label} 必须大于 ${options.exclusiveMin}`)
  }
  if (options.max !== undefined && value > options.max) throw new TypeError(`${label} 不能大于 ${options.max}`)
  ;(target as Record<string, unknown>)[key] = value
}
