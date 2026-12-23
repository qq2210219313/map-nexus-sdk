import type * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type { EntityRegistry } from '../entity/EntityRegistry'
import { readTilesetPositiveInteger } from '../entity/tilesetRuntime'
import type { EventBus } from '../map/EventBus'
import { pickTilesetFeatures } from '../mouse/tilesetFeaturePick'
import type {
  EventHandler,
  JsonValue,
  TilesetAddOptions,
  TilesetClippingPlanes,
  TilesetCustomShader,
  TilesetFeaturePickResult,
  TilesetInfo,
  TilesetPickOptions,
  TilesetStyle,
  TilesetUpdateOptions,
} from '../types/public'

const ADD_KEYS = new Set([
  'url',
  'layerId',
  'id',
  'selfVisible',
  'meta',
  'tilesetOptions',
  'tileStyle',
  'customShader',
  'clippingPlanes',
])
const UPDATE_KEYS = new Set(['url', 'tilesetOptions', 'meta', 'tileStyle', 'customShader', 'clippingPlanes'])

/** 3D Tiles / 倾斜摄影管理：对象进注册表、绑定图层，可参与 onChange 同步 */
export class TilesetManager {
  constructor(
    private readonly registry: EntityRegistry,
    private readonly bus: EventBus,
    private readonly viewer: Cesium.Viewer,
    private readonly assertAlive: () => void,
  ) {}

  add(options: TilesetAddOptions): string {
    this.assertAlive()
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('tileset.add 参数必须是对象')
    }
    const source = options as unknown as Record<string, unknown>
    for (const key of Object.keys(source)) {
      if (!ADD_KEYS.has(key)) throw new TypeError(`tileset.add 不支持字段 "${key}"`)
    }
    if (typeof options.url !== 'string' || options.url.length === 0) {
      throw new TypeError('tileset.add 缺少 url')
    }
    const style: Record<string, unknown> = { url: options.url }
    if (options.tilesetOptions !== undefined) {
      style.options = toJsonValue(options.tilesetOptions, 'tilesetOptions')
    }
    addVisualFields(style, options)
    const createOptions: Record<string, unknown> = { style }
    if (options.id !== undefined) createOptions.id = options.id
    if (options.layerId !== undefined) createOptions.layerId = options.layerId
    if (options.selfVisible !== undefined) createOptions.selfVisible = options.selfVisible
    if (options.meta !== undefined) createOptions.meta = options.meta
    return this.registry.createObject('tileset:tileset', createOptions)
  }

  get(id: string): TilesetInfo | null {
    this.assertAlive()
    const info = this.registry.get(id)
    if (!info) return null
    if (!info.type.startsWith('tileset:')) return null
    return info as unknown as TilesetInfo
  }

  list(): TilesetInfo[] {
    this.assertAlive()
    return this.registry.listByModule('tileset') as unknown as TilesetInfo[]
  }

  remove(id: string): void {
    this.assertAlive()
    this.requireTileset(id)
    this.registry.remove(id)
  }

  /**
   * 更新源配置或运行时视觉配置。
   * url / tilesetOptions 变化时后台重新加载；tileStyle / customShader / clippingPlanes 原地更新。
   */
  update(id: string, patch: TilesetUpdateOptions): void {
    this.assertAlive()
    const info = this.requireTileset(id)
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new TypeError('tileset.update 参数必须是对象')
    }
    const source = patch as unknown as Record<string, unknown>
    for (const key of Object.keys(source)) {
      if (!UPDATE_KEYS.has(key)) throw new TypeError(`tileset.update 不支持字段 "${key}"`)
    }
    let url = info.style.url
    if (typeof url !== 'string') throw new Error(`tileset "${id}" 缺少 url`)
    if ('url' in patch) {
      if (typeof patch.url !== 'string' || patch.url.length === 0) {
        throw new TypeError('tileset.update.url 必须是非空字符串')
      }
      url = patch.url
    }
    let options: JsonValue | undefined = info.style.options
    if ('tilesetOptions' in patch) {
      options = patch.tilesetOptions === undefined ? undefined : toJsonValue(patch.tilesetOptions, 'tilesetOptions')
    }
    const style: Record<string, unknown> = { url }
    if (options !== undefined) style.options = options
    if (info.style.tileStyle !== undefined) style.tileStyle = info.style.tileStyle
    if (info.style.customShader !== undefined) style.customShader = info.style.customShader
    if (info.style.clippingPlanes !== undefined) style.clippingPlanes = info.style.clippingPlanes
    if ('tileStyle' in patch) {
      if (patch.tileStyle === null || patch.tileStyle === undefined) delete style.tileStyle
      else style.tileStyle = patch.tileStyle
    }
    if ('customShader' in patch) {
      if (patch.customShader === null || patch.customShader === undefined) delete style.customShader
      else style.customShader = patch.customShader
    }
    if ('clippingPlanes' in patch) {
      if (patch.clippingPlanes === null || patch.clippingPlanes === undefined) delete style.clippingPlanes
      else style.clippingPlanes = patch.clippingPlanes
    }
    const update: { style: Record<string, JsonValue>; meta?: JsonValue } = {
      style: style as Record<string, JsonValue>,
    }
    if ('meta' in patch) update.meta = patch.meta
    this.registry.update(id, update)
  }

  /** 设置 3D Tiles 声明式样式；传 null 清除。与 customShader 互斥 */
  setStyle(id: string, style: TilesetStyle | null): void {
    this.assertAlive()
    this.requireTileset(id)
    if (style !== null && (typeof style !== 'object' || Array.isArray(style))) {
      throw new TypeError('tileset.setStyle 的 style 必须是对象或 null')
    }
    this.update(id, { tileStyle: style })
  }

  getStyle(id: string): TilesetStyle | null {
    this.assertAlive()
    const info = this.get(id)
    if (!info) return null
    return info.style.tileStyle === undefined ? null : toJsonValue<TilesetStyle>(info.style.tileStyle, 'tileset.tileStyle')
  }

  /** 设置纯 JSON 的 CustomShader；传 null 清除。与 tileStyle 互斥 */
  setCustomShader(id: string, shader: TilesetCustomShader | null): void {
    this.assertAlive()
    this.requireTileset(id)
    if (shader !== null && (typeof shader !== 'object' || Array.isArray(shader))) {
      throw new TypeError('tileset.setCustomShader 的 shader 必须是对象或 null')
    }
    this.update(id, { customShader: shader })
  }

  getCustomShader(id: string): TilesetCustomShader | null {
    this.assertAlive()
    const info = this.get(id)
    if (!info) return null
    return info.style.customShader === undefined
      ? null
      : toJsonValue<TilesetCustomShader>(info.style.customShader, 'tileset.customShader')
  }

  /** 设置相对 tileset 局部坐标系的裁剪平面；传 null 清除 */
  setClippingPlanes(id: string, clippingPlanes: TilesetClippingPlanes | null): void {
    this.assertAlive()
    this.requireTileset(id)
    if (clippingPlanes !== null && (typeof clippingPlanes !== 'object' || Array.isArray(clippingPlanes))) {
      throw new TypeError('tileset.setClippingPlanes 的 clippingPlanes 必须是对象或 null')
    }
    this.update(id, { clippingPlanes })
  }

  getClippingPlanes(id: string): TilesetClippingPlanes | null {
    this.assertAlive()
    const info = this.get(id)
    if (!info) return null
    return info.style.clippingPlanes === undefined
      ? null
      : toJsonValue<TilesetClippingPlanes>(info.style.clippingPlanes, 'tileset.clippingPlanes')
  }

  /** 对屏幕位置做 3D Tiles 内容要素拾取；不包含 Entity / 数据源要素，统一拾取请用 mouseEvent.pick */
  pick(screen: { x: number; y: number }, options?: TilesetPickOptions): TilesetFeaturePickResult[] {
    this.assertAlive()
    if (!screen || typeof screen.x !== 'number' || typeof screen.y !== 'number') {
      throw new TypeError('tileset.pick 需要 { x, y } 屏幕坐标')
    }
    if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) {
      throw new TypeError('tileset.pick 的屏幕坐标必须是有限数字')
    }
    if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options))) {
      throw new TypeError('tileset.pick 的 options 必须是对象')
    }
    for (const key of Object.keys(options ?? {})) {
      if (key !== 'limit' && key !== 'tilesetId') throw new TypeError(`tileset.pick 不支持字段 "${key}"`)
    }
    let limit = 10
    if (options?.limit !== undefined) limit = readTilesetPositiveInteger(options.limit, 'tileset.pick.limit')
    let tilesetId: string | undefined
    if (options?.tilesetId !== undefined) {
      if (typeof options.tilesetId !== 'string' || options.tilesetId.length === 0) {
        throw new TypeError('tileset.pick.tilesetId 必须是非空字符串')
      }
      this.requireTileset(options.tilesetId)
      tilesetId = options.tilesetId
    }
    return pickTilesetFeatures(this.viewer, this.registry, screen, limit, tilesetId)
  }

  setSelfVisible(id: string, visible: boolean): void {
    this.assertAlive()
    this.requireTileset(id)
    this.registry.setSelfVisible(id, visible)
  }

  changeLayer(id: string, targetLayerId: string): void {
    this.assertAlive()
    this.requireTileset(id)
    this.registry.changeLayer(id, targetLayerId)
  }

  on(action: string, handler: EventHandler): string {
    this.assertAlive()
    return this.bus.on(action.includes(':') ? action : `tileset:${action}`, handler)
  }

  off(token: string): void {
    this.bus.off(token)
  }

  private requireTileset(id: string): TilesetInfo {
    const info = this.registry.get(id)
    if (!info) throw new Error(`对象 "${id}" 不存在`)
    if (!info.type.startsWith('tileset:')) throw new Error(`对象 "${id}" 不是 tileset 类型`)
    return info as unknown as TilesetInfo
  }
}

function addVisualFields(target: Record<string, unknown>, options: TilesetAddOptions): void {
  if (options.tileStyle !== undefined && options.tileStyle !== null) target.tileStyle = options.tileStyle
  if (options.customShader !== undefined && options.customShader !== null) target.customShader = options.customShader
  if (options.clippingPlanes !== undefined && options.clippingPlanes !== null) target.clippingPlanes = options.clippingPlanes
}
