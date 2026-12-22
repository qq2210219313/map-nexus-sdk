import * as Cesium from 'cesium'
import {
  createMap,
  type CesiumMap,
  type CreateMapOptions,
  type ImageryAddOptions,
  type TerrainSetOptions,
  type ViewerConfig,
} from 'xingshu-sdk'

/**
 * public/config.js 的强类型读取与地图默认数据源注入。
 * 地址只从 window.DEMO_CONFIG 读取，不在 TS 里保留第二份默认值。
 */

export interface DemoTileConfig {
  /** tms：TileMapService 目录；url：XYZ / URL 模板。 */
  type: 'tms' | 'url'
  url: string
  fileExtension?: string
  credit?: string
  minimumLevel?: number
  maximumLevel?: number
  subdomains?: string | string[]
}

export interface DemoMapConfig {
  tile: DemoTileConfig
  elevation: TerrainSetOptions
  sampleTiles: {
    primary: ImageryAddOptions
    alternate: ImageryAddOptions
  }
  tilesetUrl: string
  modelUrl: string
  skyboxBaseUrl: string
}

declare global {
  interface Window {
    DEMO_CONFIG?: unknown
    __demoError?: string
  }
}

function configError(message: string): never {
  throw new Error(`[demo/config.js] ${message}`)
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) configError(`${path} 必须是对象`)
  return value as Record<string, unknown>
}

function nonEmptyString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') configError(`${path} 必须是非空字符串`)
  return value.trim()
}

function optionalString(value: unknown, path: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') configError(`${path} 必须是字符串`)
  return value
}

function optionalBoolean(value: unknown, path: string): boolean | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') configError(`${path} 必须是布尔值`)
  return value
}

function optionalNumber(value: unknown, path: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) configError(`${path} 必须是有限数字`)
  return value
}

function normalizeTile(value: unknown): DemoTileConfig {
  const raw = asRecord(value, 'tile')
  if (raw.type !== 'tms' && raw.type !== 'url') configError("tile.type 只能是 'tms' 或 'url'")
  const type = raw.type
  const url = nonEmptyString(raw.url, 'tile.url')
  const fileExtension = optionalString(raw.fileExtension, 'tile.fileExtension')
  const credit = optionalString(raw.credit, 'tile.credit')
  const minimumLevel = optionalNumber(raw.minimumLevel, 'tile.minimumLevel')
  const maximumLevel = optionalNumber(raw.maximumLevel, 'tile.maximumLevel')
  let subdomains: string | string[] | undefined
  if (raw.subdomains !== undefined) {
    if (
      typeof raw.subdomains !== 'string' &&
      !(Array.isArray(raw.subdomains) && raw.subdomains.every((item) => typeof item === 'string'))
    ) {
      configError('tile.subdomains 必须是字符串或字符串数组')
    }
    subdomains = raw.subdomains as string | string[]
  }
  return {
    type,
    url,
    ...(fileExtension !== undefined ? { fileExtension } : {}),
    ...(credit !== undefined ? { credit } : {}),
    ...(minimumLevel !== undefined ? { minimumLevel } : {}),
    ...(maximumLevel !== undefined ? { maximumLevel } : {}),
    ...(subdomains !== undefined ? { subdomains } : {}),
  }
}

function normalizeElevation(value: unknown): TerrainSetOptions {
  const raw = asRecord(value, 'elevation')
  if (raw.type !== 'ellipsoid' && raw.type !== 'url' && raw.type !== 'arcgis' && raw.type !== 'ion') {
    configError("elevation.type 只能是 'ellipsoid' / 'url' / 'arcgis' / 'ion'")
  }
  const elevation: Record<string, unknown> = { type: raw.type }
  const url = optionalString(raw.url, 'elevation.url')
  const token = optionalString(raw.token, 'elevation.token')
  const accessToken = optionalString(raw.accessToken, 'elevation.accessToken')
  const requestVertexNormals = optionalBoolean(raw.requestVertexNormals, 'elevation.requestVertexNormals')
  const requestWaterMask = optionalBoolean(raw.requestWaterMask, 'elevation.requestWaterMask')
  if (url !== undefined) elevation.url = url
  if (token !== undefined) elevation.token = token
  if (accessToken !== undefined) elevation.accessToken = accessToken
  if (requestVertexNormals !== undefined) elevation.requestVertexNormals = requestVertexNormals
  if (requestWaterMask !== undefined) elevation.requestWaterMask = requestWaterMask
  if (raw.type === 'url' || raw.type === 'arcgis') {
    if (!url) configError(`elevation.type=${raw.type} 时必须填写 elevation.url`)
  }
  if (raw.type === 'ion') {
    const assetId = optionalNumber(raw.assetId, 'elevation.assetId')
    if (!assetId || !Number.isInteger(assetId) || assetId <= 0) {
      configError('elevation.type=ion 时 assetId 必须是正整数')
    }
    elevation.assetId = assetId
  } else if (raw.assetId !== undefined) {
    configError('只有 elevation.type=ion 时才需要 assetId')
  }
  return elevation as unknown as TerrainSetOptions
}

function normalizeSampleTile(value: unknown, path: string): ImageryAddOptions {
  const raw = asRecord(value, path)
  if (typeof raw.type !== 'string') configError(`${path}.type 必须是字符串`)
  if (typeof raw.template !== 'string' && typeof raw.url !== 'string') {
    configError(`${path} 必须提供 template（url 类型）或 url`)
  }
  return { ...(raw as unknown as ImageryAddOptions) }
}

function readDemoConfig(): DemoMapConfig {
  const rawValue = typeof window === 'undefined' ? undefined : window.DEMO_CONFIG
  if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) {
    configError('未找到 window.DEMO_CONFIG，请确认 public/config.js 已在 index.html 中先于 Demo 模块加载')
  }
  const raw = rawValue as Record<string, unknown>
  const sampleTiles = asRecord(raw.sampleTiles, 'sampleTiles')
  return {
    tile: normalizeTile(raw.tile),
    elevation: normalizeElevation(raw.elevation),
    sampleTiles: {
      primary: normalizeSampleTile(sampleTiles.primary, 'sampleTiles.primary'),
      alternate: normalizeSampleTile(sampleTiles.alternate, 'sampleTiles.alternate'),
    },
    tilesetUrl: nonEmptyString(raw.tilesetUrl, 'tilesetUrl'),
    modelUrl: nonEmptyString(raw.modelUrl, 'modelUrl'),
    skyboxBaseUrl: nonEmptyString(raw.skyboxBaseUrl, 'skyboxBaseUrl'),
  }
}

function loadDemoConfig(): DemoMapConfig {
  try {
    return readDemoConfig()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (typeof document !== 'undefined') {
      window.__demoError = message
      const status = document.getElementById('status-text')
      if (status) {
        status.textContent = `初始化失败：${message}`
        status.classList.add('error')
      }
      const loadingText = document.querySelector('.loading-copy strong')
      if (loadingText) loadingText.textContent = `初始化失败：${message}`
      document.querySelector('.loading .loader-ring')?.remove()
    }
    console.error('[demo/config.js] 配置校验失败', error)
    throw error
  }
}

export const DEMO_CONFIG: DemoMapConfig = loadDemoConfig()

/** 影像方法 / 表单示例使用的默认地址（都来自 public/config.js）。 */
export const SAMPLE_TILE_PRIMARY = DEMO_CONFIG.sampleTiles.primary
export const SAMPLE_TILE_ALTERNATE = DEMO_CONFIG.sampleTiles.alternate
export const SAMPLE_TILE_PRIMARY_TEMPLATE = String(SAMPLE_TILE_PRIMARY.template ?? SAMPLE_TILE_PRIMARY.url ?? '')
export const SAMPLE_TILE_ALTERNATE_TEMPLATE = String(SAMPLE_TILE_ALTERNATE.template ?? SAMPLE_TILE_ALTERNATE.url ?? '')

export function jsString(value: string): string {
  return JSON.stringify(value)
}

async function createDefaultBaseLayer(): Promise<Cesium.ImageryLayer> {
  const tile = DEMO_CONFIG.tile
  if (tile.type === 'tms') {
    const provider = await Cesium.TileMapServiceImageryProvider.fromUrl(tile.url, {
      ...(tile.fileExtension ? { fileExtension: tile.fileExtension } : {}),
      ...(tile.credit ? { credit: tile.credit } : {}),
      ...(tile.minimumLevel !== undefined ? { minimumLevel: tile.minimumLevel } : {}),
      ...(tile.maximumLevel !== undefined ? { maximumLevel: tile.maximumLevel } : {}),
    })
    return new Cesium.ImageryLayer(provider)
  }
  const provider = new Cesium.UrlTemplateImageryProvider({
    url: tile.url,
    ...(tile.credit ? { credit: tile.credit } : {}),
    ...(tile.minimumLevel !== undefined ? { minimumLevel: tile.minimumLevel } : {}),
    ...(tile.maximumLevel !== undefined ? { maximumLevel: tile.maximumLevel } : {}),
    ...(tile.subdomains !== undefined ? { subdomains: tile.subdomains } : {}),
  })
  return new Cesium.ImageryLayer(provider)
}

/**
 * 把所有 createMap 调用统一包一层：
 * - 未显式关闭 / 替换底图时，使用 config.js 的 tile；
 * - 未显式传入自定义地形时，使用 config.js 的 elevation。
 * 这样初始化向导、失败回滚和后续重建都会落到同一份默认地址上。
 */
export async function createDemoMap(options: CreateMapOptions): Promise<CesiumMap> {
  const viewerOptions = { ...(options.viewerOptions ?? {}) } as Record<string, unknown>
  const globeDisabled = viewerOptions.globe === false
  if (viewerOptions.baseLayer === undefined) {
    viewerOptions.baseLayer = globeDisabled ? false : await createDefaultBaseLayer()
  }
  const hasCustomTerrain = viewerOptions.terrainProvider !== undefined || viewerOptions.terrain !== undefined
  const map = await createMap({ ...options, viewerOptions: viewerOptions as ViewerConfig })
  try {
    if (!hasCustomTerrain) await map.terrain.set(DEMO_CONFIG.elevation)
  } catch (error) {
    try {
      map.destroy()
    } catch {
      // 初始化地形失败时尽量清理半成品，避免留下空闲 Viewer
    }
    throw error
  }
  return map
}
