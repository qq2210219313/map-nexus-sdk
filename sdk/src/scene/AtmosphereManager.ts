import * as Cesium from 'cesium'
import type {
  AtmosphereContentInfo,
  AtmosphereContentOptions,
  AtmosphereDynamicLighting,
  AtmosphereGroundInfo,
  AtmosphereGroundOptions,
  AtmosphereInfo,
  AtmosphereSetOptions,
  AtmosphereSkyInfo,
  AtmosphereSkyOptions,
  EventHandler,
} from '../types/public'
import type { SceneContext } from './context'

const SKY_KEYS = ['show', 'perFragment', 'lightIntensity', 'hueShift', 'saturationShift', 'brightnessShift'] as const
const GROUND_KEYS = ['lightIntensity', 'hueShift', 'saturationShift', 'brightnessShift'] as const
const CONTENT_KEYS = [...GROUND_KEYS, 'dynamicLighting'] as const
const TOP_KEYS = ['sky', 'ground', 'content'] as const
const DYNAMIC_LIGHTING_VALUES: readonly AtmosphereDynamicLighting[] = ['none', 'scene', 'sun']

/**
 * 大气管理（地图级，不进内容同步）。
 * sky / ground / content 分别映射 scene.skyAtmosphere、globe.atmosphere*、scene.atmosphere，
 * 三组互不混写；ground 的显示开关仍由 map.lighting.showGroundAtmosphere 管理。
 */
export class AtmosphereManager {
  private readonly ctx: SceneContext

  constructor(ctx: SceneContext) {
    this.ctx = ctx
  }

  set(options: AtmosphereSetOptions): void {
    this.ctx.assertAlive()
    const patch = normalizeAtmosphereSetOptions(options)
    const before = this.readInfo()
    try {
      this.applyPatch(patch)
    } catch (error) {
      try {
        this.applyInfo(before)
      } catch {
        // 保留原始异常；恢复失败不应覆盖更有价值的设置错误。
      }
      throw error
    }
    this.ctx.bus.emit('atmosphere', 'change', { snapshot: this.get() })
  }

  /** 更新大气配置（与 set 相同，只修改传入的组和字段） */
  update(patch: AtmosphereSetOptions): void {
    this.set(patch)
  }

  get(): AtmosphereInfo {
    this.ctx.assertAlive()
    return this.readInfo()
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `atmosphere:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  private readInfo(): AtmosphereInfo {
    const scene = this.ctx.viewer.scene
    const skyAtmosphere = scene.skyAtmosphere
    const globe = scene.globe
    const atmosphere = scene.atmosphere
    // Viewer 可以用 skyAtmosphere:false 创建，此时 scene.skyAtmosphere 为 undefined。
    // 把缺失视为“天空组关闭”，其余字段回显 Cesium SkyAtmosphere 的默认值，避免 get 必须抛错。
    const sky: AtmosphereSkyInfo = skyAtmosphere
      ? {
          show: skyAtmosphere.show,
          perFragment: skyAtmosphere.perFragmentAtmosphere,
          lightIntensity: skyAtmosphere.atmosphereLightIntensity,
          hueShift: skyAtmosphere.hueShift,
          saturationShift: skyAtmosphere.saturationShift,
          brightnessShift: skyAtmosphere.brightnessShift,
        }
      : {
          show: false,
          perFragment: false,
          lightIntensity: 50,
          hueShift: 0,
          saturationShift: 0,
          brightnessShift: 0,
        }
    const ground: AtmosphereGroundInfo = {
      lightIntensity: globe.atmosphereLightIntensity,
      hueShift: globe.atmosphereHueShift,
      saturationShift: globe.atmosphereSaturationShift,
      brightnessShift: globe.atmosphereBrightnessShift,
    }
    const content: AtmosphereContentInfo = {
      lightIntensity: atmosphere.lightIntensity,
      hueShift: atmosphere.hueShift,
      saturationShift: atmosphere.saturationShift,
      brightnessShift: atmosphere.brightnessShift,
      dynamicLighting: fromCesiumDynamicLighting(atmosphere.dynamicLighting),
    }
    return { sky, ground, content }
  }

  private applyPatch(patch: AtmosphereSetOptions): void {
    const scene = this.ctx.viewer.scene
    if (patch.sky) {
      let sky = scene.skyAtmosphere
      if (!sky) {
        // 按需创建时默认先保持关闭，只有显式传 show 才决定是否显示，避免仅调光强时意外打开天空。
        sky = new Cesium.SkyAtmosphere()
        sky.show = false
        scene.skyAtmosphere = sky
      }
      if (patch.sky.show !== undefined) sky.show = patch.sky.show
      if (patch.sky.perFragment !== undefined) sky.perFragmentAtmosphere = patch.sky.perFragment
      if (patch.sky.lightIntensity !== undefined) sky.atmosphereLightIntensity = patch.sky.lightIntensity
      if (patch.sky.hueShift !== undefined) sky.hueShift = patch.sky.hueShift
      if (patch.sky.saturationShift !== undefined) sky.saturationShift = patch.sky.saturationShift
      if (patch.sky.brightnessShift !== undefined) sky.brightnessShift = patch.sky.brightnessShift
    }
    if (patch.ground) {
      const globe = scene.globe
      if (patch.ground.lightIntensity !== undefined) globe.atmosphereLightIntensity = patch.ground.lightIntensity
      if (patch.ground.hueShift !== undefined) globe.atmosphereHueShift = patch.ground.hueShift
      if (patch.ground.saturationShift !== undefined) {
        globe.atmosphereSaturationShift = patch.ground.saturationShift
      }
      if (patch.ground.brightnessShift !== undefined) {
        globe.atmosphereBrightnessShift = patch.ground.brightnessShift
      }
    }
    if (patch.content) {
      const atmosphere = scene.atmosphere
      if (patch.content.lightIntensity !== undefined) atmosphere.lightIntensity = patch.content.lightIntensity
      if (patch.content.hueShift !== undefined) atmosphere.hueShift = patch.content.hueShift
      if (patch.content.saturationShift !== undefined) atmosphere.saturationShift = patch.content.saturationShift
      if (patch.content.brightnessShift !== undefined) atmosphere.brightnessShift = patch.content.brightnessShift
      if (patch.content.dynamicLighting !== undefined) {
        atmosphere.dynamicLighting = toCesiumDynamicLighting(patch.content.dynamicLighting)
      }
    }
  }

  private applyInfo(info: AtmosphereInfo): void {
    const scene = this.ctx.viewer.scene
    const sky = scene.skyAtmosphere
    if (sky) {
      sky.show = info.sky.show
      sky.perFragmentAtmosphere = info.sky.perFragment
      sky.atmosphereLightIntensity = info.sky.lightIntensity
      sky.hueShift = info.sky.hueShift
      sky.saturationShift = info.sky.saturationShift
      sky.brightnessShift = info.sky.brightnessShift
    }

    const globe = scene.globe
    globe.atmosphereLightIntensity = info.ground.lightIntensity
    globe.atmosphereHueShift = info.ground.hueShift
    globe.atmosphereSaturationShift = info.ground.saturationShift
    globe.atmosphereBrightnessShift = info.ground.brightnessShift

    const atmosphere = scene.atmosphere
    atmosphere.lightIntensity = info.content.lightIntensity
    atmosphere.hueShift = info.content.hueShift
    atmosphere.saturationShift = info.content.saturationShift
    atmosphere.brightnessShift = info.content.brightnessShift
    atmosphere.dynamicLighting = toCesiumDynamicLighting(info.content.dynamicLighting)
  }
}

function toCesiumDynamicLighting(value: AtmosphereDynamicLighting): Cesium.DynamicAtmosphereLightingType {
  switch (value) {
    case 'scene':
      return Cesium.DynamicAtmosphereLightingType.SCENE_LIGHT
    case 'sun':
      return Cesium.DynamicAtmosphereLightingType.SUNLIGHT
    default:
      return Cesium.DynamicAtmosphereLightingType.NONE
  }
}

function fromCesiumDynamicLighting(value: Cesium.DynamicAtmosphereLightingType): AtmosphereDynamicLighting {
  switch (value) {
    case Cesium.DynamicAtmosphereLightingType.SCENE_LIGHT:
      return 'scene'
    case Cesium.DynamicAtmosphereLightingType.SUNLIGHT:
      return 'sun'
    default:
      return 'none'
  }
}

/** 校验并归一化大气设置入口（仅保留显式提供的字段；不访问 Cesium） */
export function normalizeAtmosphereSetOptions(options: unknown): AtmosphereSetOptions {
  const source = asRecord(options, 'atmosphere 参数')
  assertAllowed(source, TOP_KEYS, 'atmosphere')
  const result: AtmosphereSetOptions = {}
  if (source.sky !== undefined) result.sky = normalizeSky(source.sky)
  if (source.ground !== undefined) result.ground = normalizeGround(source.ground)
  if (source.content !== undefined) result.content = normalizeContent(source.content)
  return result
}

function normalizeSky(value: unknown): AtmosphereSkyOptions {
  const source = asRecord(value, 'atmosphere.sky')
  assertAllowed(source, SKY_KEYS, 'atmosphere.sky')
  const result: AtmosphereSkyOptions = {}
  assignBoolean(result, 'show', source.show, 'atmosphere.sky.show')
  assignBoolean(result, 'perFragment', source.perFragment, 'atmosphere.sky.perFragment')
  assignNumber(result, 'lightIntensity', source.lightIntensity, 'atmosphere.sky.lightIntensity', { min: 0 })
  assignNumber(result, 'hueShift', source.hueShift, 'atmosphere.sky.hueShift')
  assignNumber(result, 'saturationShift', source.saturationShift, 'atmosphere.sky.saturationShift')
  assignNumber(result, 'brightnessShift', source.brightnessShift, 'atmosphere.sky.brightnessShift')
  return result
}

function normalizeGround(value: unknown): AtmosphereGroundOptions {
  const source = asRecord(value, 'atmosphere.ground')
  assertAllowed(source, GROUND_KEYS, 'atmosphere.ground')
  const result: AtmosphereGroundOptions = {}
  assignNumber(result, 'lightIntensity', source.lightIntensity, 'atmosphere.ground.lightIntensity', { min: 0 })
  assignNumber(result, 'hueShift', source.hueShift, 'atmosphere.ground.hueShift')
  assignNumber(result, 'saturationShift', source.saturationShift, 'atmosphere.ground.saturationShift')
  assignNumber(result, 'brightnessShift', source.brightnessShift, 'atmosphere.ground.brightnessShift')
  return result
}

function normalizeContent(value: unknown): AtmosphereContentOptions {
  const source = asRecord(value, 'atmosphere.content')
  assertAllowed(source, CONTENT_KEYS, 'atmosphere.content')
  const result: AtmosphereContentOptions = {}
  assignNumber(result, 'lightIntensity', source.lightIntensity, 'atmosphere.content.lightIntensity', { min: 0 })
  assignNumber(result, 'hueShift', source.hueShift, 'atmosphere.content.hueShift')
  assignNumber(result, 'saturationShift', source.saturationShift, 'atmosphere.content.saturationShift')
  assignNumber(result, 'brightnessShift', source.brightnessShift, 'atmosphere.content.brightnessShift')
  if (source.dynamicLighting !== undefined) {
    if (!DYNAMIC_LIGHTING_VALUES.includes(source.dynamicLighting as AtmosphereDynamicLighting)) {
      throw new TypeError('atmosphere.content.dynamicLighting 必须是 none、scene 或 sun')
    }
    result.dynamicLighting = source.dynamicLighting as AtmosphereDynamicLighting
  }
  return result
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label}必须是对象`)
  }
  return value as Record<string, unknown>
}

function assertAllowed(source: Record<string, unknown>, allowed: readonly string[], label: string): void {
  const allowedSet = new Set(allowed)
  for (const key of Object.keys(source)) {
    if (!allowedSet.has(key)) throw new TypeError(`${label} 不支持字段 "${key}"`)
  }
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
  options: { min?: number } = {},
): void {
  if (value === undefined) return
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${label} 必须是有限数字`)
  if (options.min !== undefined && value < options.min) throw new TypeError(`${label} 不能小于 ${options.min}`)
  ;(target as Record<string, unknown>)[key] = value
}
