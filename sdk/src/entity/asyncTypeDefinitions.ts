import * as Cesium from 'cesium'
import { normalizeObjectStyle, toJsonValue } from '../common/json'
import type { EntityDescriptor, JsonValue } from '../types/public'
import type { ObjectTypeDefinition, RuntimeContext, RuntimeHandle } from './entityDefinitions'

function readUrlAndOptions(descriptor: EntityDescriptor): { url: string; options: Record<string, JsonValue> | undefined } {
  const style = descriptor.style
  if (typeof style.url !== 'string' || style.url.length === 0) {
    throw new TypeError('tileset 缺少 url')
  }
  let options: Record<string, JsonValue> | undefined
  if (style.options !== undefined) {
    if (typeof style.options !== 'object' || style.options === null || Array.isArray(style.options)) {
      throw new TypeError('tileset.options 必须是对象')
    }
    options = toJsonValue<Record<string, JsonValue>>(style.options, 'tileset.options')
  }
  return { url: style.url, options }
}

function createTilesetRuntime(initialDescriptor: EntityDescriptor, ctx: RuntimeContext): RuntimeHandle {
  const id = initialDescriptor.id
  let visible = ctx.layer.isVisible(initialDescriptor.layerId) && initialDescriptor.selfVisible
  let disposed = false
  let loadToken = 0
  let styleKey = JSON.stringify(initialDescriptor.style)
  let tileset: Cesium.Cesium3DTileset | null = null

  const removeCurrent = (): void => {
    if (!tileset) return
    const current = tileset
    tileset = null
    if (!ctx.viewer.isDestroyed()) {
      try {
        ctx.viewer.scene.primitives.remove(current)
      } catch {
        // 场景销毁中忽略
      }
    }
    try {
      current.destroy()
    } catch {
      // 已随场景销毁时忽略
    }
  }

  const startLoad = (descriptor: EntityDescriptor): void => {
    const { url, options } = readUrlAndOptions(descriptor)
    const token = ++loadToken
    Cesium.Cesium3DTileset.fromUrl(url, options as Cesium.Cesium3DTileset.ConstructorOptions)
      .then((loaded) => {
        if (disposed || token !== loadToken) {
          try {
            loaded.destroy()
          } catch {
            // 忽略
          }
          return
        }
        tileset = loaded
        loaded.show = visible
        ctx.viewer.scene.primitives.add(loaded)
        ctx.bus.emit('tileset', 'ready', { id, type: descriptor.type })
      })
      .catch((error: unknown) => {
        if (disposed || token !== loadToken) return
        const message = error instanceof Error ? error.message : String(error)
        ctx.bus.emit('tileset', 'error', { id, type: descriptor.type, message })
      })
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
      if (tileset) tileset.show = visible
    },
    update(nextDescriptor) {
      visible = ctx.layer.isVisible(nextDescriptor.layerId) && nextDescriptor.selfVisible
      const nextKey = JSON.stringify(nextDescriptor.style)
      if (nextKey === styleKey) {
        if (tileset) tileset.show = visible
        return
      }
      readUrlAndOptions(nextDescriptor) // 先校验，失败时不破坏当前 tileset
      styleKey = nextKey
      loadToken += 1
      removeCurrent()
      startLoad(nextDescriptor)
    },
  }
}

/** 3D Tiles：独立图层适配器（tileset.show），按源配置同步 */
export const TILESET_TYPE_DEFINITIONS: readonly ObjectTypeDefinition[] = [
  {
    type: 'tileset:tileset',
    module: 'tileset',
    positionKind: 'none',
    styleKeys: ['url', 'options'],
    styleRequired: true,
    requiredStyleKeys: ['url'],
    sync: true,
    validateDescriptor(descriptor) {
      normalizeObjectStyle(descriptor.style, ['url', 'options'], 'tileset:tileset')
      readUrlAndOptions(descriptor)
    },
    createRuntime(descriptor, ctx) {
      return createTilesetRuntime(descriptor, ctx)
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
  },
]
