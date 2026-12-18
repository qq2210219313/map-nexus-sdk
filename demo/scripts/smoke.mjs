/**
 * Demo 浏览器冒烟：服务 demo/dist，验证双图正常渲染、A↔B 同步、UI 新增对象可同步。
 * 运行前需先构建 SDK 与 Demo。
 */
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const demoRoot = resolve(import.meta.dirname, '..')
const distDir = resolve(demoRoot, 'dist')
const port = Number(process.env.PORT || 4174)

if (!existsSync(join(distDir, 'index.html'))) {
  console.error('未找到 demo/dist，请先执行 pnpm build:demo')
  process.exit(1)
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
    let pathname = decodeURIComponent(url.pathname)
    if (pathname === '/') pathname = '/index.html'
    const file = normalize(join(distDir, pathname))
    if (!file.startsWith(distDir)) {
      res.writeHead(403).end('forbidden')
      return
    }
    const info = await stat(file)
    if (info.isDirectory()) {
      res.writeHead(404).end('not found')
      return
    }
    const data = await readFile(file)
    res.writeHead(200, { 'content-type': MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404).end('not found')
  }
})
await new Promise((resolveListen, rejectListen) => {
  server.once('error', rejectListen)
  server.listen(port, '127.0.0.1', resolveListen)
})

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
  server.close()
  process.exit(1)
}

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

let failed = false
let page
try {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const pageErrors = []
  const consoleErrors = []
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__demoReady === true || Boolean(window.__demoError), undefined, {
    timeout: 90000,
  })
  const bootError = await page.evaluate(() => window.__demoError ?? null)
  if (bootError) throw new Error(`Demo 初始化失败: ${bootError}`)

  await page.waitForFunction(
    () => {
      const state = window.demo?.getState?.()
      if (!state) return false
      const frames = (map) =>
        map.getViewer().scene.frameState?.frameNumber ?? 0
      return frames(window.demo.mapA) > 5 && frames(window.demo.mapB) > 5
    },
    undefined,
    { timeout: 60000 },
  )

  const before = await page.evaluate(() => window.demo.getState())
  if (before.aObjects <= 0) throw new Error('A 端初始场景对象为空')
  if (before.aObjects !== before.bObjects) {
    throw new Error(`初始对象数不同步: A=${before.aObjects}, B=${before.bObjects}`)
  }
  if (before.aMainLayer !== before.bMainLayer) {
    throw new Error(`初始主图层不同步: A=${before.aMainLayer}, B=${before.bMainLayer}`)
  }

  await page.click('#btn-add-point')
  await page.waitForFunction(
    (expected) => {
      const state = window.demo?.getState?.()
      return Boolean(state && state.aObjects === expected && state.bObjects === expected)
    },
    before.aObjects + 1,
    { timeout: 10000 },
  )
  const after = await page.evaluate(() => window.demo.getState())
  if (after.aObjects !== before.aObjects + 1 || after.bObjects !== before.bObjects + 1) {
    throw new Error(`UI 新增点未同步: A=${after.aObjects}, B=${after.bObjects}`)
  }
  if (after.changeCount <= before.changeCount) throw new Error('onChange 未记录同步变更')

  await page.click('#toggle-cluster')
  await page.waitForFunction(
    () => {
      const { mapA: a, mapB: b } = window.demo
      const main = a.layer.getMain()
      return (
        main === b.layer.getMain() &&
        a.layer.getClustering(main).enabled === true &&
        b.layer.getClustering(main).enabled === true
      )
    },
    undefined,
    { timeout: 10000 },
  )

  const screenshot = resolve(demoRoot, 'artifacts/demo.png')
  mkdirSync(resolve(demoRoot, 'artifacts'), { recursive: true })
  await page.screenshot({ path: screenshot })

  console.log(
    `PASS  demo — A=${after.aObjects}, B=${after.bObjects}, changes=${after.changeCount}, layers=${after.aLayers.length}`,
  )
  if (pageErrors.length) {
    console.log(`pageerrors:\n${pageErrors.join('\n')}`)
    failed = true
  }
  if (consoleErrors.length) {
    console.log(`console.error（${consoleErrors.length}）:\n${consoleErrors.slice(0, 8).join('\n')}`)
  }
} catch (error) {
  failed = true
  console.log(`FAIL  demo — ${error.message}`)
} finally {
  await page?.close().catch(() => {})
  await browser.close()
  server.close()
}
process.exit(failed ? 1 : 0)
