/**
 * 「初始化地图」向导专项验收：
 * 菜单顺序 → 56 个字段全展示 → 只读代码 → 预设 / 校验 → 应用重建 → 失败回滚 → 极简预设。
 * 运行前需要 demo/dist（npm run build:demo）。
 */
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const demoRoot = resolve(import.meta.dirname, '..')
const distDir = resolve(demoRoot, 'dist')
const artifactDir = resolve(demoRoot, 'artifacts')
const port = Number(process.env.CHECK_PORT || 4175)
const SKIP_APPLY = process.env.CHECK_INIT_APPLY === '0'

if (!existsSync(join(distDir, 'index.html'))) {
  console.error('未找到 demo/dist，请先执行 npm run build:demo')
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
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.b3dm': 'application/octet-stream',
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
    res.writeHead(200, { 'content-type': MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' })
    res.end(await readFile(file))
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

const assert = (condition, message) => {
  if (!condition) throw new Error(message)
}

let page
let failed = false
try {
  mkdirSync(artifactDir, { recursive: true })
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(120000)
  const pageErrors = []
  const consoleErrors = []
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  const waitForIdle = async (status = 'ok') => {
    await page.waitForFunction(
      (expected) => {
        const state = window.demo?.getState?.()
        return Boolean(state && !state.running && state.lastRunStatus === expected)
      },
      status,
      { timeout: 120000 },
    )
  }
  const runExample = async (id) => {
    await page.evaluate((methodId) => { void window.demo.selectMethod(methodId) }, id)
    await page.waitForFunction(
      (methodId) => {
        const state = window.demo?.getState?.()
        return Boolean(state && state.activeMethodId === methodId && !state.running && state.lastRunStatus === 'ok' && state.objectCount >= 20)
      },
      id,
      { timeout: 120000 },
    )
  }
  const applyDraft = async () => {
    await page.evaluate(() => { window.__beforeMap = window.demo.map })
    await page.locator('#btn-init-apply').click()
    await page.waitForFunction(() => {
      const state = window.demo.getState()
      return !state.running && state.lastRunStatus === 'ok' && !state.initDirty && window.demo.map !== window.__beforeMap
    }, undefined, { timeout: 120000 })
  }
  const openInitFromOtherDemo = async () => {
    await page.evaluate(() => { window.__initSwitchFromMap = window.demo.map })
    await page.evaluate(() => { void window.demo.selectMethod('createMap.init') })
    await page.waitForFunction(() => {
      const state = window.demo.getState()
      return (
        state.activeMethodId === 'createMap.init' &&
        state.viewMode === 'config' &&
        !state.running &&
        state.objectCount === 0 &&
        state.layerCount === 1 &&
        window.demo.map !== window.__initSwitchFromMap &&
        window.__initSwitchFromMap.isDestroyed()
      )
    }, undefined, { timeout: 120000 })
  }

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__demoReady === true || Boolean(window.__demoError), undefined, { timeout: 120000 })
  const bootError = await page.evaluate(() => window.__demoError ?? null)
  if (bootError) throw new Error(`Demo 初始化失败: ${bootError}`)
  await waitForIdle()

  // 首次打开路由地址：默认进入初始化地图，地图是刚创建好的纯地球，没有点示例对象。
  const bootState = await page.evaluate(() => window.demo.getState())
  assert(
    bootState.activeMethodId === 'createMap.init',
    `首次打开路由地址应默认进入初始化地图: ${bootState.activeMethodId}`,
  )
  assert(bootState.viewMode === 'config', `首次打开路由地址应展示初始化配置: ${bootState.viewMode}`)
  assert(bootState.objectCount === 0 && bootState.layerCount === 1, '首次打开路由地址应为 0 业务对象的纯地球')

  // config.js 是唯一默认地址来源：底图 provider 与默认地形必须来自 window.DEMO_CONFIG。
  const configInfo = await page.evaluate(() => {
    const config = window.DEMO_CONFIG
    const viewer = window.demo.map.getViewer()
    const provider = viewer.imageryLayers.get(0)?.imageryProvider
    return {
      tileUrl: config.tile.url,
      providerUrl: String(provider?.url ?? provider?._resource?.url ?? ''),
      elevation: config.elevation,
      terrain: window.demo.map.terrain.get(),
      terrainProviderName: viewer.terrainProvider?.constructor?.name ?? '',
      imageryLayers: viewer.imageryLayers.length,
    }
  })
  assert(configInfo.imageryLayers === 1 && configInfo.providerUrl.includes(configInfo.tileUrl), `默认底图没有使用 config.js 的 tile: ${configInfo.providerUrl}`)
  assert(configInfo.terrain?.type === configInfo.elevation.type, `默认地形没有使用 config.js 的 elevation: ${JSON.stringify(configInfo.terrain)}`)
  assert(
    Boolean(configInfo.terrain?.requestVertexNormals) === Boolean(configInfo.elevation.requestVertexNormals) &&
      Boolean(configInfo.terrain?.requestWaterMask) === Boolean(configInfo.elevation.requestWaterMask),
    '默认地形的法线 / 水面掩膜开关与 config.js 不一致',
  )

  // 目录顺序与入口：地图核心合并初始化地图并排在第一位，内容分类已改名。
  const nav = await page.evaluate(() => {
    const firstCategory = document.querySelector('.tree-category')
    return {
      categoryIds: [...document.querySelectorAll('.tree-category')].map((item) => item.dataset.categoryId),
      firstCategoryTitle: firstCategory?.querySelector('.category-title')?.textContent ?? '',
      firstModuleIds: [...(firstCategory?.querySelectorAll('.module-toggle') ?? [])].map((item) => item.dataset.moduleId),
      contentCategoryTitle: document.querySelector('.tree-category[data-category-id="content"] .category-title')?.textContent ?? '',
      initExpanded: document
        .querySelector('.tree-category[data-category-id="core"] .module-toggle[data-module-id="core:createMap"]')
        ?.getAttribute('aria-expanded'),
      initMethodVisible: Boolean(document.querySelector('.method-item[data-method-id="createMap.init"]')?.getBoundingClientRect().height),
    }
  })
  assert(
    nav.categoryIds.join(',') === 'core,content,scene,input',
    `分类顺序应为合并后的地图核心第一: ${nav.categoryIds.join(',')}`,
  )
  assert(nav.firstCategoryTitle === '地图核心', `第一分类应为地图核心: ${nav.firstCategoryTitle}`)
  assert(nav.firstModuleIds.join(',') === 'core:createMap,core:map', `地图核心应包含初始化与门面两个模块: ${nav.firstModuleIds.join(',')}`)
  assert(nav.contentCategoryTitle === '地图内容', `内容分类应改名为地图内容: ${nav.contentCategoryTitle}`)
  assert(nav.initExpanded === 'true' && nav.initMethodVisible, '地图核心分类与初始化入口默认应展开可见')

  await page.click('.method-item[data-method-id="createMap.init"]')
  await page.waitForFunction(() => window.demo.getState().activeMethodId === 'createMap.init' && window.demo.getState().viewMode === 'config')
  await page.waitForTimeout(250)

  const wizard = await page.evaluate(() => {
    const state = window.demo.getState()
    const cards = [...document.querySelectorAll('.init-param-card')]
    return {
      cards: cards.length,
      viewerCards: document.querySelectorAll('.init-param-card[data-init-param^="viewerOptions."]').length,
      codeOnly: document.querySelectorAll('.init-param-card.kind-code').length,
      toggles: document.querySelectorAll('.init-switch input').length,
      selects: document.querySelectorAll('.init-select').length,
      numbers: document.querySelectorAll('.init-input[type="number"]').length,
      missingDescription: cards.filter((card) => !card.querySelector('.init-param-description')?.textContent?.trim()).length,
      missingMeta: cards.filter((card) => !card.querySelector('.init-param-meta code')?.textContent?.trim()).length,
      keys: cards.map((card) => card.dataset.initParam),
      paramCount: state.initParamCount,
      viewerParamCount: state.initViewerParamCount,
      dirty: state.initDirty,
      preset: state.initPresetId,
      viewMode: state.viewMode,
      initVisible: !document.getElementById('init-view')?.hidden,
      code: state.code,
      editorReadonly: document.querySelector('.cm-content')?.getAttribute('aria-readonly'),
      applyDisabled: document.getElementById('btn-init-apply')?.disabled,
      groupTitles: [...document.querySelectorAll('.init-group .init-section-copy h3')].map((item) => item.textContent),
      capabilityItems: document.querySelectorAll('.init-capability-item').length,
    }
  })
  assert(wizard.cards === 56 && wizard.paramCount === 56, `应展示 56 个末级字段: ${wizard.cards}`)
  assert(wizard.viewerCards === 48 && wizard.viewerParamCount === 48, `应展示 48 个 Viewer 选项: ${wizard.viewerCards}`)
  assert(wizard.codeOnly === 14, `应明确标出 14 个代码接入字段: ${wizard.codeOnly}`)
  assert(wizard.missingDescription === 0 && wizard.missingMeta === 0, '每个参数都必须有说明、类型与默认值')
  for (const key of [
    'container', 'clientId', 'cesiumBaseUrl',
    'config.maxEntitiesPerLayer', 'config.maxLayers', 'config.visibilitySwitchThresholdMs', 'config.cameraChangeThrottleMs', 'config.clockChangeThrottleMs',
    'viewerOptions.animation', 'viewerOptions.baseLayerPicker', 'viewerOptions.geocoder', 'viewerOptions.baseLayer', 'viewerOptions.terrainProvider',
    'viewerOptions.globe', 'viewerOptions.requestRenderMode', 'viewerOptions.msaaSamples',
  ]) {
    assert(wizard.keys.includes(key), `初始化参数总览缺少 ${key}`)
  }
  assert(wizard.dirty === false && wizard.preset === 'atlas', '默认应处于「当前演示」预设且没有未应用修改')
  assert(wizard.initVisible && wizard.viewMode === 'config', '点击入口后应打开初始化配置视图')
  assert(wizard.editorReadonly === 'true', '初始化方法的生成代码必须是只读')
  assert(wizard.applyDisabled === false, '有效配置应允许应用')
  assert(wizard.code.includes('createMap({') && wizard.code.includes('clientId: \'method-atlas\'') && wizard.code.includes('msaaSamples: 4'), '生成代码缺少初始化参数')
  assert(wizard.capabilityItems >= 19, '初始化后的能力清单不完整')
  const loopWhileConfig = await page.evaluate(() => window.demo.map.getViewer().useDefaultRenderLoop)
  assert(loopWhileConfig === false, '初始化配置页没有暂停 Cesium 默认渲染循环，后台 WebGL 会继续消耗性能导致输入发卡')
  await page.screenshot({ path: resolve(artifactDir, 'init-check.png') })

  // 只读代码：真实键盘输入不改变生成结果。
  const codeBefore = wizard.code
  await page.locator('.cm-content').click()
  await page.keyboard.type('SHOULD_NOT_EDIT')
  await page.waitForTimeout(120)
  assert((await page.evaluate(() => window.demo.getState().code)) === codeBefore, '初始化配置的代码编辑器不应允许手改')

  // 预设只改草稿，不重建地图。
  await page.evaluate(() => { window.__beforeMap = window.demo.map })
  await page.click('[data-init-preset="performance"]')
  await page.waitForFunction(() => window.demo.getState().initPresetId === 'performance' && window.demo.getState().initDirty)
  const presetDraft = await page.evaluate(() => ({
    scene3DOnly: document.querySelector('[data-init-input="viewerOptions.scene3DOnly"]')?.checked,
    samples: document.querySelector('[data-init-input="viewerOptions.msaaSamples"]')?.value,
    stillSameMap: window.demo.map === window.__beforeMap,
  }))
  assert(presetDraft.scene3DOnly === true && presetDraft.samples === '1', '性能优先预设没有正确带入表单')
  assert(presetDraft.stillSameMap, '选择预设不应立即重建地图')
  await page.click('[data-init-preset="atlas"]')
  await page.waitForFunction(() => window.demo.getState().initPresetId === 'atlas' && !window.demo.getState().initDirty)

  // 非法值：原地报错，禁用应用，不销毁当前地图。
  await page.evaluate(() => { window.__beforeInvalid = window.demo.map })
  await page.locator('[data-init-input="clientId"]').fill('bad client')
  await page.waitForFunction(() => window.demo.getState().lastRunStatus === 'error')
  const invalid = await page.evaluate(() => ({
    message: window.demo.getState().lastRunMessage,
    applyDisabled: document.getElementById('btn-init-apply')?.disabled,
    inlineError: document.querySelector('[data-init-error-for="clientId"]')?.textContent ?? '',
    sameMap: window.demo.map === window.__beforeInvalid,
    oldAlive: !window.__beforeInvalid.isDestroyed(),
  }))
  assert(invalid.applyDisabled && invalid.inlineError.includes('空白字符') && invalid.message.includes('空白字符'), 'clientId 非法时应展示就地错误并禁用应用')
  assert(invalid.sameMap && invalid.oldAlive, '校验失败时不应销毁现有地图')
  await page.locator('[data-init-input="clientId"]').fill('method-atlas')

  if (!SKIP_APPLY) {
    // 修改可序列化配置并应用：重建 Viewer，新配置进入运行时配置中心。
    await page.locator('[data-init-input="clientId"]').fill('atlas-config-check')
    await page.locator('[data-init-input="config.maxLayers"]').fill('120')
    await page.waitForFunction(() => window.demo.getState().initDirty && window.demo.getState().initPresetId === null)
    await applyDraft()
    const custom = await page.evaluate(() => {
      const state = window.demo.getState()
      const map = window.demo.map
      const viewer = map.getViewer()
      return {
        appliedClientId: state.initApplied.clientId,
        appliedMaxLayers: state.initApplied['config.maxLayers'],
        exportedClientId: map.exportState().clientId,
        runtimeMaxLayers: map.getConfig().maxLayers,
        oldDestroyed: window.__beforeMap.isDestroyed(),
        mapAlive: !map.isDestroyed(),
        layerCount: map.layer.list().length,
        canvasWidth: viewer.canvas.clientWidth,
        canvasHeight: viewer.canvas.clientHeight,
        cameraHeight: viewer.camera.positionCartographic.height,
        viewMode: state.viewMode,
        objectCount: state.objectCount,
        renderLoop: viewer.useDefaultRenderLoop,
        brightness: viewer.imageryLayers.get(0)?.brightness,
        globeBaseColor: [viewer.scene.globe.baseColor.red, viewer.scene.globe.baseColor.green, viewer.scene.globe.baseColor.blue],
        activeMethodId: state.activeMethodId,
        code: state.code,
        resetButton: document.getElementById('btn-reset')?.disabled,
      }
    })
    assert(custom.appliedClientId === 'atlas-config-check' && custom.exportedClientId === 'atlas-config-check', 'clientId 未应用到新地图')
    assert(custom.appliedMaxLayers === 120 && custom.runtimeMaxLayers === 120, 'maxLayers 未应用到新地图')
    assert(custom.oldDestroyed && custom.mapAlive && custom.layerCount === 1, '应用后应销毁旧地图并得到可用新地图')
    assert(custom.canvasWidth > 300 && custom.canvasHeight > 400, `重建后的地图画布尺寸异常: ${custom.canvasWidth}x${custom.canvasHeight}`)
    assert(custom.code.includes("clientId: 'atlas-config-check'") && custom.code.includes('maxLayers: 120'), '生成代码未随应用后的配置更新')
    assert(custom.viewMode === 'map' && custom.activeMethodId === 'createMap.init', '应用成功后应自动回到初始化地图的纯地球视图')
    assert(custom.objectCount === 0 && custom.layerCount === 1, `初始化后的纯地球不应画任何业务对象: objects=${custom.objectCount}, layers=${custom.layerCount}`)
    assert(custom.cameraHeight > 10_000_000 && custom.brightness >= 0.9, `初始化后相机或底图亮度不正确: height=${custom.cameraHeight}, brightness=${custom.brightness}`)
    assert(custom.globeBaseColor[2] > 0.4 && custom.globeBaseColor[1] > 0.2, `初始化后的地球兜底颜色过暗: ${custom.globeBaseColor.join(',')}`)
    assert(custom.renderLoop === true, '回到地图后应恢复 Cesium 渲染循环')
    await page.waitForFunction(() => window.demo.map.getViewer().scene.globe.tilesLoaded, undefined, { timeout: 20000 }).catch(() => {})
    await page.waitForTimeout(500)
    await page.screenshot({ path: resolve(artifactDir, 'init-pure-globe.png') })
    await runExample('map.entity.point.add')
    const afterExample = await page.evaluate(() => window.demo.getState().objectCount)
    assert(afterExample >= 20, `重建后运行示例失败: ${afterExample}`)

    // 通过不存在的 fullscreenElement 触发 Viewer 创建失败，验证自动恢复上一次可用配置。
    await openInitFromOtherDemo()
    await page.evaluate(() => {
      window.__beforeRollback = window.demo.map
      window.__appliedBeforeRollback = JSON.stringify(window.demo.getState().initApplied)
    })
    await page.locator('[data-init-input="viewerOptions.fullscreenButton"]').check({ force: true })
    await page.locator('[data-init-input="viewerOptions.fullscreenElement"]').fill('missing-fullscreen-target')
    await page.locator('#btn-init-apply').click()
    await page.waitForFunction(() => {
      const state = window.demo.getState()
      return !state.running && state.lastRunStatus === 'error' && /恢复上一次可用配置/.test(state.lastRunMessage)
    }, undefined, { timeout: 120000 })
    const rollback = await page.evaluate(() => {
      const state = window.demo.getState()
      const map = window.demo.map
      return {
        message: state.lastRunMessage,
        appliedSame: JSON.stringify(state.initApplied) === window.__appliedBeforeRollback,
        appliedFullscreen: state.initApplied['viewerOptions.fullscreenButton'],
        draftFullscreen: state.initDraft['viewerOptions.fullscreenButton'],
        dirty: state.initDirty,
        oldDestroyed: window.__beforeRollback.isDestroyed(),
        restoredAlive: !map.isDestroyed(),
        layerCount: map.layer.list().length,
        exportedClientId: map.exportState().clientId,
        log: document.getElementById('run-log')?.innerText ?? '',
      }
    })
    assert(rollback.message.includes('恢复上一次可用配置') && rollback.log.includes('✕ 初始化失败'), '回滚结果未在状态栏与运行日志中说明')
    assert(rollback.appliedSame && rollback.appliedFullscreen === false && rollback.draftFullscreen === true && rollback.dirty, '失败后保留草稿但不得污染已应用配置')
    assert(rollback.oldDestroyed && rollback.restoredAlive && rollback.layerCount === 1 && rollback.exportedClientId === 'atlas-config-check', '失败后未正确恢复上一张可用地图')
    await runExample('map.entity.point.add')
    await page.screenshot({ path: resolve(artifactDir, 'init-check-rollback.png') })

    // 极简预设：不加载影像、星空与大气层，但地球仍可交互，示例仍可运行。
    await openInitFromOtherDemo()
    await page.click('[data-init-preset="minimal"]')
    await applyDraft()
    const minimal = await page.evaluate(() => {
      const state = window.demo.getState()
      const viewer = window.demo.map.getViewer()
      return {
        preset: state.initPresetId,
        imageryLayers: viewer.imageryLayers.length,
        hasSkyBox: Boolean(viewer.scene.skyBox),
        hasAtmosphere: Boolean(viewer.scene.skyAtmosphere),
        globeShow: viewer.scene.globe.show,
        appliedBaseLayer: state.initApplied['viewerOptions.baseLayer'],
        code: state.code,
      }
    })
    assert(minimal.preset === 'minimal' && minimal.imageryLayers === 0 && !minimal.hasSkyBox && !minimal.hasAtmosphere, '极简预设的底图 / 星空 / 大气层未按预期关闭')
    assert(minimal.globeShow && minimal.appliedBaseLayer === false && minimal.code.includes('baseLayer: false'), '极简预设应保留地球并生成 baseLayer:false')
    await runExample('map.entity.point.add')
    await page.click('.view-tab[data-view-mode="map"]')
    await page.waitForTimeout(800)
    await page.screenshot({ path: resolve(artifactDir, 'init-check-minimal.png') })

    // 影像示例的默认地址同样来自 config.js（页面代码中直接引用 config 的值）。
    const expectedSampleTile = await page.evaluate(() => window.DEMO_CONFIG.sampleTiles.primary.template)
    await page.evaluate(() => { void window.demo.selectMethod('map.imagery.add') })
    await page.waitForFunction(() => {
      const state = window.demo.getState()
      return state.activeMethodId === 'map.imagery.add' && !state.running && state.lastRunStatus === 'ok'
    }, undefined, { timeout: 120000 })
    const imageryCode = await page.evaluate(() => window.demo.getState().code)
    assert(imageryCode.includes(expectedSampleTile), `影像示例没有使用 config.js 的 sampleTiles.primary: ${expectedSampleTile}`)
  }

  // 换一份 config.js：底图切到 url 模板分支、地形开关与影像示例地址都应随之变化。
  const baseConfig = await page.evaluate(() => structuredClone(window.DEMO_CONFIG))
  const overrideConfig = structuredClone(baseConfig)
  overrideConfig.tile = { type: 'url', url: '/imagery/a/{z}/{x}/{y}.png', minimumLevel: 12, maximumLevel: 12 }
  overrideConfig.elevation = { ...overrideConfig.elevation, requestVertexNormals: true, requestWaterMask: false }
  overrideConfig.sampleTiles.primary = { ...overrideConfig.sampleTiles.alternate }
  // 先释放第一个页面的 WebGL 上下文与渲染循环，软件渲染环境下第二个页面才不会被抢资源拖到超时。
  await page.close()
  const overridePage = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  overridePage.setDefaultTimeout(120000)
  try {
    await overridePage.route('**/config.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: `window.DEMO_CONFIG = ${JSON.stringify(overrideConfig)};`,
      }),
    )
    await overridePage.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await overridePage.waitForFunction(() => window.__demoReady === true || Boolean(window.__demoError), undefined, { timeout: 120000 })
    const overrideBootError = await overridePage.evaluate(() => window.__demoError ?? null)
    if (overrideBootError) throw new Error(`替换 config.js 后 Demo 初始化失败: ${overrideBootError}`)
    await overridePage.waitForFunction(() => {
      const state = window.demo?.getState?.()
      return Boolean(state && !state.running && state.lastRunStatus === 'ok')
    }, undefined, { timeout: 60000 })
    const overridden = await overridePage.evaluate(() => {
      const viewer = window.demo.map.getViewer()
      const provider = viewer.imageryLayers.get(0)?.imageryProvider
      return {
        providerUrl: String(provider?.url ?? provider?._resource?.url ?? ''),
        terrain: window.demo.map.terrain.get(),
        expectedTile: window.DEMO_CONFIG.tile.url,
      }
    })
    assert(overridden.providerUrl.includes(overridden.expectedTile), `config.js 的 url 型底图未生效: ${overridden.providerUrl}`)
    assert(overridden.terrain?.requestVertexNormals === true, 'config.js 的 elevation.requestVertexNormals 未生效')
    await overridePage.evaluate(() => { void window.demo.selectMethod('map.imagery.add') })
    await overridePage.waitForFunction(() => {
      const state = window.demo.getState()
      return state.activeMethodId === 'map.imagery.add' && !state.running && state.lastRunStatus === 'ok'
    }, undefined, { timeout: 120000 })
    const overriddenImageryCode = await overridePage.evaluate(() => window.demo.getState().code)
    assert(overriddenImageryCode.includes('/imagery/b/{z}/{x}/{y}.png'), '替换 config.js 后影像示例没有改用新的 sampleTiles.primary')
  } finally {
    await overridePage.close().catch(() => {})
  }

  assert(pageErrors.length === 0, `页面运行出现异常:\n${pageErrors.join('\n')}`)
  if (consoleErrors.length > 0) {
    console.log(`console.error（${consoleErrors.length}）:\n${consoleErrors.slice(0, 8).join('\n')}`)
  }
  console.log(`PASS init — cards=${wizard.cards}, viewerParams=${wizard.viewerCards}, codeOnly=${wizard.codeOnly}, config=ok, apply=${SKIP_APPLY ? 'skipped' : 'ok'}, rollback=${SKIP_APPLY ? 'skipped' : 'ok'}, minimal=${SKIP_APPLY ? 'skipped' : 'ok'}`)
} catch (error) {
  failed = true
  console.log(`FAIL init — ${error.message}`)
  if (page) {
    try {
      await page.screenshot({ path: resolve(artifactDir, 'init-failure.png') })
    } catch {
      // 保留原始错误
    }
  }
} finally {
  await page?.close().catch(() => {})
  await browser.close()
  server.close()
}
process.exit(failed ? 1 : 0)
