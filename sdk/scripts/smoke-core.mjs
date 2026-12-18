/**
 * 浏览器核心验收：启动本地服务，用系统 Chrome 打开 tests/browser/core-harness.html，
 * 运行 window.runCoreChecks() 并输出每一步结果。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const root = resolve(import.meta.dirname, '..')
const port = Number(process.env.PORT || 4318)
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

const page = await browser.newPage({ viewport: { width: 1024, height: 1000 } })
const pageErrors = []
const failedRequests = []
const consoleErrors = []
page.on('pageerror', (error) => pageErrors.push(String(error)))
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text())
})
page.on('requestfailed', (request) => failedRequests.push(`${request.url()} :: ${request.failure()?.errorText}`))

let failed = false
try {
  await page.goto(`http://127.0.0.1:${port}/tests/browser/core-harness.html`, { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => typeof window.runCoreChecks === 'function', undefined, { timeout: 30000 })
  const results = await page.evaluate(() => window.runCoreChecks())
  for (const result of results) {
    console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${result.name}`)
    if (!result.ok) {
      console.log(`  ${result.error}`)
      failed = true
    }
  }
  await page.screenshot({ path: resolve(root, 'artifacts', 'core-harness.png'), fullPage: false })
} catch (error) {
  failed = true
  console.log(`FAIL  浏览器验收异常 — ${error.message}`)
} finally {
  if (pageErrors.length) {
    console.log(`pageerrors:\n${pageErrors.join('\n')}`)
    failed = true
  }
  if (consoleErrors.length) console.log(`console.error（${consoleErrors.length}）:\n${consoleErrors.slice(0, 10).join('\n')}`)
  if (failedRequests.length) console.log(`requestfailed:\n${failedRequests.slice(0, 10).join('\n')}`)
  mkdirSync(resolve(root, 'artifacts'), { recursive: true })
  await browser.close()
  server.kill()
}
process.exit(failed ? 1 : 0)
