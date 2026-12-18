/**
 * 性能基准：5000 个混合实体 + 地形 + 空 Tileset，测量创建/显隐/拾取/导出等耗时。
 * 结果受机器与浏览器渲染后端影响，仅作为回归对比参考。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const root = resolve(import.meta.dirname, '..')
const port = Number(process.env.PORT || 4319)
const requireReal = process.argv.includes('--require-real')
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean)
const executablePath = chromeCandidates.find((candidate) => existsSync(candidate))
if (!executablePath) {
  console.error('找不到 Chrome/Edge，请设置 CHROME_PATH')
  process.exit(1)
}

const server = spawn(process.execPath, [resolve(root, 'scripts/serve.mjs')], {
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
})
await new Promise((resolveReady, rejectReady) => {
  const timer = setTimeout(() => rejectReady(new Error('预览服务启动超时')), 10000)
  server.stdout.on('data', (chunk) => {
    if (String(chunk).includes('预览服务已启动')) {
      clearTimeout(timer)
      resolveReady()
    }
  })
  server.stderr.on('data', (chunk) => process.stderr.write(chunk))
  server.on('exit', (code) => rejectReady(new Error(`预览服务提前退出: ${code}`)))
})

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

let failed = false
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
  const pageErrors = []
  const consoleErrors = []
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.goto(`http://127.0.0.1:${port}/tests/browser/benchmark.html`, {
    waitUntil: 'load',
    timeout: 60000,
  })
  await page.waitForFunction(() => Boolean(window.__benchmarkResult || window.__benchmarkError), undefined, {
    timeout: 300000,
    polling: 1000,
  })
  const result = await page.evaluate(() => window.__benchmarkResult ?? null)
  const error = await page.evaluate(() => window.__benchmarkError ?? null)
  if (error) {
    console.log(`FAIL  benchmark — ${error}`)
    failed = true
  } else {
    console.log(JSON.stringify(result, null, 2))
    const real = result.realData ?? {}
    const terrain = real.terrain ?? {}
    const tileset = real.tileset ?? {}
    if (result.counts.total !== 5000 || result.counts.layerObjects !== 5000) {
      console.log('FAIL  benchmark — 实体数量不正确')
      failed = true
    } else {
      console.log(
        `PASS  benchmark — 创建 ${result.timings.createEntitiesMs.toFixed(1)}ms，显隐 ${result.timings.layerHideMs.toFixed(2)}/${result.timings.layerShowMs.toFixed(2)}ms，pick 平均 ${result.timings.pickAvgMs.toFixed(2)}ms，导出 ${result.timings.exportStateMs.toFixed(1)}ms / ${result.exportJsonKB}KB；真实数据：地形 ${terrain.type} tiles=${terrain.tilesLoaded}，tileset ${tileset.numberOfTilesLoaded}/${tileset.numberOfTilesTotal} tiles=${tileset.tilesLoaded}`,
      )
    }
    if (requireReal) {
      const realOk =
        terrain.type === 'arcgis' &&
        terrain.tilesLoaded === true &&
        tileset.ready === true &&
        tileset.tilesLoaded === true &&
        typeof tileset.numberOfTilesLoaded === 'number' &&
        tileset.numberOfTilesLoaded > 0
      if (!realOk) {
        console.log('FAIL  benchmark — 真实地形/3D Tiles 未完成加载')
        failed = true
      }
    }
    const artifactDir = resolve(root, 'artifacts')
    mkdirSync(artifactDir, { recursive: true })
    writeFileSync(resolve(artifactDir, 'benchmark-result.json'), JSON.stringify(result, null, 2) + '\n')
  }
  if (pageErrors.length) {
    console.log(`pageerrors:\n${pageErrors.join('\n')}`)
    failed = true
  }
  if (consoleErrors.length) console.log(`console.error（${consoleErrors.length}）:\n${consoleErrors.slice(0, 8).join('\n')}`)
  await page.close()
} catch (error) {
  failed = true
  console.log(`FAIL  benchmark — ${error.message}`)
} finally {
  await browser.close()
  server.kill()
}
process.exit(failed ? 1 : 0)
