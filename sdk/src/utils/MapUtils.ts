import * as Cesium from 'cesium'
import type { Cartesian3Like, LngLatHeight } from '../types/public'
import { cartesianToLngLat, fromCartesian3Like, toCartesian3, toCartesian3Like } from './coord'

/** 坐标工具：经纬度/笛卡尔使用纯对象，不向业务暴露 Cesium 对象 */
export class MapUtils {
  constructor(
    private readonly viewer: Cesium.Viewer,
    private readonly assertAlive: () => void,
  ) {}

  lngLatToCartesian(lng: number, lat: number, height = 0): Cartesian3Like {
    if (![lng, lat, height].every((value) => typeof value === 'number' && Number.isFinite(value))) {
      throw new TypeError('lng/lat/height 必须是有限数字')
    }
    return toCartesian3Like(Cesium.Cartesian3.fromDegrees(lng, lat, height))
  }

  cartesianToLngLat(cartesian: Cartesian3Like): LngLatHeight {
    return cartesianToLngLat(fromCartesian3Like(cartesian))
  }

  /** 屏幕坐标 → 世界坐标，无命中时返回 null */
  screenToWorld(position: { x: number; y: number }): Cartesian3Like | null {
    this.assertAlive()
    const { scene, camera } = this.viewer
    const windowPosition = toWindowPosition(position)
    const ray = camera.getPickRay(windowPosition)
    if (!ray) return null
    const hit = scene.globe.pick(ray, scene)
    if (!hit) return null
    return toCartesian3Like(hit)
  }

  /** 世界坐标 → 屏幕坐标，位置在视锥外时返回 null */
  worldToScreen(cartesian: Cartesian3Like): { x: number; y: number } | null {
    this.assertAlive()
    const result = Cesium.SceneTransforms.worldToWindowCoordinates(
      this.viewer.scene,
      fromCartesian3Like(cartesian),
    )
    return result ? { x: result.x, y: result.y } : null
  }
}

function toWindowPosition(position: { x: number; y: number }): Cesium.Cartesian2 {
  if (!position || typeof position.x !== 'number' || typeof position.y !== 'number') {
    throw new TypeError('屏幕坐标必须是 { x, y }')
  }
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    throw new TypeError('屏幕坐标必须是有限数字')
  }
  return new Cesium.Cartesian2(position.x, position.y)
}
