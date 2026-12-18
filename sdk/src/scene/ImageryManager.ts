import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type { EventHandler, ImageryAddOptions } from '../types/public'
import type { SceneContext } from './context'

export interface ImageryInfo extends ImageryAddOptions {
  id: string
}

interface ImageryState {
  id: string
  layer: Cesium.ImageryLayer
  options: ImageryAddOptions
}

type ProviderSource =
  | { kind: 'sync'; provider: Cesium.ImageryProvider }
  | { kind: 'async'; promise: Promise<Cesium.ImageryProvider> }

/** 影像图层管理（地图级，不进内容同步） */
export class ImageryManager {
  private readonly ctx: SceneContext
  private readonly layers = new Map<string, ImageryState>()

  constructor(ctx: SceneContext) {
    this.ctx = ctx
    ctx.onDestroy(() => {
      for (const state of this.layers.values()) {
        if (!ctx.viewer.isDestroyed() && ctx.viewer.imageryLayers.contains(state.layer)) {
          ctx.viewer.imageryLayers.remove(state.layer, false)
        }
      }
      this.layers.clear()
    })
  }

  add(options: ImageryAddOptions): string {
    this.ctx.assertAlive()
    const normalized = normalizeImageryOptions(options)
    const id = this.ctx.ids.next('imagery')
    const source = this.createProviderSource(normalized, id)
    const layer = this.addLayerFromSource(source, id, normalized.type)
    layer.show = normalized.visible !== false
    this.layers.set(id, { id, layer, options: normalized })
    this.ctx.bus.emit('imagery', 'add', { id, snapshot: this.snapshot(id) })
    return id
  }

  remove(id: string): void {
    this.ctx.assertAlive()
    const state = this.require(id)
    this.ctx.viewer.imageryLayers.remove(state.layer, true)
    this.layers.delete(id)
    this.ctx.bus.emit('imagery', 'remove', { id, snapshot: this.cloneOptions(state.options) })
  }

  update(id: string, patch: Partial<ImageryAddOptions>): void {
    this.ctx.assertAlive()
    const state = this.require(id)
    if (!patch || typeof patch !== 'object') throw new TypeError('imagery update 参数必须是对象')
    const merged = normalizeImageryOptions({ ...state.options, ...patch })
    const providerChanged = ([
      'type',
      'url',
      'template',
      'layers',
      'layer',
      'style',
      'format',
      'tileMatrixSetID',
      'tileMatrixLabels',
      'parameters',
      'dimensions',
      'subdomains',
      'rectangle',
      'minimumLevel',
      'maximumLevel',
      'tileWidth',
      'tileHeight',
      'credit',
      'assetId',
      'token',
      'accessToken',
      'usePreCachedTilesIfAvailable',
      'enablePickFeatures',
    ] as const).some((key) => key in patch)
    if (providerChanged) {
      const index = this.ctx.viewer.imageryLayers.indexOf(state.layer)
      const visible = patch.visible === undefined ? state.options.visible : patch.visible
      // 先创建新 provider，确保配置非法时旧图层不被破坏
      const source = this.createProviderSource(merged, id)
      if (index >= 0) {
        this.ctx.viewer.imageryLayers.remove(state.layer, true)
        const layer = this.addLayerFromSource(source, id, merged.type, index)
        layer.show = visible !== false
        state.layer = layer
      } else {
        const layer = this.addLayerFromSource(source, id, merged.type)
        layer.show = visible !== false
        state.layer = layer
      }
    } else {
      state.layer.show = merged.visible !== false
    }
    state.options = merged
    this.ctx.bus.emit('imagery', 'update', { id, snapshot: this.snapshot(id) })
  }

  setVisible(id: string, visible: boolean): void {
    this.ctx.assertAlive()
    if (typeof visible !== 'boolean') throw new TypeError('visible 必须是布尔值')
    const state = this.require(id)
    state.layer.show = visible
    state.options.visible = visible
    this.ctx.bus.emit('imagery', 'update', { id, snapshot: this.snapshot(id) })
  }

  list(): ImageryInfo[] {
    this.ctx.assertAlive()
    return [...this.layers.values()].map((state) => ({ id: state.id, ...this.cloneOptions(state.options) }))
  }

  get(id: string): ImageryInfo | null {
    this.ctx.assertAlive()
    const state = this.layers.get(id)
    return state ? { id, ...this.cloneOptions(state.options) } : null
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `imagery:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  private addLayerFromSource(
    source: ProviderSource,
    id: string,
    type: ImageryAddOptions['type'],
    index?: number,
  ): Cesium.ImageryLayer {
    if (source.kind === 'sync') {
      return index === undefined
        ? this.ctx.viewer.imageryLayers.addImageryProvider(source.provider)
        : this.ctx.viewer.imageryLayers.addImageryProvider(source.provider, index)
    }
    source.promise
      .then(() => {
        if (!this.ctx.viewer.isDestroyed()) this.ctx.bus.emit('imagery', 'ready', { id, type })
      })
      .catch((error: unknown) => {
        if (!this.ctx.viewer.isDestroyed()) {
          const message = error instanceof Error ? error.message : String(error)
          this.ctx.bus.emit('imagery', 'error', { id, type, message })
        }
      })
    const layer = Cesium.ImageryLayer.fromProviderAsync(source.promise)
    if (index === undefined) this.ctx.viewer.imageryLayers.add(layer)
    else this.ctx.viewer.imageryLayers.add(layer, index)
    return layer
  }

  private createProviderSource(options: ImageryAddOptions, id: string): ProviderSource {
    const rectangle = options.rectangle
      ? Cesium.Rectangle.fromDegrees(options.rectangle.west, options.rectangle.south, options.rectangle.east, options.rectangle.north)
      : undefined
    if (options.type === 'arcgis') {
      const arcgisOptions: Record<string, unknown> = {}
      if (options.token !== undefined) arcgisOptions.token = options.token
      if (options.layers !== undefined) arcgisOptions.layers = options.layers
      if (options.usePreCachedTilesIfAvailable !== undefined) {
        arcgisOptions.usePreCachedTilesIfAvailable = options.usePreCachedTilesIfAvailable
      }
      if (options.enablePickFeatures !== undefined) arcgisOptions.enablePickFeatures = options.enablePickFeatures
      if (rectangle) arcgisOptions.rectangle = rectangle
      if (options.tileWidth !== undefined) arcgisOptions.tileWidth = options.tileWidth
      if (options.tileHeight !== undefined) arcgisOptions.tileHeight = options.tileHeight
      if (options.maximumLevel !== undefined) arcgisOptions.maximumLevel = options.maximumLevel
      if (options.credit !== undefined) arcgisOptions.credit = options.credit
      const promise = Cesium.ArcGisMapServerImageryProvider.fromUrl(
        options.url as string,
        arcgisOptions as Cesium.ArcGisMapServerImageryProvider.ConstructorOptions,
      )
      return { kind: 'async', promise: promise as Promise<Cesium.ImageryProvider> }
    }
    if (options.type === 'ion') {
      if (options.accessToken !== undefined) {
        Cesium.Ion.defaultAccessToken = options.accessToken
      }
      const promise = Cesium.IonImageryProvider.fromAssetId(
        options.assetId as number,
        options.accessToken !== undefined ? { accessToken: options.accessToken } : undefined,
      )
      return { kind: 'async', promise: promise as Promise<Cesium.ImageryProvider> }
    }
    if (options.type === 'wms') {
      return {
        kind: 'sync',
        provider: new Cesium.WebMapServiceImageryProvider({
          url: options.url as string,
          layers: options.layers as string,
          parameters: options.parameters,
          enablePickFeatures: options.enablePickFeatures,
          rectangle,
          minimumLevel: options.minimumLevel,
          maximumLevel: options.maximumLevel,
          tileWidth: options.tileWidth,
          tileHeight: options.tileHeight,
          credit: options.credit,
          subdomains: options.subdomains,
        }),
      }
    }
    if (options.type === 'wmts') {
      return {
        kind: 'sync',
        provider: new Cesium.WebMapTileServiceImageryProvider({
          url: options.url as string,
          layer: options.layer as string,
          style: options.style ?? 'default',
          format: options.format ?? 'image/jpeg',
          tileMatrixSetID: options.tileMatrixSetID ?? 'default',
          tileMatrixLabels: options.tileMatrixLabels,
          dimensions: options.dimensions,
          rectangle,
          minimumLevel: options.minimumLevel,
          maximumLevel: options.maximumLevel,
          tileWidth: options.tileWidth,
          tileHeight: options.tileHeight,
          credit: options.credit,
          subdomains: options.subdomains,
        }),
      }
    }
    const template =
      options.type === 'osm'
        ? options.template ?? options.url ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
        : options.template ?? options.url
    if (!template) throw new Error(`影像图层 "${id}" 缺少 url/template`)
    return {
      kind: 'sync',
      provider: new Cesium.UrlTemplateImageryProvider({
        url: template,
        rectangle,
        minimumLevel: options.minimumLevel,
        maximumLevel: options.maximumLevel,
        tileWidth: options.tileWidth,
        tileHeight: options.tileHeight,
        credit: options.credit,
      }),
    }
  }

  private snapshot(id: string): ImageryInfo {
    const state = this.require(id)
    return { id, ...this.cloneOptions(state.options) }
  }

  private cloneOptions(options: ImageryAddOptions): ImageryAddOptions {
    return toJsonValue<ImageryAddOptions>(options, 'imagery options')
  }

  private require(id: string): ImageryState {
    const state = this.layers.get(id)
    if (!state) throw new Error(`影像图层 "${id}" 不存在`)
    return state
  }
}

const IMAGERY_TYPES = new Set(['url', 'osm', 'wms', 'wmts', 'arcgis', 'ion'])

function normalizeImageryOptions(options: unknown): ImageryAddOptions {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('imagery 参数必须是对象')
  }
  const source = options as Record<string, unknown>
  if (typeof source.type !== 'string' || !IMAGERY_TYPES.has(source.type)) {
    throw new TypeError('imagery.type 必须是 url/osm/wms/wmts/arcgis/ion')
  }
  const allowed = new Set([
    'type',
    'url',
    'template',
    'layers',
    'layer',
    'style',
    'format',
    'tileMatrixSetID',
    'tileMatrixLabels',
    'parameters',
    'dimensions',
    'subdomains',
    'rectangle',
    'minimumLevel',
    'maximumLevel',
    'tileWidth',
    'tileHeight',
    'credit',
    'visible',
    'assetId',
    'token',
    'accessToken',
    'usePreCachedTilesIfAvailable',
    'enablePickFeatures',
  ])
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`imagery 不支持字段 "${key}"`)
  }
  if (source.type === 'url' && source.template === undefined && source.url === undefined) {
    throw new TypeError('imagery.type=url 时必须提供 url 或 template')
  }
  if (source.type === 'wms') {
    if (typeof source.url !== 'string' || source.url.length === 0) throw new TypeError('imagery.type=wms 时必须提供 url')
    if (typeof source.layers !== 'string' || source.layers.length === 0) throw new TypeError('imagery.type=wms 时必须提供 layers')
  }
  if (source.type === 'wmts') {
    if (typeof source.url !== 'string' || source.url.length === 0) throw new TypeError('imagery.type=wmts 时必须提供 url')
    if (typeof source.layer !== 'string' || source.layer.length === 0) throw new TypeError('imagery.type=wmts 时必须提供 layer')
  }
  if (source.type === 'arcgis') {
    if (typeof source.url !== 'string' || source.url.length === 0) throw new TypeError('imagery.type=arcgis 时必须提供 url')
    if (source.token !== undefined && typeof source.token !== 'string') throw new TypeError('imagery.token 必须是字符串')
    if (source.layers !== undefined && typeof source.layers !== 'string') throw new TypeError('imagery.layers 必须是字符串')
    if (
      source.usePreCachedTilesIfAvailable !== undefined &&
      typeof source.usePreCachedTilesIfAvailable !== 'boolean'
    ) {
      throw new TypeError('imagery.usePreCachedTilesIfAvailable 必须是布尔值')
    }
  }
  if (source.type === 'ion') {
    if (typeof source.assetId !== 'number' || !Number.isInteger(source.assetId) || source.assetId <= 0) {
      throw new TypeError('imagery.type=ion 时必须提供正整数 assetId')
    }
    if (source.accessToken !== undefined && typeof source.accessToken !== 'string') {
      throw new TypeError('imagery.accessToken 必须是字符串')
    }
  }
  if (source.enablePickFeatures !== undefined && typeof source.enablePickFeatures !== 'boolean') {
    throw new TypeError('imagery.enablePickFeatures 必须是布尔值')
  }
  for (const key of ['parameters', 'dimensions']) {
    const value = source[key]
    if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value))) {
      throw new TypeError(`imagery.${key} 必须是对象`)
    }
  }
  return toJsonValue<ImageryAddOptions>(source, 'imagery options')
}
