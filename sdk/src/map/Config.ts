import type { MapConfig } from '../types/public'

export const DEFAULT_CONFIG: Readonly<MapConfig> = Object.freeze({
  maxEntitiesPerLayer: 100_000,
  maxLayers: 100,
  visibilitySwitchThresholdMs: 0,
  cameraChangeThrottleMs: 0,
  clockChangeThrottleMs: 0,
})

export function validateConfig(patch: Partial<MapConfig>, base: MapConfig): MapConfig {
  const result: MapConfig = { ...base }
  for (const key of Object.keys(patch) as Array<keyof MapConfig>) {
    const value = patch[key]
    if (value === undefined) continue
    if (!(key in DEFAULT_CONFIG)) {
      throw new TypeError(`未知配置项: ${String(key)}`)
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new TypeError(`配置项 ${String(key)} 必须是非负有限数字`)
    }
    result[key] = value
  }
  if (!Number.isInteger(result.maxEntitiesPerLayer) || result.maxEntitiesPerLayer < 1) {
    throw new TypeError('maxEntitiesPerLayer 必须是正整数')
  }
  if (!Number.isInteger(result.maxLayers) || result.maxLayers < 1) {
    throw new TypeError('maxLayers 必须是正整数')
  }
  return result
}

/** 实例内配置中心 */
export class Config {
  private values: MapConfig

  constructor(initial?: Partial<MapConfig>) {
    this.values = validateConfig(initial ?? {}, { ...DEFAULT_CONFIG })
  }

  get<K extends keyof MapConfig>(key: K): MapConfig[K] {
    return this.values[key]
  }

  set(patch: Partial<MapConfig>): void {
    this.values = validateConfig(patch, this.values)
  }

  snapshot(): MapConfig {
    return { ...this.values }
  }
}
