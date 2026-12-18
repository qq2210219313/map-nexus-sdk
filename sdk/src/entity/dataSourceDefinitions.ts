import * as Cesium from 'cesium'
import { normalizeObjectStyle, toJsonValue } from '../common/json'
import type { EntityDescriptor, JsonValue } from '../types/public'
import type { ObjectTypeDefinition, RuntimeContext, RuntimeHandle } from './entityDefinitions'

type DataSourceKind = 'geojson' | 'czml' | 'kml'

const DATA_SOURCE_STYLE_KEYS = ['url', 'data', 'options'] as const

function parseSource(descriptor: EntityDescriptor): {
  url?: string
  data?: JsonValue
  options?: Record<string, JsonValue>
} {
  const style = descriptor.style
  if (style.url !== undefined && typeof style.url !== 'string') {
    throw new TypeError(`${descriptor.type}.url 必须是字符串`)
  }
  if (style.url !== undefined && style.url.length === 0) {
    throw new TypeError(`${descriptor.type}.url 不能为空字符串`)
  }
  if (style.url === undefined && style.data === undefined) {
    throw new TypeError(`${descriptor.type} 必须提供 url 或 data`)
  }
  if (style.url !== undefined && style.data !== undefined) {
    throw new TypeError(`${descriptor.type} 的 url 与 data 不能同时提供`)
  }
  let options: Record<string, JsonValue> | undefined
  if (style.options !== undefined) {
    if (typeof style.options !== 'object' || style.options === null || Array.isArray(style.options)) {
      throw new TypeError(`${descriptor.type}.options 必须是对象`)
    }
    options = toJsonValue<Record<string, JsonValue>>(style.options, 'dataSource.options')
  }
  return { url: style.url as string | undefined, data: style.data, options }
}

function loadDataSource(kind: DataSourceKind, descriptor: EntityDescriptor): Promise<Cesium.DataSource> {
  const source = parseSource(descriptor)
  const payload = (source.data !== undefined ? source.data : source.url) as
    | Cesium.Resource
    | string
    | Document
    | Blob
  const options = source.options as Record<string, unknown> | undefined
  switch (kind) {
    case 'geojson':
      return Cesium.GeoJsonDataSource.load(payload, options as Cesium.GeoJsonDataSource.LoadOptions | undefined)
    case 'czml':
      return Cesium.CzmlDataSource.load(payload, options as Cesium.CzmlDataSource.LoadOptions | undefined)
    case 'kml':
      return Cesium.KmlDataSource.load(payload, options as Cesium.KmlDataSource.ConstructorOptions | undefined)
    default:
      throw new Error(`不支持的数据源类型: ${String(kind)}`)
  }
}

function createDataSourceRuntime(
  kind: DataSourceKind,
  initialDescriptor: EntityDescriptor,
  ctx: RuntimeContext,
): RuntimeHandle {
  const id = initialDescriptor.id
  let visible = ctx.layer.isVisible(initialDescriptor.layerId) && initialDescriptor.selfVisible
  let disposed = false
  let loadToken = 0
  let styleKey = JSON.stringify(initialDescriptor.style)
  let source: Cesium.DataSource | null = null

  const removeCurrent = (): void => {
    if (!source) return
    const current = source
    source = null
    if (!ctx.viewer.isDestroyed()) {
      try {
        if (ctx.viewer.dataSources.contains(current)) {
          ctx.viewer.dataSources.remove(current, true)
        } else {
          ;(current as { destroy?: () => void }).destroy?.()
        }
      } catch {
        // 场景销毁中忽略
      }
    } else {
      ;(current as { destroy?: () => void }).destroy?.()
    }
  }

  const startLoad = (descriptor: EntityDescriptor): void => {
    const token = ++loadToken
    ;(async () => {
      try {
        const loaded = await loadDataSource(kind, descriptor)
        if (disposed || token !== loadToken) {
          ;(loaded as { destroy?: () => void }).destroy?.()
          return
        }
        // 内部标记：供 DataSourceManager 从 Viewer 中找回该数据源，拾取/查询生成的要素
        ;(loaded as Cesium.DataSource & { __xingshuObjectId?: string }).__xingshuObjectId = id
        source = loaded
        loaded.show = visible
        await ctx.viewer.dataSources.add(loaded)
        if (disposed || token !== loadToken) {
          if (!ctx.viewer.isDestroyed()) ctx.viewer.dataSources.remove(loaded, true)
          if (source === loaded) source = null
          return
        }
        loaded.show = visible
        ctx.bus.emit('dataSource', 'ready', { id, type: descriptor.type })
      } catch (error) {
        if (disposed || token !== loadToken) return
        const message = error instanceof Error ? error.message : String(error)
        ctx.bus.emit('dataSource', 'error', { id, type: descriptor.type, message })
      }
    })()
  }

  startLoad(initialDescriptor)

  return {
    kind: 'other',
    dispose() {
      disposed = true
      loadToken += 1
      removeCurrent()
    },
    setVisible(layerVisible, selfVisible) {
      visible = layerVisible && selfVisible
      if (source) source.show = visible
    },
    update(nextDescriptor) {
      visible = ctx.layer.isVisible(nextDescriptor.layerId) && nextDescriptor.selfVisible
      const nextKey = JSON.stringify(nextDescriptor.style)
      if (nextKey === styleKey) {
        if (source) source.show = visible
        return
      }
      parseSource(nextDescriptor) // 先校验，失败时不破坏当前数据源
      styleKey = nextKey
      loadToken += 1
      removeCurrent()
      startLoad(nextDescriptor)
    },
  }
}

function defineDataSourceType(kind: DataSourceKind): ObjectTypeDefinition {
  const type = `dataSource:${kind}`
  return {
    type,
    module: 'dataSource',
    positionKind: 'none',
    styleKeys: DATA_SOURCE_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: [],
    sync: true,
    validateDescriptor(descriptor) {
      normalizeObjectStyle(descriptor.style, DATA_SOURCE_STYLE_KEYS, type)
      parseSource(descriptor)
    },
    createRuntime(descriptor, ctx) {
      return createDataSourceRuntime(kind, descriptor, ctx)
    },
    updateRuntime(runtime, descriptor, ctx) {
      if (runtime.kind === 'other' && runtime.update) {
        runtime.update(descriptor)
      } else if (runtime.kind === 'other') {
        runtime.setVisible?.(ctx.layer.isVisible(descriptor.layerId), descriptor.selfVisible)
      }
    },
    disposeRuntime(runtime) {
      if (runtime.kind === 'other') runtime.dispose()
    },
    moveRuntime(runtime, _fromLayerId, toLayerId, descriptor, ctx) {
      if (runtime.kind === 'other') {
        runtime.setVisible?.(ctx.layer.isVisible(toLayerId), descriptor.selfVisible)
      }
    },
    setRuntimeVisible(runtime, layerVisible, selfVisible) {
      if (runtime.kind === 'other') runtime.setVisible?.(layerVisible, selfVisible)
    },
  }
}

/** Geometry/JSON 数据源：同步源配置（url/data/options），加载出的实体内容不逐个同步 */
export const DATA_SOURCE_TYPE_DEFINITIONS: readonly ObjectTypeDefinition[] = [
  defineDataSourceType('geojson'),
  defineDataSourceType('czml'),
  defineDataSourceType('kml'),
]
