/**
 * 打包链路浏览器验收：启动本地静态服务，用系统 Chrome 打开打包测试页，
 * 验证独立脚本（IIFE）与 ESM 自包含入口都能创建 Viewer 并渲染，并截图留档。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const root = resolve(import.meta.dirname, '..')
const port = Number(process.env.PORT || 4317)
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

const pages = [
  { name: 'iife', url: '/tests/browser/packaging/iife.html' },
  { name: 'esm', url: '/tests/browser/packaging/esm.html' },
]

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
const artifactDir = resolve(root, 'artifacts')
mkdirSync(artifactDir, { recursive: true })

for (const target of pages) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 683 } })
  const pageErrors = []
  const consoleErrors = []
  const failedRequests = []
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('requestfailed', (request) => failedRequests.push(`${request.url()} :: ${request.failure()?.errorText}`))

  try {
    await page.goto(`http://127.0.0.1:${port}${target.url}`, { waitUntil: 'load', timeout: 60000 })
    await page.waitForFunction(
      () => {
        const viewer = window.viewer
        return Boolean(viewer && viewer.scene && viewer.scene.globe && viewer.scene.globe.tilesLoaded)
      },
      undefined,
      { timeout: 60000 },
    )
    await page.waitForTimeout(2500)
    const info = await page.evaluate(() => {
      const viewer = window.viewer
      const canvas = viewer?.scene?.canvas
      return {
        hasViewer: Boolean(viewer),
        destroyed: viewer?.isDestroyed?.() ?? null,
        canvasWidth: canvas?.width ?? 0,
        canvasHeight: canvas?.height ?? 0,
        renderedFrames: viewer?.scene?.frameState?.frameNumber ?? 0,
        baseUrl: window.CESIUM_BASE_URL ?? null,
        sdkVersion: window.CesiumSdk?.version ?? null,
      }
    })
    const screenshot = resolve(artifactDir, `packaging-${target.name}.png`)
    await page.screenshot({ path: screenshot })
    const ok = info.hasViewer && !info.destroyed && info.canvasWidth > 0 && info.renderedFrames > 0 && pageErrors.length === 0
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${target.name} — ${JSON.stringify(info)}`)
    if (pageErrors.length) console.log(`  pageerror: ${pageErrors.join(' | ')}`)
    if (consoleErrors.length) console.log(`  console.error: ${consoleErrors.slice(0, 3).join(' | ')}`)
    if (failedRequests.length) console.log(`  requestfailed: ${failedRequests.slice(0, 3).join(' | ')}`)
    if (!ok) failed = true
  } catch (error) {
    failed = true
    console.log(`FAIL  ${target.name} — ${error.message}`)
    if (pageErrors.length) console.log(`  pageerror: ${pageErrors.join(' | ')}`)
    if (consoleErrors.length) console.log(`  console.error: ${consoleErrors.slice(0, 3).join(' | ')}`)
    if (failedRequests.length) console.log(`  requestfailed: ${failedRequests.slice(0, 3).join(' | ')}`)
  } finally {
    await page.close()
  }
}

await browser.close()
server.kill()
process.exit(failed ? 1 : 0)
