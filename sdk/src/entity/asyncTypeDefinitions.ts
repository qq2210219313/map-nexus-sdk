import * as Cesium from 'cesium'
import { normalizeObjectStyle, toJsonValue } from '../common/json'
import type { EntityDescriptor, JsonValue } from '../types/public'
import type { ObjectTypeDefinition, RuntimeContext, RuntimeHandle } from './entityDefinitions'
import {
  applyTilesetVisualConfig,
  destroyTilesetShader,
  normalizeTilesetVisualInput,
  type TilesetVisualConfig,
} from './tilesetRuntime'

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

function readTilesetVisual(descriptor: EntityDescriptor): TilesetVisualConfig {
  return normalizeTilesetVisualInput({
    tileStyle: descriptor.style.tileStyle,
    customShader: descriptor.style.customShader,
    clippingPlanes: descriptor.style.clippingPlanes,
  })
}

function createTilesetRuntime(initialDescriptor: EntityDescriptor, ctx: RuntimeContext): RuntimeHandle {
  const id = initialDescriptor.id
  let currentDescriptor = initialDescriptor
  let visible = ctx.layer.isVisible(initialDescriptor.layerId) && initialDescriptor.selfVisible
  let disposed = false
  let loadToken = 0
  let sourceKey = JSON.stringify(readUrlAndOptions(initialDescriptor))
  let visualKey = JSON.stringify(readTilesetVisual(initialDescriptor))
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
      destroyTilesetShader(current)
    } catch {
      // 场景销毁中忽略
    }
    try {
      current.destroy()
    } catch {
      // 已随场景销毁时忽略
    }
  }

  const startLoad = (): void => {
    const { url, options } = readUrlAndOptions(currentDescriptor)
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
        try {
          applyTilesetVisualConfig(loaded, readTilesetVisual(currentDescriptor))
        } catch (error) {
          try {
            destroyTilesetShader(loaded)
            loaded.destroy()
          } catch {
            // 忽略
          }
          const message = error instanceof Error ? error.message : String(error)
          ctx.bus.emit('tileset', 'error', { id, type: currentDescriptor.type, message })
          return
        }
        tileset = loaded
        loaded.show = visible
        ctx.viewer.scene.primitives.add(loaded)
        ctx.bus.emit('tileset', 'ready', { id, type: currentDescriptor.type })
      })
      .catch((error: unknown) => {
        if (disposed || token !== loadToken) return
        const message = error instanceof Error ? error.message : String(error)
        ctx.bus.emit('tileset', 'error', { id, type: currentDescriptor.type, message })
      })
  }

  startLoad()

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
    getTileset() {
      return tileset
    },
    update(nextDescriptor) {
      const nextVisible = ctx.layer.isVisible(nextDescriptor.layerId) && nextDescriptor.selfVisible
      const nextSource = readUrlAndOptions(nextDescriptor)
      const nextVisual = readTilesetVisual(nextDescriptor)
      const nextSourceKey = JSON.stringify(nextSource)
      const nextVisualKey = JSON.stringify(nextVisual)
      const sourceChanged = nextSourceKey !== sourceKey
      const visualChanged = nextVisualKey !== visualKey
      // 视觉参数是原地能力：只更新样式/着色器/裁剪平面时不重载 3D Tiles。
      if (!sourceChanged && visualChanged && tileset) {
        applyTilesetVisualConfig(tileset, nextVisual)
      }
      currentDescriptor = nextDescriptor
      visible = nextVisible
      if (sourceChanged) {
        sourceKey = nextSourceKey
        visualKey = nextVisualKey
        loadToken += 1
        removeCurrent()
        startLoad()
        return
      }
      if (visualChanged) visualKey = nextVisualKey
      if (tileset) tileset.show = visible
    },
  }
}

/** 3D Tiles：独立图层适配器（tileset.show），源配置变更重载，视觉配置原地生效 */
export const TILESET_TYPE_DEFINITIONS: readonly ObjectTypeDefinition[] = [
  {
    type: 'tileset:tileset',
    module: 'tileset',
    positionKind: 'none',
    styleKeys: ['url', 'options', 'tileStyle', 'customShader', 'clippingPlanes'],
    styleRequired: true,
    requiredStyleKeys: ['url'],
    sync: true,
    normalizeStyle(style) {
      const { url, options } = readUrlAndOptions({ style } as EntityDescriptor)
      const visual = normalizeTilesetVisualInput(style)
      return {
        url,
        ...(options !== undefined ? { options } : {}),
        ...visual,
      } as unknown as Record<string, JsonValue>
    },
    validateDescriptor(descriptor) {
      normalizeObjectStyle(
        descriptor.style,
        ['url', 'options', 'tileStyle', 'customShader', 'clippingPlanes'],
        'tileset:tileset',
      )
      readUrlAndOptions(descriptor)
      readTilesetVisual(descriptor)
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
    disposeRuntime(runtime, _descriptor, _ctx) {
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
