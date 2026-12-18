import * as Cesium from 'cesium'
import { createViewerInstance, type ViewerOptions } from './viewer'

export interface CreateViewerOptions {
  /** Cesium 静态资源目录（Workers/Assets/ThirdParty/Widgets）的 URL */
  cesiumBaseUrl?: string
  /** 透传给 Cesium.Viewer 的选项 */
  viewerOptions?: ViewerOptions
}

/**
 * M0 极简入口：直接返回原生 Cesium.Viewer。
 * @deprecated 请使用 createMap()；该入口仅用于确认打包链路和快速验证。
 */
export function createViewer(
  container: string | HTMLElement,
  options: CreateViewerOptions = {},
): Cesium.Viewer {
  return createViewerInstance(container, options)
}
