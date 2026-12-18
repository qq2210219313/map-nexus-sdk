/**
 * Cesium 静态资源地址解析。
 *
 * Cesium 通过 window.CESIUM_BASE_URL 定位 Workers / Assets / Widgets。
 * 优先级：调用方显式传入 > setCesiumBaseUrl 全局配置 > 自动推断 > 报错。
 */

let configuredBaseUrl: string | null = null

function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) throw new Error('cesiumBaseUrl 不能为空字符串')
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`
}

/** 设置全局 Cesium 静态资源地址（包布局约定：cesium-static/ 位于包根） */
export function setCesiumBaseUrl(url: string): void {
  configuredBaseUrl = normalizeBaseUrl(url)
  applyCesiumBaseUrl(configuredBaseUrl)
}

/** 获取通过 setCesiumBaseUrl 显式设置的地址，未设置时返回 null */
export function getCesiumBaseUrl(): string | null {
  return configuredBaseUrl
}

function applyCesiumBaseUrl(url: string): void {
  if (typeof window !== 'undefined') {
    ;(window as unknown as { CESIUM_BASE_URL?: string }).CESIUM_BASE_URL = url
  }
}

function inferBaseUrl(): string | null {
  // 1. script 标签 / IIFE：当前正在执行的脚本地址
  if (typeof document !== 'undefined') {
    const currentScript = document.currentScript as HTMLScriptElement | null
    if (currentScript?.src) {
      try {
        return new URL('../cesium-static/', currentScript.src).href
      } catch {
        // 继续尝试 ESM 推断
      }
    }
  }

  // 2. ESM：当前模块地址（通过字符串拼接避免 IIFE 构建直接报错）
  try {
    const meta = import.meta as ImportMeta & { url?: string }
    if (meta.url) {
      return new URL('../cesium-static/', meta.url).href
    }
  } catch {
    // 忽略，走报错
  }

  return null
}

/**
 * 解析并写入 window.CESIUM_BASE_URL。
 * 必须在创建 Viewer 之前调用。
 */
export function resolveCesiumBaseUrl(explicit?: string): string {
  const resolved =
    (explicit !== undefined ? normalizeBaseUrl(explicit) : null) ??
    configuredBaseUrl ??
    inferBaseUrl()

  if (!resolved) {
    throw new Error(
      '未提供 cesiumBaseUrl，且无法自动推断静态资源地址；请通过 createMap/createViewer 的 cesiumBaseUrl 选项或 setCesiumBaseUrl 传入。',
    )
  }

  applyCesiumBaseUrl(resolved)
  return resolved
}
