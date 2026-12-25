import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveDependency } from '../../scripts/deps.mjs'

const root = resolve(import.meta.dirname, '..')
const errors = []
const checks = []

function check(label, fn) {
  try {
    const detail = fn()
    checks.push({ label, ok: true, detail })
  } catch (error) {
    checks.push({ label, ok: false, detail: error.message })
    errors.push(`${label}: ${error.message}`)
  }
}

function mustExist(path) {
  if (!existsSync(path)) throw new Error(`缺少文件 ${path}`)
  if (statSync(path).size === 0) throw new Error(`文件为空 ${path}`)
}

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

check('ESM 外部 Cesium 入口', () => mustExist(resolve(root, 'dist/index.mjs')))
check('CJS 外部 Cesium 入口', () => mustExist(resolve(root, 'dist/index.cjs')))
check('类型声明', () => mustExist(resolve(root, 'dist/index.d.ts')))
check('ESM 自包含入口', () => mustExist(resolve(root, 'dist/index.all.mjs')))
check('CJS 自包含入口', () => mustExist(resolve(root, 'dist/index.all.cjs')))
check('独立脚本入口', () => mustExist(resolve(root, 'dist/index.iife.js')))

for (const dir of ['Workers', 'Assets', 'ThirdParty', 'Widgets']) {
  check(`cesium-static/${dir}`, () => {
    const full = resolve(root, 'cesium-static', dir)
    if (!existsSync(full) || !statSync(full).isDirectory()) throw new Error('目录不存在')
    const count = countFiles(full)
    if (count === 0) throw new Error('目录为空')
    return `${count} 个文件`
  })
}
check('Widgets/widgets.css', () => mustExist(resolve(root, 'cesium-static/Widgets/widgets.css')))
check('静态资源版本清单', () => {
  const manifest = JSON.parse(readFileSync(resolve(root, 'cesium-static/manifest.json'), 'utf8'))
  const cesiumVersion = JSON.parse(readFileSync(resolveDependency(root, 'cesium', 'package.json'), 'utf8')).version
  if (manifest.cesiumVersion !== cesiumVersion) {
    throw new Error(`manifest 版本 ${manifest.cesiumVersion} 与已安装 Cesium ${cesiumVersion} 不一致`)
  }
  return `Cesium ${manifest.cesiumVersion}`
})

check('package.json exports 路径', () => {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
  const targets = new Set()
  const collect = (value) => {
    if (typeof value === 'string') targets.add(value)
    else if (value && typeof value === 'object') Object.values(value).forEach(collect)
  }
  collect(pkg.exports)
  collect(pkg.main)
  collect(pkg.module)
  collect(pkg.types)
  const missing = [...targets].filter((target) => !target.includes('*') && !existsSync(resolve(root, target)))
  if (missing.length) throw new Error(`导出目标不存在: ${missing.join(', ')}`)
  return `${targets.size} 个目标`
})

check('打包测试页面', () => {
  mustExist(resolve(root, 'tests/browser/packaging/esm.html'))
  mustExist(resolve(root, 'tests/browser/packaging/iife.html'))
})

for (const item of checks) {
  console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.label}${item.detail ? ` — ${item.detail}` : ''}`)
}

if (errors.length) {
  console.error(`\nverify-m0 失败：${errors.length} 项`)
  process.exit(1)
}
console.log(`\nverify-m0 通过：${checks.length} 项`)
