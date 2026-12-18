import type { EventHandler, LightingSetOptions } from '../types/public'
import type { SceneContext } from './context'

/** 光照管理（地图级，不进内容同步） */
export class LightingManager {
  private readonly ctx: SceneContext

  constructor(ctx: SceneContext) {
    this.ctx = ctx
  }

  set(options: LightingSetOptions): void {
    this.ctx.assertAlive()
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('lighting 参数必须是对象')
    }
    const allowed = new Set(['enableLighting', 'showGroundAtmosphere', 'globeShow'])
    for (const key of Object.keys(options)) {
      if (!allowed.has(key)) throw new TypeError(`lighting 不支持字段 "${key}"`)
      const value = (options as Record<string, unknown>)[key]
      if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`lighting.${key} 必须是布尔值`)
    }
    const globe = this.ctx.viewer.scene.globe
    if (options.enableLighting !== undefined) globe.enableLighting = options.enableLighting
    if (options.showGroundAtmosphere !== undefined) globe.showGroundAtmosphere = options.showGroundAtmosphere
    if (options.globeShow !== undefined) globe.show = options.globeShow
    this.ctx.bus.emit('lighting', 'change', { snapshot: this.get() })
  }

  get(): LightingSetOptions {
    this.ctx.assertAlive()
    const globe = this.ctx.viewer.scene.globe
    return {
      enableLighting: globe.enableLighting,
      showGroundAtmosphere: globe.showGroundAtmosphere,
      globeShow: globe.show,
    }
  }

  /** 更新光照配置（等价于 set，支持只传需要修改的字段） */
  update(patch: LightingSetOptions): void {
    this.set(patch)
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `lighting:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }
}
