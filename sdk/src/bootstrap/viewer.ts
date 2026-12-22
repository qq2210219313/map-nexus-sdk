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
 * 保证无网络、无 Ion Token 时也能看到地球。
 *
 * 默认只保留地图画布：版权信息（Cesium ion Logo / 数据署名）与署名弹层被放进
 * 未挂载到文档的容器，Cesium 自动创建的空工具条/版权栏也会在创建后移除。
 * 业务可通过 viewerOptions 覆盖（例如 homeButton: true 恢复控件，
 * creditContainer: '#credits' 恢复版权信息展示）。
 */
function buildViewerOptions(userOptions?: ViewerOptions): ViewerOptions {
  const user = (userOptions ?? {}) as Record<string, unknown>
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
    ...user,
  }

  if (options.baseLayer === undefined) {
    const providerPromise = Cesium.TileMapServiceImageryProvider.fromUrl(
      Cesium.buildModuleUrl('Assets/Textures/NaturalEarthII'),
    )
    options.baseLayer = Cesium.ImageryLayer.fromProviderAsync(providerPromise)
  }

  if (user.creditContainer === undefined) {
    options.creditContainer = document.createElement('div')
    if (user.creditViewport === undefined) {
      options.creditViewport = document.createElement('div')
    }
  }

  return options as ViewerOptions
}

/**
 * 移除 Cesium.Viewer 必定创建、但默认为空的工具条与版权栏容器，
 * 让地图容器内只剩画布和必要的包裹节点。
 * 仅移除空容器：业务通过 viewerOptions 开启内置控件后，对应容器会被保留。
 */
function stripEmptyViewerChrome(viewer: Cesium.Viewer): void {
  const root = Array.from(viewer.container.children).find((element) =>
    element.classList.contains('cesium-viewer'),
  )
  if (!root) return

  const removed: Array<{ node: Element; next: Node | null }> = []
  for (const className of ['cesium-viewer-toolbar', 'cesium-viewer-bottom']) {
    const node = Array.from(root.children).find((element) => element.classList.contains(className))
    if (!node || node.children.length > 0 || (node.textContent ?? '').trim() !== '') continue
    removed.push({ node, next: node.nextSibling })
    node.remove()
  }
  if (removed.length === 0) return

  // Cesium 的 Viewer.destroy() 会直接从根节点移除 _toolbar，因此销毁前要先还原被拿掉的空容器，
  // 否则 destroy() 会抛 NotFoundError，导致场景和 WebGL 资源无法释放。
  const originalDestroy = viewer.destroy
  viewer.destroy = () => {
    if (removed.length > 0) {
      for (const { node, next } of removed) {
        if (next && next.parentNode === root) root.insertBefore(node, next)
        else root.appendChild(node)
      }
      removed.length = 0
    }
    return originalDestroy.call(viewer)
  }
}

/** 供 createViewer 与 createMap 共用的 Viewer 创建函数：同步创建，需先解析静态资源地址 */
export function createViewerInstance(
  container: string | HTMLElement,
  options: { cesiumBaseUrl?: string; viewerOptions?: ViewerOptions } = {},
): Cesium.Viewer {
  const element = resolveContainer(container)
  resolveCesiumBaseUrl(options.cesiumBaseUrl)
  const viewer = new Cesium.Viewer(element, buildViewerOptions(options.viewerOptions))
  stripEmptyViewerChrome(viewer)
  return viewer
}
