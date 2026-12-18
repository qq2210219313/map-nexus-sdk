import * as Cesium from 'cesium'
import { resolveCesiumBaseUrl } from './cesiumBaseUrl'

export type ViewerOptions = ConstructorParameters<typeof Cesium.Viewer>[1]

function resolveContainer(container: string | HTMLElement): HTMLElement {
  if (typeof container === 'string') {
    const element = document.getElementById(container)
    if (!element) throw new Error(`找不到容器元素: #${container}`)
    return element
  }
  if (!container) throw new Error('container 不能为空')
  return container
}

/**
 * 默认 Viewer 配置：关闭官方 UI 控件，默认使用随包的 NaturalEarthII 离线底图，
 * 保证无网络、无 Ion Token 时也能看到地球。业务可通过 viewerOptions 覆盖。
 */
function buildViewerOptions(userOptions?: ViewerOptions): ViewerOptions {
  const options: Record<string, unknown> = {
    animation: false,
    timeline: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    shouldAnimate: false,
    ...(userOptions ?? {}),
  }

  if (options.baseLayer === undefined) {
    const providerPromise = Cesium.TileMapServiceImageryProvider.fromUrl(
      Cesium.buildModuleUrl('Assets/Textures/NaturalEarthII'),
    )
    options.baseLayer = Cesium.ImageryLayer.fromProviderAsync(providerPromise)
  }

  return options as ViewerOptions
}

/** 供 createViewer 与 createMap 共用的 Viewer 创建函数：同步创建，需先解析静态资源地址 */
export function createViewerInstance(
  container: string | HTMLElement,
  options: { cesiumBaseUrl?: string; viewerOptions?: ViewerOptions } = {},
): Cesium.Viewer {
  const element = resolveContainer(container)
  resolveCesiumBaseUrl(options.cesiumBaseUrl)
  return new Cesium.Viewer(element, buildViewerOptions(options.viewerOptions))
}
