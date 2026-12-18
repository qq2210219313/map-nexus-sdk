/** 依次执行：类型检查 → 单元测试 → 构建 → 产物校验 → 浏览器验收 */
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const steps = [
  ['类型检查', ['node_modules/typescript/bin/tsc', '--noEmit']],
  ['单元测试', ['node_modules/vitest/vitest.mjs', 'run']],
  ['清理', ['scripts/clean.mjs']],
  ['构建', ['node_modules/tsup/dist/cli-default.js']],
  ['复制 Cesium 静态资源', ['scripts/copy-cesium-static.mjs']],
  ['产物校验', ['scripts/verify-m0.mjs']],
  ['打包链路浏览器验收', ['scripts/smoke-browser.mjs']],
  ['核心功能浏览器验收', ['scripts/smoke-core.mjs']],
]

for (const [label, args] of steps) {
  console.log(`\n===== ${label} =====`)
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`\n[test-all] 步骤失败：${label} (exit ${result.status ?? result.signal})`)
    process.exit(result.status ?? 1)
  }
}
console.log('\n[test-all] 全部通过')
