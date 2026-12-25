/**
 * 工作区脚本编排（不依赖全局 npm 命令在 PATH 中，跨平台可用）：
 *   node scripts/workspace.mjs <task>
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveDependency } from './deps.mjs'

const root = resolve(import.meta.dirname, '..')
const sdkDir = resolve(root, 'sdk')
const demoDir = resolve(root, 'demo')

function run(label, args, cwd) {
  console.log(`\n===== ${label} =====`)
  const result = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' })
  if (result.status !== 0) {
    console.error(`[workspace] 步骤失败：${label} (exit ${result.status ?? result.signal})`)
    process.exit(result.status ?? 1)
  }
}

function sdkTypecheck() {
  run('SDK 类型检查', [resolveDependency(sdkDir, 'typescript', 'bin', 'tsc'), '--noEmit'], sdkDir)
}

function sdkUnit() {
  run('SDK 单元测试', [resolveDependency(sdkDir, 'vitest', 'vitest.mjs'), 'run'], sdkDir)
}

function sdkBuild() {
  run('构建 SDK', ['scripts/build.mjs'], sdkDir)
}

function sdkTestAll() {
  run('SDK 全量验收', ['scripts/test-all.mjs'], sdkDir)
}

function demoTypecheck() {
  run('Demo 类型检查', [resolveDependency(demoDir, 'typescript', 'bin', 'tsc'), '--noEmit'], demoDir)
}

function demoBuild() {
  demoTypecheck()
  run('构建 Demo', [resolveDependency(demoDir, 'vite', 'bin', 'vite.js'), 'build'], demoDir)
}

function demoSmoke() {
  run('Demo 浏览器冒烟', ['scripts/smoke.mjs'], demoDir)
}

function demoCheckInit() {
  run('Demo 初始化地图向导验收', ['scripts/check-init.mjs'], demoDir)
}

function benchmark() {
  run('性能基准（5000 实体）', ['scripts/smoke-benchmark.mjs'], sdkDir)
}

function benchmarkReal() {
  run('真实数据性能基准（ArcGIS 地形 + 3D Tiles）', ['scripts/smoke-benchmark.mjs', '--require-real'], sdkDir)
}

function sdkBuilt() {
  return (
    existsSync(resolve(sdkDir, 'dist/index.mjs')) &&
    existsSync(resolve(sdkDir, 'cesium-static/Widgets/widgets.css'))
  )
}

function ensureSdkBuilt() {
  if (!sdkBuilt()) sdkBuild()
}

function ensureDemoBuilt() {
  if (!existsSync(resolve(demoDir, 'dist/index.html'))) demoBuild()
}

const task = process.argv[2]

switch (task) {
  case 'dev':
    sdkBuild()
    run('启动 Demo 开发服务', [resolveDependency(demoDir, 'vite', 'bin', 'vite.js')], demoDir)
    break
  case 'build':
    sdkBuild()
    demoBuild()
    break
  case 'build:sdk':
    sdkBuild()
    break
  case 'build:demo':
    ensureSdkBuilt()
    demoBuild()
    break
  case 'preview':
    ensureSdkBuilt()
    ensureDemoBuilt()
    run('预览 Demo 构建产物', [resolveDependency(demoDir, 'vite', 'bin', 'vite.js'), 'preview'], demoDir)
    break
  case 'typecheck':
    sdkTypecheck()
    ensureSdkBuilt()
    demoTypecheck()
    break
  case 'test':
    sdkUnit()
    break
  case 'test:sdk':
    sdkTestAll()
    break
  case 'test:demo':
    sdkBuild()
    demoBuild()
    demoSmoke()
    demoCheckInit()
    break
  case 'test:all':
    sdkTestAll()
    demoBuild()
    demoSmoke()
    demoCheckInit()
    break
  case 'check:init':
    ensureDemoBuilt()
    demoCheckInit()
    break
  case 'benchmark':
    ensureSdkBuilt()
    benchmark()
    break
  case 'benchmark:real':
    ensureSdkBuilt()
    benchmarkReal()
    break
  default:
    console.error(`未知任务: ${String(task)}`)
    console.error(
      '可用任务: dev | build | build:sdk | build:demo | preview | typecheck | test | test:sdk | test:demo | test:all | check:init | benchmark | benchmark:real',
    )
    process.exit(1)
}
