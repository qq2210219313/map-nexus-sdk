import * as Cesium from 'cesium'

/** 拾取屏幕位置对应的世界坐标；深度拾取不可用时依次回退到地球表面与命中对象位置 */
export function pickWorldPosition(
  viewer: Cesium.Viewer,
  windowPosition: Cesium.Cartesian2,
  picked: readonly unknown[],
): Cesium.Cartesian3 | undefined {
  const { scene, camera } = viewer
  try {
    const depth = scene.pickPosition(windowPosition)
    if (depth) return depth
  } catch {
    // pickPosition 需要 depthTexture 支持，失败时走地球表面拾取
  }
  const ray = camera.getPickRay(windowPosition)
  if (ray) {
    const globeHit = scene.globe.pick(ray, scene)
    if (globeHit) return globeHit
  }
  for (const item of picked) {
    const position = (item as { position?: unknown })?.position
    if (position && typeof position === 'object' && 'x' in position && 'y' in position && 'z' in position) {
      return position as Cesium.Cartesian3
    }
  }
  return undefined
}
