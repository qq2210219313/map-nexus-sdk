import * as Cesium from 'cesium'
import type { EntityRegistry } from '../entity/EntityRegistry'
import type { JsonValue, TilesetFeaturePickResult } from '../types/public'
import { toCartesian3Like } from '../utils/coord'
import { pickWorldPosition } from './pickWorld'

export interface PickedTilesetFeature {
  tileset: Cesium.Cesium3DTileset
  featureId: number
  show?: boolean
  getPropertyIds(): string[]
  getProperty(name: string): unknown
}

/** 识别场景拾取结果中的 3D Tiles 内容要素（同时兼容点和向量瓦片要素） */
export function asPickedTilesetFeature(picked: unknown): PickedTilesetFeature | null {
  if (!picked || typeof picked !== 'object') return null
  const candidate = picked as Partial<PickedTilesetFeature>
  if (!(candidate.tileset instanceof Cesium.Cesium3DTileset)) return null
  if (typeof candidate.featureId !== 'number' || !Number.isFinite(candidate.featureId)) return null
  if (typeof candidate.getPropertyIds !== 'function' || typeof candidate.getProperty !== 'function') return null
  return candidate as PickedTilesetFeature
}

function toPickJsonValue(value: unknown, seen: Set<object>): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'bigint') return value.toString()
  if (value === undefined || typeof value === 'symbol' || typeof value === 'function') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString()
  if (ArrayBuffer.isView(value)) {
    const array = Array.from(value as unknown as ArrayLike<number | bigint>, (item) =>
      typeof item === 'bigint' ? item.toString() : Number.isFinite(item) ? item : null,
    )
    return array as JsonValue
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) return null
    seen.add(value)
    const result = value.map((item) => toPickJsonValue(item, seen))
    seen.delete(value)
    return result
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) return String(value)
    if (seen.has(value)) return null
    seen.add(value)
    const result: Record<string, JsonValue> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') continue
      result[key] = toPickJsonValue(item, seen)
    }
    seen.delete(value)
    return result
  }
  return String(value)
}

function readFeatureProperties(feature: PickedTilesetFeature): Record<string, JsonValue> {
  const properties: Record<string, JsonValue> = {}
  let ids: string[] = []
  try {
    ids = feature.getPropertyIds()
  } catch {
    return properties
  }
  for (const id of ids) {
    try {
      const value = feature.getProperty(id)
      if (value !== undefined) properties[id] = toPickJsonValue(value, new Set())
    } catch {
      // 单个属性读取失败不阻断其余要素属性
    }
  }
  return properties
}

/** 把原生 Cesium3DTileFeature 转成纯 JSON 的只读拾取快照 */
export function toTilesetFeaturePickResult(
  feature: PickedTilesetFeature,
  screen: { x: number; y: number },
  world: Cesium.Cartesian3,
  registry: EntityRegistry,
): TilesetFeaturePickResult | null {
  if (feature.show === false) return null
  const tilesetId = registry.findTilesetIdByRuntime(feature.tileset)
  if (!tilesetId) return null
  const info = registry.get(tilesetId)
  if (!info) return null
  // tileset.show 已合并图层显隐与对象自身显隐，是渲染层的最终开关。
  if (!feature.tileset.show) return null
  return {
    type: 'tileset:feature',
    id: `${tilesetId}:${feature.featureId}`,
    tilesetId,
    layerId: info.layerId,
    featureId: feature.featureId,
    properties: readFeatureProperties(feature),
    screen: { x: screen.x, y: screen.y },
    mouse: { x: screen.x, y: screen.y },
    world: toCartesian3Like(world),
  }
}

/** 对指定屏幕位置做 3D Tiles 要素 drillPick，按从前往后的命中顺序返回 */
export function pickTilesetFeatures(
  viewer: Cesium.Viewer,
  registry: EntityRegistry,
  screen: { x: number; y: number },
  limit: number,
  tilesetId?: string,
): TilesetFeaturePickResult[] {
  const windowPosition = new Cesium.Cartesian2(screen.x, screen.y)
  const picked = viewer.scene.drillPick(windowPosition, limit)
  const world = pickWorldPosition(viewer, windowPosition, picked) ?? new Cesium.Cartesian3()
  const result: TilesetFeaturePickResult[] = []
  const seen = new Set<object>()
  for (const item of picked) {
    const feature = asPickedTilesetFeature(item)
    if (!feature || seen.has(feature)) continue
    seen.add(feature)
    const converted = toTilesetFeaturePickResult(feature, screen, world, registry)
    if (!converted) continue
    if (tilesetId !== undefined && converted.tilesetId !== tilesetId) continue
    result.push(converted)
  }
  return result
}
