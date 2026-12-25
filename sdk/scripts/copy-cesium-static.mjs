import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveDependency } from '../../scripts/deps.mjs'

const root = resolve(import.meta.dirname, '..')
const cesiumBuild = resolveDependency(root, 'cesium', 'Build', 'Cesium')
const target = resolve(root, 'cesium-static')
const requiredDirs = ['Workers', 'Assets', 'ThirdParty', 'Widgets']

function countFiles(dir) {
  let count = 0
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = resolve(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else count += 1
    }
  }
  walk(dir)
  return count
}

function assertNonEmptyDir(dir, label) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new Error(`cesium-static 校验失败：缺少目录 ${label}`)
  }
  if (countFiles(dir) === 0) throw new Error(`cesium-static 校验失败：目录为空 ${label}`)
}

if (!existsSync(cesiumBuild)) {
  throw new Error(`找不到 Cesium 构建目录：${cesiumBuild}，请先安装依赖`)
}

mkdirSync(target, { recursive: true })
for (const dir of requiredDirs) {
  const src = resolve(cesiumBuild, dir)
  assertNonEmptyDir(src, dir)
  cpSync(src, resolve(target, dir), { recursive: true })
}

if (!existsSync(resolve(target, 'Widgets/widgets.css'))) {
  throw new Error('cesium-static 校验失败：缺少 Widgets/widgets.css')
}

// 保留 Cesium 的许可证文件
const license = resolveDependency(root, 'cesium', 'LICENSE.md')
if (existsSync(license)) {
  cpSync(license, resolve(target, 'LICENSE.md'))
}

const version = JSON.parse(readFileSync(resolveDependency(root, 'cesium', 'package.json'), 'utf8')).version
writeFileSync(
  resolve(target, 'manifest.json'),
  JSON.stringify({ cesiumVersion: version, generatedAt: new Date().toISOString() }, null, 2) + '\n',
)

console.log(`[copy-cesium-static] Cesium ${version} 静态资源已输出到 cesium-static/`)
