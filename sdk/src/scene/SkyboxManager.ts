import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type { EventHandler, SkyboxSetOptions } from '../types/public'
import type { SceneContext } from './context'

const SKYBOX_SOURCE_KEYS = ['positiveX', 'negativeX', 'positiveY', 'negativeY', 'positiveZ', 'negativeZ'] as const

/** 天空盒管理（地图级，不进内容同步） */
export class SkyboxManager {
  private readonly ctx: SceneContext
  private options: SkyboxSetOptions = {}

  constructor(ctx: SceneContext) {
    this.ctx = ctx
    const skyBox = ctx.viewer.scene.skyBox
    if (skyBox) {
      this.options = { show: skyBox.show }
    }
  }

  set(options: SkyboxSetOptions): void {
    this.ctx.assertAlive()
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('skybox 参数必须是对象')
    }
    const next = { ...this.options }
    if (options.show !== undefined) {
      if (typeof options.show !== 'boolean') throw new TypeError('skybox.show 必须是布尔值')
      next.show = options.show
    }
    if (options.sources !== undefined) {
      if (!options.sources || typeof options.sources !== 'object') {
        throw new TypeError('skybox.sources 必须包含六个方向的图片地址')
      }
      const sources: Record<string, string> = {}
      for (const key of SKYBOX_SOURCE_KEYS) {
        const value = (options.sources as Record<string, unknown>)[key]
        if (typeof value !== 'string' || value.length === 0) {
          throw new TypeError(`skybox.sources.${key} 必须是非空字符串`)
        }
        sources[key] = value
      }
      next.sources = sources as NonNullable<SkyboxSetOptions['sources']>
    }
    const scene = this.ctx.viewer.scene
    if (next.sources || !scene.skyBox) {
      const sources = next.sources ?? (scene.skyBox ? scene.skyBox.sources : undefined)
      if (sources) {
        scene.skyBox = new Cesium.SkyBox({ sources, show: next.show ?? true })
      }
    } else if (scene.skyBox) {
      scene.skyBox.show = next.show ?? scene.skyBox.show
    }
    this.options = toJsonValue<SkyboxSetOptions>(next, 'skybox options')
    this.ctx.bus.emit('skybox', 'change', { snapshot: this.get() })
  }

  get(): SkyboxSetOptions {
    this.ctx.assertAlive()
    const skyBox = this.ctx.viewer.scene.skyBox
    return {
      ...toJsonValue<SkyboxSetOptions>(this.options, 'skybox options'),
      ...(skyBox && skyBox.show !== undefined ? { show: skyBox.show } : {}),
    }
  }

  /** 更新天空盒配置（等价于 set，支持只传需要修改的字段，如 { show }） */
  update(patch: SkyboxSetOptions): void {
    this.set(patch)
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `skybox:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }
}
