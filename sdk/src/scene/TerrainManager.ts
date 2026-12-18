import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type { EventHandler, TerrainSetOptions } from '../types/public'
import type { SceneContext } from './context'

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
      })
      if (requestId !== this.requestId) return
    } else if (normalized.type === 'arcgis') {
      if (!normalized.url) throw new TypeError('terrain.type=arcgis 时必须提供 url')
      provider = await Cesium.ArcGISTiledElevationTerrainProvider.fromUrl(normalized.url, {
        token: normalized.token,
      })
      if (requestId !== this.requestId) return
    } else {
      if (!normalized.url) throw new TypeError('terrain.type=url 时必须提供 url')
      provider = await Cesium.CesiumTerrainProvider.fromUrl(normalized.url, {
        requestVertexNormals: normalized.requestVertexNormals,
        requestWaterMask: normalized.requestWaterMask,
      })
      if (requestId !== this.requestId) return // 已有更新的地形设置请求
    }
    if (!this.ctx.viewer.isDestroyed()) {
      this.ctx.viewer.scene.terrainProvider = provider
    }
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
    await this.set({ ...this.current, ...patch })
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `terrain:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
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
    source.type !== 'arcgis'
  ) {
    throw new TypeError('terrain.type 必须是 url/ellipsoid/ion/arcgis')
  }
  const allowed = new Set([
    'type',
    'url',
    'assetId',
    'accessToken',
    'token',
    'requestVertexNormals',
    'requestWaterMask',
  ])
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`terrain 不支持字段 "${key}"`)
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
  return toJsonValue<TerrainSetOptions>(source, 'terrain options')
}
