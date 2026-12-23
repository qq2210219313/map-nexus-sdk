import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type {
  EventHandler,
  PositionInput,
  TerrainSampleOptions,
  TerrainSetOptions,
} from '../types/public'
import { normalizePosition } from '../utils/coord'
import type { SceneContext } from './context'

/** update 时只有这些字段变化才重建地形 Provider，其余是场景地形显示参数 */
const TERRAIN_PROVIDER_KEYS = new Set([
  'type',
  'url',
  'assetId',
  'accessToken',
  'token',
  'requestVertexNormals',
  'requestWaterMask',
  'requestMetadata',
])

/** 地形管理（地图级，不进内容同步） */
export class TerrainManager {
  private readonly ctx: SceneContext
  private current: TerrainSetOptions | null = null
  private requestId = 0

  constructor(ctx: SceneContext) {
    this.ctx = ctx
  }

  async set(options: TerrainSetOptions): Promise<void> {
    this.ctx.assertAlive()
    const normalized = normalizeTerrainOptions(options)
    const requestId = ++this.requestId
    let provider: Cesium.TerrainProvider
    if (normalized.type === 'ellipsoid') {
      provider = new Cesium.EllipsoidTerrainProvider()
    } else if (normalized.type === 'ion') {
      if (normalized.accessToken !== undefined) {
        Cesium.Ion.defaultAccessToken = normalized.accessToken
      }
      provider = await Cesium.CesiumTerrainProvider.fromIonAssetId(normalized.assetId as number, {
        requestVertexNormals: normalized.requestVertexNormals,
        requestWaterMask: normalized.requestWaterMask,
        requestMetadata: normalized.requestMetadata,
      })
      if (requestId !== this.requestId) return
    } else if (normalized.type === 'arcgis') {
      if (!normalized.url) throw new TypeError('terrain.type=arcgis 时必须提供 url')
      provider = await Cesium.ArcGISTiledElevationTerrainProvider.fromUrl(normalized.url, {
        token: normalized.token,
      })
      if (requestId !== this.requestId) return
    } else if (normalized.type === '3dtiles') {
      if (normalized.accessToken !== undefined) {
        Cesium.Ion.defaultAccessToken = normalized.accessToken
      }
      if (normalized.assetId !== undefined) {
        provider = (await Cesium.Cesium3DTilesTerrainProvider.fromIonAssetId(normalized.assetId, {
          requestVertexNormals: normalized.requestVertexNormals,
          requestWaterMask: normalized.requestWaterMask,
        })) as unknown as Cesium.TerrainProvider
      } else {
        provider = (await Cesium.Cesium3DTilesTerrainProvider.fromUrl(normalized.url as string, {
          requestVertexNormals: normalized.requestVertexNormals,
          requestWaterMask: normalized.requestWaterMask,
        })) as unknown as Cesium.TerrainProvider
      }
      if (requestId !== this.requestId) return
    } else {
      if (!normalized.url) throw new TypeError('terrain.type=url 时必须提供 url')
      provider = await Cesium.CesiumTerrainProvider.fromUrl(normalized.url, {
        requestVertexNormals: normalized.requestVertexNormals,
        requestWaterMask: normalized.requestWaterMask,
        requestMetadata: normalized.requestMetadata,
      })
      if (requestId !== this.requestId) return // 已有更新的地形设置请求
    }
    if (this.ctx.viewer.isDestroyed()) return
    this.ctx.viewer.scene.terrainProvider = provider
    this.applyGlobeOptions(normalized)
    this.current = normalized
    this.ctx.bus.emit('terrain', 'change', { snapshot: this.cloneCurrent() })
  }

  get(): TerrainSetOptions | null {
    this.ctx.assertAlive()
    return this.current ? toJsonValue<TerrainSetOptions>(this.current, 'terrain options') : null
  }

  async update(patch: Partial<TerrainSetOptions>): Promise<void> {
    this.ctx.assertAlive()
    if (!this.current) throw new Error('尚未设置地形，请先调用 terrain.set')
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new TypeError('terrain update 参数必须是对象')
    }
    const merged = normalizeTerrainOptions({ ...this.current, ...patch })
    const providerChanged = Object.keys(patch).some((key) => TERRAIN_PROVIDER_KEYS.has(key))
    if (providerChanged) {
      await this.set(merged)
      return
    }
    if (this.ctx.viewer.isDestroyed()) return
    this.applyGlobeOptions(merged)
    this.current = merged
    this.ctx.bus.emit('terrain', 'change', { snapshot: this.cloneCurrent() })
  }

  /**
   * 采样单点高程（米）：不传 level 时取该地形最详细层级；ellipsoid 返回 0。
   * 该点没有可用地形数据时返回 null。
   */
  async sampleHeight(position: PositionInput, options?: TerrainSampleOptions): Promise<number | null> {
    const heights = await this.sampleHeights([position], options)
    return heights[0] ?? null
  }

  /** 批量采样高程（米），返回数组顺序与入参一致；无可用数据的点为 null */
  async sampleHeights(
    positions: PositionInput[],
    options?: TerrainSampleOptions,
  ): Promise<Array<number | null>> {
    this.ctx.assertAlive()
    if (!Array.isArray(positions) || positions.length === 0) {
      throw new TypeError('terrain.sampleHeights 的 positions 必须是非空坐标数组')
    }
    if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options))) {
      throw new TypeError('terrain sample options 必须是对象')
    }
    if (options !== undefined) {
      for (const key of Object.keys(options)) {
        if (key !== 'level') throw new TypeError(`terrain sample options 不支持字段 "${key}"`)
      }
    }
    const normalized = positions.map((position, index) => normalizePosition(position, `positions[${index}]`))
    const level = options?.level
    if (level !== undefined && (typeof level !== 'number' || !Number.isInteger(level) || level < 0)) {
      throw new TypeError('terrain sample level 必须是非负整数')
    }
    const provider = this.ctx.viewer.scene.terrainProvider
    if (provider instanceof Cesium.EllipsoidTerrainProvider) {
      return normalized.map(() => 0)
    }
    if (level === undefined && (provider as unknown as { availability?: unknown }).availability === undefined) {
      throw new Error(
        '当前地形 Provider 不支持最详细层级采样（缺少 availability），请显式传入 level，或通过 getViewer() 使用 scene.globe.getHeight',
      )
    }
    const cartographics = normalized.map((item) => Cesium.Cartographic.fromDegrees(item.lng, item.lat))
    try {
      if (level === undefined) {
        await Cesium.sampleTerrainMostDetailed(provider, cartographics)
      } else {
        await Cesium.sampleTerrain(provider, level, cartographics)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`地形高程采样失败：${message}`)
    }
    this.ctx.assertAlive()
    return cartographics.map((item) =>
      typeof item.height === 'number' && Number.isFinite(item.height) ? item.height : null,
    )
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `terrain:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  /** 套用场景地形参数；未传字段按 set 的整体替换语义回落到 Cesium 默认值 */
  private applyGlobeOptions(options: TerrainSetOptions): void {
    const scene = this.ctx.viewer.scene
    const globe = scene.globe
    scene.verticalExaggeration = options.terrainExaggeration ?? 1
    scene.verticalExaggerationRelativeHeight = options.terrainExaggerationRelativeHeight ?? 0
    globe.depthTestAgainstTerrain = options.depthTestAgainstTerrain ?? false
  }

  private cloneCurrent(): TerrainSetOptions | null {
    return this.current ? toJsonValue<TerrainSetOptions>(this.current, 'terrain options') : null
  }
}

function normalizeTerrainOptions(options: unknown): TerrainSetOptions {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('terrain 参数必须是对象')
  }
  const source = options as Record<string, unknown>
  if (
    source.type !== 'url' &&
    source.type !== 'ellipsoid' &&
    source.type !== 'ion' &&
    source.type !== 'arcgis' &&
    source.type !== '3dtiles'
  ) {
    throw new TypeError('terrain.type 必须是 url/ellipsoid/ion/arcgis/3dtiles')
  }
  const allowed = new Set([
    'type',
    'url',
    'assetId',
    'accessToken',
    'token',
    'requestVertexNormals',
    'requestWaterMask',
    'requestMetadata',
    'terrainExaggeration',
    'terrainExaggerationRelativeHeight',
    'depthTestAgainstTerrain',
  ])
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`terrain 不支持字段 "${key}"`)
  }
  for (const key of ['requestVertexNormals', 'requestWaterMask', 'requestMetadata', 'depthTestAgainstTerrain']) {
    if (source[key] !== undefined && typeof source[key] !== 'boolean') {
      throw new TypeError(`terrain.${key} 必须是布尔值`)
    }
  }
  for (const key of ['terrainExaggeration', 'terrainExaggerationRelativeHeight']) {
    if (source[key] !== undefined && (typeof source[key] !== 'number' || !Number.isFinite(source[key]))) {
      throw new TypeError(`terrain.${key} 必须是有限数字`)
    }
  }
  if (source.type === 'ion') {
    if (typeof source.assetId !== 'number' || !Number.isInteger(source.assetId) || source.assetId <= 0) {
      throw new TypeError('terrain.type=ion 时必须提供正整数 assetId')
    }
    if (source.accessToken !== undefined && (typeof source.accessToken !== 'string' || source.accessToken.length === 0)) {
      throw new TypeError('terrain.accessToken 必须是非空字符串')
    }
  }
  if (source.type === 'arcgis') {
    if (typeof source.url !== 'string' || source.url.length === 0) {
      throw new TypeError('terrain.type=arcgis 时必须提供 url')
    }
    if (source.token !== undefined && typeof source.token !== 'string') {
      throw new TypeError('terrain.token 必须是字符串')
    }
  }
  if (source.type === '3dtiles') {
    const hasUrl = typeof source.url === 'string' && source.url.length > 0
    const hasAssetId =
      typeof source.assetId === 'number' && Number.isInteger(source.assetId) && source.assetId > 0
    if (!hasUrl && !hasAssetId) {
      throw new TypeError('terrain.type=3dtiles 时必须提供 url 或正整数 assetId')
    }
    if (source.url !== undefined && (typeof source.url !== 'string' || source.url.length === 0)) {
      throw new TypeError('terrain.url 必须是非空字符串')
    }
    if (
      source.assetId !== undefined &&
      (typeof source.assetId !== 'number' || !Number.isInteger(source.assetId) || source.assetId <= 0)
    ) {
      throw new TypeError('terrain.assetId 必须是正整数')
    }
    if (source.accessToken !== undefined && (typeof source.accessToken !== 'string' || source.accessToken.length === 0)) {
      throw new TypeError('terrain.accessToken 必须是非空字符串')
    }
  }
  if (source.type === 'url' && (typeof source.url !== 'string' || source.url.length === 0)) {
    throw new TypeError('terrain.type=url 时必须提供 url')
  }
  return toJsonValue<TerrainSetOptions>(source, 'terrain options')
}
