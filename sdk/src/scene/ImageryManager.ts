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
    this.applyDisplay(layer, normalized)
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
    const providerChanged = Object.keys(patch).some((key) => !IMAGERY_LAYER_KEYS.has(key))
    if (providerChanged) {
      const index = this.ctx.viewer.imageryLayers.indexOf(state.layer)
      // 先创建新 provider，确保配置非法时旧图层不被破坏
      const source = this.createProviderSource(merged, id)
      if (index >= 0) {
        this.ctx.viewer.imageryLayers.remove(state.layer, true)
        const layer = this.addLayerFromSource(source, id, merged.type, index)
        this.applyDisplay(layer, merged)
        state.layer = layer
      } else {
        const layer = this.addLayerFromSource(source, id, merged.type)
        this.applyDisplay(layer, merged)
        state.layer = layer
      }
    } else {
      this.applyDisplay(state.layer, merged)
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
    const byLayer = new Map<Cesium.ImageryLayer, ImageryState>()
    for (const state of this.layers.values()) byLayer.set(state.layer, state)
    const list: ImageryInfo[] = []
    const layers = this.ctx.viewer.imageryLayers
    // 按底层集合的真实顺序返回（从下到上）；外部直接加进来的层会被过滤掉
    for (let index = 0; index < layers.length; index += 1) {
      const state = byLayer.get(layers.get(index))
      if (state) list.push({ id: state.id, ...this.cloneOptions(state.options) })
    }
    return list
  }

  get(id: string): ImageryInfo | null {
    this.ctx.assertAlive()
    const state = this.layers.get(id)
    return state ? { id, ...this.cloneOptions(state.options) } : null
  }

  /** 向上移动一层（更晚绘制，覆盖在上方）；对应 Cesium ImageryLayerCollection.raise */
  moveUp(id: string): void {
    this.move(id, 1)
  }

  /** 向下移动一层（更早绘制，被下方图层覆盖）；对应 Cesium ImageryLayerCollection.lower */
  moveDown(id: string): void {
    this.move(id, -1)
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
    if (options.type === 'bing') {
      const bingOptions: Record<string, unknown> = {}
      if (options.key !== undefined) bingOptions.key = options.key
      if (options.mapStyle !== undefined) bingOptions.mapStyle = BING_MAP_STYLES[options.mapStyle]
      if (options.culture !== undefined) bingOptions.culture = options.culture
      if (options.mapLayer !== undefined) bingOptions.mapLayer = options.mapLayer
      const promise = Cesium.BingMapsImageryProvider.fromUrl(
        options.url ?? 'https://dev.virtualearth.net',
        bingOptions as Cesium.BingMapsImageryProvider.ConstructorOptions,
      )
      return { kind: 'async', promise: promise as Promise<Cesium.ImageryProvider> }
    }
    if (options.type === 'mapbox') {
      return {
        kind: 'sync',
        provider: new Cesium.MapboxImageryProvider({
          url: options.url,
          mapId: options.mapId as string,
          accessToken: options.accessToken as string,
          format: options.format,
          minimumLevel: options.minimumLevel,
          maximumLevel: options.maximumLevel,
          rectangle,
          credit: options.credit,
        }),
      }
    }
    if (options.type === 'mapboxStyle') {
      return {
        kind: 'sync',
        provider: new Cesium.MapboxStyleImageryProvider({
          url: options.url,
          username: options.username,
          styleId: options.styleId as string,
          accessToken: options.accessToken as string,
          tilesize: options.tilesize,
          scaleFactor: options.scaleFactor,
          minimumLevel: options.minimumLevel,
          maximumLevel: options.maximumLevel,
          rectangle,
          credit: options.credit,
        }),
      }
    }
    if (options.type === 'tms') {
      const promise = Cesium.TileMapServiceImageryProvider.fromUrl(options.url as string, {
        fileExtension: options.fileExtension,
        credit: options.credit,
        minimumLevel: options.minimumLevel,
        maximumLevel: options.maximumLevel,
        rectangle,
        tileWidth: options.tileWidth,
        tileHeight: options.tileHeight,
        flipXY: options.flipXY,
      })
      return { kind: 'async', promise: promise as Promise<Cesium.ImageryProvider> }
    }
    if (options.type === 'singleTile') {
      const promise = Cesium.SingleTileImageryProvider.fromUrl(options.url as string, {
        rectangle,
        credit: options.credit,
      })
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

  /** 把 SDK 的显示字段套到 Cesium ImageryLayer 上；未设置的字段使用 Cesium 默认值 */
  private applyDisplay(layer: Cesium.ImageryLayer, options: ImageryAddOptions): void {
    layer.show = options.visible !== false
    layer.alpha = options.alpha ?? 1
    layer.dayAlpha = options.dayAlpha ?? 1
    layer.nightAlpha = options.nightAlpha ?? 1
    layer.brightness = options.brightness ?? 1
    layer.contrast = options.contrast ?? 1
    layer.saturation = options.saturation ?? 1
    layer.gamma = options.gamma ?? 1
    layer.hue = Cesium.Math.toRadians(options.hue ?? 0)
    layer.splitDirection = SPLIT_DIRECTIONS[options.splitDirection ?? 'none']
    layer.cutoutRectangle = options.cutoutRectangle
      ? Cesium.Rectangle.fromDegrees(
          options.cutoutRectangle.west,
          options.cutoutRectangle.south,
          options.cutoutRectangle.east,
          options.cutoutRectangle.north,
        )
      : (undefined as unknown as Cesium.Rectangle)
    const colorToAlpha = options.colorToAlpha
      ? (Cesium.Color.fromCssColorString(options.colorToAlpha) as Cesium.Color | undefined)
      : undefined
    layer.colorToAlpha = colorToAlpha as Cesium.Color
    layer.colorToAlphaThreshold = options.colorToAlphaThreshold ?? 0.004
  }

  private move(id: string, direction: 1 | -1): void {
    this.ctx.assertAlive()
    const state = this.require(id)
    const collection = this.ctx.viewer.imageryLayers
    if (collection.indexOf(state.layer) < 0) {
      throw new Error(`影像图层 "${id}" 已不在 Viewer 的 imageryLayers 中`)
    }
    if (direction > 0) collection.raise(state.layer)
    else collection.lower(state.layer)
    this.ctx.bus.emit('imagery', direction > 0 ? 'moveUp' : 'moveDown', {
      id,
      snapshot: this.snapshot(id),
    })
  }

  private require(id: string): ImageryState {
    const state = this.layers.get(id)
    if (!state) throw new Error(`影像图层 "${id}" 不存在`)
    return state
  }
}

const IMAGERY_TYPES = new Set([
  'url',
  'osm',
  'wms',
  'wmts',
  'arcgis',
  'ion',
  'bing',
  'mapbox',
  'mapboxStyle',
  'tms',
  'singleTile',
])

/** 影像层显示参数 + visible；只有这些字段变化时才原地修改，不重建 Provider */
const IMAGERY_LAYER_KEYS = new Set([
  'visible',
  'alpha',
  'dayAlpha',
  'nightAlpha',
  'brightness',
  'contrast',
  'saturation',
  'gamma',
  'hue',
  'splitDirection',
  'cutoutRectangle',
  'colorToAlpha',
  'colorToAlphaThreshold',
])

const SPLIT_DIRECTIONS: Record<string, Cesium.SplitDirection> = {
  left: Cesium.SplitDirection.LEFT,
  right: Cesium.SplitDirection.RIGHT,
  none: Cesium.SplitDirection.NONE,
}

const BING_MAP_STYLES: Record<string, Cesium.BingMapsStyle> = {
  aerial: Cesium.BingMapsStyle.AERIAL,
  aerialWithLabels: Cesium.BingMapsStyle.AERIAL_WITH_LABELS,
  aerialWithLabelsOnDemand: Cesium.BingMapsStyle.AERIAL_WITH_LABELS_ON_DEMAND,
  road: Cesium.BingMapsStyle.ROAD,
  roadOnDemand: Cesium.BingMapsStyle.ROAD_ON_DEMAND,
  canvasDark: Cesium.BingMapsStyle.CANVAS_DARK,
  canvasLight: Cesium.BingMapsStyle.CANVAS_LIGHT,
  canvasGray: Cesium.BingMapsStyle.CANVAS_GRAY,
  ordnanceSurvey: Cesium.BingMapsStyle.ORDNANCE_SURVEY,
  collinsBart: Cesium.BingMapsStyle.COLLINS_BART,
}

function normalizeImageryOptions(options: unknown): ImageryAddOptions {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('imagery 参数必须是对象')
  }
  const source = options as Record<string, unknown>
  if (typeof source.type !== 'string' || !IMAGERY_TYPES.has(source.type)) {
    throw new TypeError(
      'imagery.type 必须是 url/osm/wms/wmts/arcgis/ion/bing/mapbox/mapboxStyle/tms/singleTile',
    )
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
    'key',
    'mapStyle',
    'culture',
    'mapLayer',
    'mapId',
    'styleId',
    'username',
    'tilesize',
    'scaleFactor',
    'fileExtension',
    'flipXY',
    'alpha',
    'dayAlpha',
    'nightAlpha',
    'brightness',
    'contrast',
    'saturation',
    'gamma',
    'hue',
    'splitDirection',
    'cutoutRectangle',
    'colorToAlpha',
    'colorToAlphaThreshold',
  ])
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`imagery 不支持字段 "${key}"`)
  }
  for (const key of ['key', 'mapId', 'styleId', 'username', 'culture', 'mapLayer', 'fileExtension']) {
    if (source[key] !== undefined && typeof source[key] !== 'string') {
      throw new TypeError(`imagery.${key} 必须是字符串`)
    }
  }
  if (
    source.mapStyle !== undefined &&
    (typeof source.mapStyle !== 'string' || !Object.prototype.hasOwnProperty.call(BING_MAP_STYLES, source.mapStyle))
  ) {
    throw new TypeError('imagery.mapStyle 不是合法的 BingMapsStyle 值')
  }
  if (source.tilesize !== undefined && (typeof source.tilesize !== 'number' || !Number.isInteger(source.tilesize) || source.tilesize <= 0)) {
    throw new TypeError('imagery.tilesize 必须是正整数')
  }
  for (const key of ['scaleFactor', 'flipXY']) {
    if (source[key] !== undefined && typeof source[key] !== 'boolean') {
      throw new TypeError(`imagery.${key} 必须是布尔值`)
    }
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
  if (source.type === 'bing') {
    if (typeof source.key !== 'string' || source.key.length === 0) {
      throw new TypeError('imagery.type=bing 时必须提供 key')
    }
  }
  if (source.type === 'mapbox') {
    if (typeof source.mapId !== 'string' || source.mapId.length === 0) {
      throw new TypeError('imagery.type=mapbox 时必须提供 mapId')
    }
    if (typeof source.accessToken !== 'string' || source.accessToken.length === 0) {
      throw new TypeError('imagery.type=mapbox 时必须提供 accessToken')
    }
  }
  if (source.type === 'mapboxStyle') {
    if (typeof source.styleId !== 'string' || source.styleId.length === 0) {
      throw new TypeError('imagery.type=mapboxStyle 时必须提供 styleId')
    }
    if (typeof source.accessToken !== 'string' || source.accessToken.length === 0) {
      throw new TypeError('imagery.type=mapboxStyle 时必须提供 accessToken')
    }
  }
  if (source.type === 'tms' || source.type === 'singleTile') {
    if (typeof source.url !== 'string' || source.url.length === 0) {
      throw new TypeError(`imagery.type=${source.type} 时必须提供 url`)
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

  for (const key of ['alpha', 'dayAlpha', 'nightAlpha', 'colorToAlphaThreshold']) {
    const value = source[key]
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)) {
      throw new TypeError(`imagery.${key} 必须是 0–1 的数字`)
    }
  }
  for (const key of ['brightness', 'contrast', 'saturation']) {
    const value = source[key]
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
      throw new TypeError(`imagery.${key} 必须是非负有限数字`)
    }
  }
  if (
    source.gamma !== undefined &&
    (typeof source.gamma !== 'number' || !Number.isFinite(source.gamma) || source.gamma <= 0)
  ) {
    throw new TypeError('imagery.gamma 必须是大于 0 的有限数字')
  }
  if (
    source.hue !== undefined &&
    (typeof source.hue !== 'number' || !Number.isFinite(source.hue) || source.hue < 0 || source.hue > 360)
  ) {
    throw new TypeError('imagery.hue 必须是 0–360 的度数')
  }
  if (
    source.splitDirection !== undefined &&
    (typeof source.splitDirection !== 'string' ||
      !Object.prototype.hasOwnProperty.call(SPLIT_DIRECTIONS, source.splitDirection))
  ) {
    throw new TypeError('imagery.splitDirection 必须是 left/right/none')
  }
  if (source.rectangle !== undefined) assertRectangle(source.rectangle, 'imagery.rectangle')
  if (source.cutoutRectangle !== undefined) assertRectangle(source.cutoutRectangle, 'imagery.cutoutRectangle')
  if (source.colorToAlpha !== undefined) {
    if (typeof source.colorToAlpha !== 'string' || source.colorToAlpha.length === 0) {
      throw new TypeError('imagery.colorToAlpha 必须是 CSS 颜色字符串')
    }
    let parsed: Cesium.Color | undefined
    try {
      parsed = Cesium.Color.fromCssColorString(source.colorToAlpha) as Cesium.Color | undefined
    } catch {
      parsed = undefined
    }
    if (!parsed) throw new TypeError('imagery.colorToAlpha 必须是合法的 CSS 颜色字符串')
  }
  return toJsonValue<ImageryAddOptions>(source, 'imagery options')
}

function assertRectangle(value: unknown, label: string): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} 必须是 { west, south, east, north } 对象`)
  }
  const rect = value as Record<string, unknown>
  for (const key of ['west', 'south', 'east', 'north']) {
    if (typeof rect[key] !== 'number' || !Number.isFinite(rect[key])) {
      throw new TypeError(`${label}.${key} 必须是有限数字`)
    }
  }
}
