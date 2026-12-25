import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { resolveDependency } from '../../scripts/deps.mjs'

const root = resolve(import.meta.dirname, '..')
const steps = [
  ['清理产物', ['scripts/clean.mjs']],
  ['tsup 构建', [resolveDependency(root, 'tsup', 'dist', 'cli-default.js')]],
  ['复制 Cesium 静态资源', ['scripts/copy-cesium-static.mjs']],
]

for (const [label, args] of steps) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`[sdk build] 步骤失败：${label}`)
    process.exit(result.status ?? 1)
  }
}
