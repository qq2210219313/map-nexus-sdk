import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

/**
 * 解析依赖文件路径。
 *
 * npm workspaces 默认会把依赖提升到仓库根的 node_modules，某些情况下又会
 * 嵌套在各自 workspace 下。这里从 fromDir 开始逐级向上查找，两种布局都兼容。
 */
export function resolveDependency(fromDir, ...segments) {
  let current = resolve(fromDir)
  while (true) {
    const candidate = resolve(current, 'node_modules', ...segments)
    if (existsSync(candidate)) return candidate
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  throw new Error(`未找到依赖 ${segments.join('/')}，请先在仓库根目录执行 npm install`)
}
