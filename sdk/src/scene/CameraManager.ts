import * as Cesium from 'cesium'
import type { CameraInfo, CameraViewOptions, EventHandler } from '../types/public'
import type { SceneContext } from './context'

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** 相机管理：只读写业务描述（经纬高+角度），不暴露 Cesium 对象 */
export class CameraManager {
  private readonly ctx: SceneContext
  private readonly removeChanged: () => void
  private lastEmitAt = 0

  constructor(ctx: SceneContext) {
    this.ctx = ctx
    this.removeChanged = ctx.viewer.camera.changed.addEventListener(() => this.emitChange())
    ctx.onDestroy(() => this.removeChanged())
  }

  get(): CameraInfo {
    this.ctx.assertAlive()
    const camera = this.ctx.viewer.camera
    const cartographic = camera.positionCartographic
    return {
      lng: Cesium.Math.toDegrees(cartographic.longitude),
      lat: Cesium.Math.toDegrees(cartographic.latitude),
      height: cartographic.height,
      heading: Cesium.Math.toDegrees(camera.heading),
      pitch: Cesium.Math.toDegrees(camera.pitch),
      roll: Cesium.Math.toDegrees(camera.roll),
    }
  }

  setView(options: CameraViewOptions = {}): void {
    this.ctx.assertAlive()
    const view = this.resolveView(options)
    this.ctx.viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(view.lng, view.lat, view.height),
      orientation: {
        heading: Cesium.Math.toRadians(view.heading),
        pitch: Cesium.Math.toRadians(view.pitch),
        roll: Cesium.Math.toRadians(view.roll),
      },
    })
  }

  flyTo(options: CameraViewOptions = {}): void {
    this.ctx.assertAlive()
    const view = this.resolveView(options)
    const target = {
      destination: Cesium.Cartesian3.fromDegrees(view.lng, view.lat, view.height),
      orientation: {
        heading: Cesium.Math.toRadians(view.heading),
        pitch: Cesium.Math.toRadians(view.pitch),
        roll: Cesium.Math.toRadians(view.roll),
      },
    }
    const duration = options.duration
    if (duration !== undefined) {
      if (!isFiniteNumber(duration) || duration < 0) throw new TypeError('duration 必须是非负有限数字')
      this.ctx.viewer.camera.flyTo({ ...target, duration })
    } else {
      this.ctx.viewer.camera.flyTo(target)
    }
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `camera:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  private emitChange(): void {
    const throttle = this.ctx.config.get('cameraChangeThrottleMs')
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (throttle > 0 && now - this.lastEmitAt < throttle) return
    if (!this.ctx.bus.hasListeners('camera', 'change')) return
    this.lastEmitAt = now
    this.ctx.bus.emit('camera', 'change', { snapshot: this.get() })
  }

  private resolveView(options: CameraViewOptions): CameraInfo {
    const current = this.get()
    const merged: CameraInfo = {
      lng: options.lng ?? current.lng,
      lat: options.lat ?? current.lat,
      height: options.height ?? current.height,
      heading: options.heading ?? current.heading,
      pitch: options.pitch ?? current.pitch,
      roll: options.roll ?? current.roll,
    }
    for (const key of Object.keys(merged) as Array<keyof CameraInfo>) {
      if (!isFiniteNumber(merged[key])) throw new TypeError(`相机参数 ${key} 必须是有限数字`)
    }
    if (merged.lng < -180 || merged.lng > 180) throw new RangeError('lng 必须在 [-180, 180] 之间')
    if (merged.lat < -90 || merged.lat > 90) throw new RangeError('lat 必须在 [-90, 90] 之间')
    return merged
  }
}

export type { CameraViewOptions }
