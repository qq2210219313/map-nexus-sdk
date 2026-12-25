/**
 * Demo 浏览器冒烟：服务 demo/dist，验证四级方法目录、方法详情（入参 / 场景）、
 * CodeMirror 编辑执行、真实点击导航、搜索、全量方法可运行与经纬高选点。
 */
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const demoRoot = resolve(import.meta.dirname, '..')
const distDir = resolve(demoRoot, 'dist')
const port = Number(process.env.PORT || 4174)
const RUN_ALL = process.env.SMOKE_RUN_ALL !== '0'
const ONLY = (process.env.SMOKE_ONLY ?? '').split(',').map((item) => item.trim()).filter(Boolean)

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
  '.b3dm': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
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
  const httpErrors = []
  page.on('pageerror', (error) => pageErrors.push(String(error)))
  page.on('response', (response) => {
    if (response.status() >= 400) {
      try {
        httpErrors.push(`${response.status()} ${new URL(response.url()).pathname}`)
      } catch {
        httpErrors.push(`${response.status()} ${response.url()}`)
      }
    }
  })
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  const waitForBoot = async () => {
    await page.waitForFunction(() => window.__demoReady === true || Boolean(window.__demoError), undefined, {
      timeout: 120000,
    })
    const bootError = await page.evaluate(() => window.__demoError ?? null)
    if (bootError) throw new Error(`Demo 初始化失败: ${bootError}`)
    await page.waitForFunction(
      () => {
        const state = window.demo?.getState?.()
        if (!state) return false
        const frames = window.demo.map.getViewer().scene.frameState?.frameNumber ?? 0
        return (state.viewMode !== 'map' || frames > 5) && !state.running && state.lastRunStatus === 'ok'
      },
      undefined,
      { timeout: 60000 },
    )
  }

  const waitForMethod = async (id, status = 'ok', timeout = 45000) => {
    await page.waitForFunction(
      ({ expectedId, expectedStatus }) => {
        const state = window.demo?.getState?.()
        return Boolean(
          state && state.activeMethodId === expectedId && !state.running && state.lastRunStatus === expectedStatus,
        )
      },
      { expectedId: id, expectedStatus: status },
      { timeout },
    )
  }

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 60000 })
  await waitForBoot()

  if ((await page.locator('.cm-editor').count()) === 0) throw new Error('未找到 CodeMirror 编辑器')
  if ((await page.locator('.cm-content[contenteditable="true"]').count()) === 0) throw new Error('编辑器不可编辑')

  const bootState = await page.evaluate(() => window.demo.getState())
  if (bootState.methodCount < 100) throw new Error(`方法示例数量异常: ${bootState.methodCount}`)
  if (bootState.categoryCount !== 4) throw new Error(`一级分类数量不正确: ${bootState.categoryCount}`)
  if (bootState.moduleCount !== 21) throw new Error(`二级模块数量不正确: ${bootState.moduleCount}`)
  if (bootState.groupCount !== 34) throw new Error(`三级类型数量不正确（17 entity + 17 primitive）: ${bootState.groupCount}`)
  if (bootState.methodCount !== 376) throw new Error(`方法示例数量不正确: ${bootState.methodCount}`)
  if (bootState.activeCategoryTitle !== '地图核心') {
    throw new Error(`默认初始化入口应归入地图核心分类: ${bootState.activeCategoryTitle}`)
  }
  if (bootState.initParamCount !== 56 || bootState.initViewerParamCount !== 48) {
    throw new Error(`初始化参数数量不正确: ${bootState.initParamCount} / ${bootState.initViewerParamCount}`)
  }
  if (bootState.activeMethodId !== 'createMap.init') throw new Error(`首次打开路由应默认进入初始化地图: ${bootState.activeMethodId}`)
  if (bootState.viewMode !== 'config') throw new Error(`首次打开路由应展示初始化配置: ${bootState.viewMode}`)
  if (bootState.lastRunStatus !== 'ok') throw new Error(`初始化地图默认状态不正确: ${bootState.lastRunMessage}`)
  if (bootState.objectCount !== 0 || bootState.layerCount !== 1) {
    throw new Error(`默认初始化地图应为 0 个业务对象的纯地球: objects=${bootState.objectCount}, layers=${bootState.layerCount}`)
  }
  if (!bootState.code.includes('createMap({') || !bootState.code.includes("clientId: 'method-atlas'")) {
    throw new Error('默认初始化地图没有展示初始化代码')
  }

  // 切到点示例（会执行并画点），再切回初始化地图时必须销毁旧地图并重建纯地球。
  await page.evaluate(() => { void window.demo.selectMethod('map.entity.point.add') })
  await waitForMethod('map.entity.point.add')
  await page.waitForFunction(() => window.demo.getState().viewMode === 'form', undefined, { timeout: 5000 })
  await page.click('#btn-view-map')
  await page.waitForFunction(() => window.demo.getState().viewMode === 'map' && document.getElementById('map-view')?.hidden === false, undefined, { timeout: 5000 })
  const initial = await page.evaluate(() => window.demo.getState())
  if (initial.activeMethodId !== 'map.entity.point.add') throw new Error(`未切到点示例: ${initial.activeMethodId}`)
  if (initial.activeModuleAccess !== 'map.entity' || initial.activeGroupAccess !== 'map.entity.point') {
    throw new Error(`当前四级路径不正确: ${initial.activeModuleAccess} / ${initial.activeGroupAccess}`)
  }
  if (initial.lastRunStatus !== 'ok') throw new Error(`点示例未执行成功: ${initial.lastRunMessage}`)
  if (initial.viewMode !== 'map') throw new Error(`点示例展示方式不正确: ${initial.viewMode}`)
  if (initial.objectCount < 20) throw new Error(`point.add 视觉对象数量不足: ${initial.objectCount}`)
  for (const key of [
    'pixelSize',
    'color',
    'outlineColor',
    'outlineWidth',
    'heightReference',
    'disableDepthTestDistance',
    'scaleByDistance',
    'distanceDisplayCondition',
  ]) {
    if (!initial.code.includes(key)) throw new Error(`point.add 代码缺少 PointStyle 字段: ${key}`)
  }

  const label = await page.locator('#active-path').innerText()
  if (label !== 'map.entity.point.add') throw new Error(`舞台路径标题不正确: ${label}`)
  if (!(await page.locator('#method-signature').textContent()).includes('map.entity.point(options)')) {
    throw new Error('point.add 的方法签名未展示')
  }

  const pointParamNames = await page.locator('#param-list .param-row').evaluateAll((rows) =>
    rows.map((row) => row.dataset.param ?? ''),
  )
  for (const key of [
    'options',
    'options.id',
    'options.position',
    'options.style',
    'options.style.pixelSize',
    'options.style.color',
    'options.style.heightReference',
    'options.style.scaleByDistance',
    'options.style.distanceDisplayCondition',
    'options.layerId',
    'options.selfVisible',
    'options.meta',
  ]) {
    if (!pointParamNames.includes(key)) throw new Error(`point.add 入参表缺少 ${key}`)
  }
  if (pointParamNames.length < 15) throw new Error(`point.add 入参条目不足: ${pointParamNames.length}`)
  if (!(await page.locator('#form-scenario-count').textContent()).includes('9')) throw new Error('point.add 场景数量未展示')

  const mapMetrics = await page.evaluate(() => {
    const stage = document.querySelector('.stage-panel')?.getBoundingClientRect()
    const body = document.querySelector('.center-body')?.getBoundingClientRect()
    const formHidden = document.getElementById('form-view')?.hidden
    return stage && body ? { stageHeight: stage.height, bodyHeight: body.height, formHidden } : null
  })
  if (!mapMetrics || mapMetrics.formHidden !== true) throw new Error('默认应显示地图、隐藏表单')
  if (mapMetrics.stageHeight < 650 || mapMetrics.stageHeight < mapMetrics.bodyHeight - 2) {
    throw new Error(`地图舞台未铺满中间区域: stage=${mapMetrics.stageHeight}, body=${mapMetrics.bodyHeight}`)
  }

  // 中间头部切换：地图 → 表单（示例入参 JSON + 入参结构表）→ 地图
  await page.click('#btn-view-form')
  await page.waitForFunction(() => window.demo?.getState?.().viewMode === 'form' && document.getElementById('form-view')?.hidden === false, undefined, {
    timeout: 5000,
  })
  const formState = await page.evaluate(() => window.demo.getState())
  let formSample
  try {
    formSample = JSON.parse(formState.exampleInput)
  } catch {
    throw new Error('表单视图的示例入参不是合法 JSON')
  }
  for (const key of ['scaleByDistance', 'distanceDisplayCondition', 'heightReference']) {
    if (!formState.exampleInput.includes(key)) throw new Error(`示例入参缺少 ${key}`)
  }
  if (
    formSample.options?.id !== 'atlas-param-alpha' ||
    formSample.options?.layerId !== 'layer-main' ||
    formSample.options?.selfVisible !== true ||
    !formSample.options?.meta ||
    JSON.stringify(formSample.options?.position) !== JSON.stringify({ lng: 0, lat: 0.0045, height: 70 })
  ) {
    throw new Error('point.add 示例入参与代码场景不一致')
  }
  const formUi = await page.evaluate(() => {
    const payload = document.getElementById('example-input')
    const form = document.getElementById('form-view')
    const selected = [...document.querySelectorAll('.view-tab')].find((item) => item.getAttribute('aria-selected') === 'true')
    return {
      formVisible: Boolean(form && form.getBoundingClientRect().width > 300 && !form.hidden),
      jsonLines: payload?.querySelectorAll('.json-line').length ?? 0,
      selected: selected?.getAttribute('data-view-mode') ?? '',
      modeTitle: document.getElementById('center-mode-title')?.textContent ?? '',
    }
  })
  if (!formUi.formVisible || formUi.jsonLines < 15) throw new Error('表单视图未正确渲染示例入参')
  if (formUi.selected !== 'form' || formUi.modeTitle !== '入参表单') throw new Error('表单切换按钮未同步高亮')
  mkdirSync(resolve(demoRoot, 'artifacts'), { recursive: true })
  await page.screenshot({ path: resolve(demoRoot, 'artifacts/demo-form.png') })
  await page.click('#btn-view-map')
  await page.waitForFunction(() => window.demo?.getState?.().viewMode === 'map' && document.getElementById('map-view')?.hidden === false, undefined, {
    timeout: 5000,
  })
  const restoredMap = await page.evaluate(() => {
    const stage = document.querySelector('.stage-panel')?.getBoundingClientRect()
    const canvas = document.querySelector('#map canvas')?.getBoundingClientRect()
    return stage && canvas ? { stageHeight: stage.height, canvasWidth: canvas.width, canvasHeight: canvas.height } : null
  })
  if (!restoredMap || restoredMap.stageHeight < 650 || restoredMap.canvasHeight < 650) {
    throw new Error(`切回地图后画布高度未恢复: ${JSON.stringify(restoredMap)}`)
  }

  const treeShape = await page.evaluate(() => {
    const visible = (selector) =>
      [...document.querySelectorAll(selector)]
        .filter((item) => {
          const rect = item.getBoundingClientRect()
          return rect.width > 0 && rect.height > 0
        })
        .map((item) => item.dataset.methodId ?? item.textContent ?? '')
    const pointGroup = document.querySelector('.group-toggle[data-group-id="content:entity:entity:point"]')
    const firstCategory = document.querySelector('.tree-category')
    return {
      categories: document.querySelectorAll('.tree-category').length,
      firstCategoryId: firstCategory?.getAttribute('data-category-id') ?? '',
      firstCategoryTitle: firstCategory?.querySelector('.category-title')?.textContent ?? '',
      firstCategoryText: firstCategory?.innerText ?? '',
      firstCategoryModuleIds: [...(firstCategory?.querySelectorAll('.module-toggle') ?? [])].map((item) => item.dataset.moduleId),
      firstCategoryMethodId: firstCategory?.querySelector('.method-item')?.getAttribute('data-method-id') ?? '',
      contentCategoryTitle: document.querySelector('.tree-category[data-category-id="content"] .category-title')?.textContent ?? '',
      openModules: [...document.querySelectorAll('.tree-category[data-category-id="content"] .module-toggle[aria-expanded="true"]')].map(
        (item) => item.dataset.moduleId,
      ),
      pointExpanded: pointGroup?.getAttribute('aria-expanded') ?? '',
      visibleMethods: visible('.tree-category[data-category-id="content"] .method-item'),
      layerToggleText:
        document.querySelector('.module-toggle[data-module-id="content:layer"]')?.innerText ?? '',
      entityToggleText:
        document.querySelector('.module-toggle[data-module-id="content:entity"]')?.innerText ?? '',
      groupToggleText: pointGroup?.innerText ?? '',
      activeTitle: document.querySelector('.method-item.active .method-id')?.textContent ?? '',
    }
  })
  if (treeShape.categories !== 4) throw new Error(`一级分类渲染数量不正确: ${treeShape.categories}`)
  if (
    treeShape.firstCategoryId !== 'core' ||
    treeShape.firstCategoryTitle !== '地图核心' ||
    treeShape.firstCategoryMethodId !== 'createMap.init'
  ) {
    throw new Error(`合并后的地图核心应排在第一位并以 createMap.init 为入口: ${treeShape.firstCategoryId} / ${treeShape.firstCategoryText}`)
  }
  if (treeShape.firstCategoryModuleIds.join(',') !== 'core:createMap,core:map') {
    throw new Error(`地图核心应同时包含 createMap 与 map 模块: ${treeShape.firstCategoryModuleIds.join(',')}`)
  }
  if (!treeShape.firstCategoryText.includes('地图初始化')) {
    throw new Error('地图核心分类下缺少初始化入口的菜单文案')
  }
  if (treeShape.contentCategoryTitle !== '地图内容') {
    throw new Error(`内容分类应改名为地图内容: ${treeShape.contentCategoryTitle}`)
  }
  if (treeShape.pointExpanded !== 'true') throw new Error('三级 point 类型未自动展开')
  if (!treeShape.openModules.includes('content:entity')) throw new Error('二级 map.entity 未自动展开')
  if (
    treeShape.visibleMethods.join(',') !==
    [
      'map.entity.point.add',
      'map.entity.point.update',
      'map.entity.point.get',
      'map.entity.point.has',
      'map.entity.point.listByLayer',
      'map.entity.point.setSelfVisible',
      'map.entity.point.changeLayer',
      'map.entity.point.remove',
    ].join(',')
  ) {
    throw new Error(`point 四级方法不正确: ${treeShape.visibleMethods.join(',')}`)
  }
  if (treeShape.activeTitle !== 'map.entity.point.add') throw new Error('目录未高亮当前方法')
  const compactText = (text) => text.replace(/\s+/g, ' ').trim()
  if (!compactText(treeShape.layerToggleText).startsWith('图层 map.layer')) {
    throw new Error(`二级图层菜单显示不正确: ${treeShape.layerToggleText}`)
  }
  if (
    !compactText(treeShape.entityToggleText).startsWith('实体 map.entity') ||
    !compactText(treeShape.groupToggleText).startsWith('点 map.entity.point')
  ) {
    throw new Error('二级 / 三级菜单路径显示不正确')
  }

  const layout = await page.evaluate(() => {
    const stage = document.querySelector('.stage-panel')?.getBoundingClientRect()
    const explorer = document.querySelector('.explorer-panel')?.getBoundingClientRect()
    const code = document.querySelector('.code-panel')?.getBoundingClientRect()
    return stage && explorer && code
      ? {
          explorerLeft: explorer.left,
          stageLeft: stage.left,
          codeLeft: code.left,
          stageWidth: stage.width,
          codeWidth: code.width,
        }
      : null
  })
  if (!layout || !(layout.explorerLeft < layout.stageLeft && layout.stageLeft < layout.codeLeft)) {
    throw new Error('三栏布局顺序不正确')
  }

  // 真实点击：展开模块 map.layer → 点击三级方法 map.layer.add
  await page.click('.module-toggle[data-module-id="content:layer"]')
  await page.waitForFunction(
    () => {
      const item = document.querySelector('.method-item[data-method-id="map.layer.add"]')
      return Boolean(item && item.getBoundingClientRect().height > 0)
    },
    undefined,
    { timeout: 5000 },
  )
  await page.click('.method-item[data-method-id="map.layer.add"]')
  await waitForMethod('map.layer.add')
  const layerAddState = await page.evaluate(() => window.demo.getState())
  if (layerAddState.activeModuleAccess !== 'map.layer' || layerAddState.activeGroupId !== null) {
    throw new Error('map.layer.add 的导航路径不正确')
  }
  if (!layerAddState.code.includes('map.layer.add({')) throw new Error('切换后编辑器未载入 layer.add 代码')
  if (!(await page.locator('#active-path').innerText()).includes('map.layer.add')) {
    throw new Error('舞台路径未切换为 map.layer.add')
  }
  const layerParamNames = await page.locator('#param-list .param-row').evaluateAll((rows) =>
    rows.map((row) => row.dataset.param ?? ''),
  )
  for (const key of ['options.id', 'options.name', 'options.description', 'options.visible', 'options.meta']) {
    if (!layerParamNames.includes(key)) throw new Error(`layer.add 入参表缺少 ${key}`)
  }
  if (!(await page.locator('#form-scenario-count').textContent()).includes('5')) throw new Error('layer.add 场景数量未展示')
  if (!layerAddState.exampleInput.includes('"options"') || !layerAddState.exampleInput.includes('"meta"')) {
    throw new Error('layer.add 示例入参未更新')
  }

  // 真实点击：一级分类 → 二级模块 → 三级方法
  await page.click('.category-toggle[data-category-id="scene"]')
  await page.click('.module-toggle[data-module-id="scene:camera"]')
  await page.waitForFunction(
    () => Boolean(document.querySelector('.method-item[data-method-id="map.camera.get"]')?.getBoundingClientRect().height),
    undefined,
    { timeout: 5000 },
  )
  await page.click('.method-item[data-method-id="map.camera.get"]')
  await waitForMethod('map.camera.get')
  const cameraState = await page.evaluate(() => window.demo.getState())
  if (cameraState.activeModuleAccess !== 'map.camera' || cameraState.activeCategoryId !== 'scene') {
    throw new Error('场景与渲染 → camera → get 导航路径不正确')
  }

  // 搜索参数名：全量索引包含签名 / 入参 / 场景，回车跳转首个结果
  // 地图核心合并到第一分类后排在点示例之前：这里用点示例独有的入参，仍应回车跳到 point.add。
  await page.fill('#method-search', 'scaleByDistance')
  await page.waitForFunction(() => document.querySelectorAll('.method-item').length > 0, undefined, { timeout: 5000 })
  const searchSummary = await page.locator('#catalog-summary').innerText()
  if (!searchSummary.includes('搜索到')) throw new Error(`搜索摘要未更新: ${searchSummary}`)
  await page.press('#method-search', 'Enter')
  await waitForMethod('map.entity.point.add')
  await page.fill('#method-search', '')
  await page.locator('#method-search').blur()

  // 模拟用户改写代码 → 点击执行
  const smokeCode = [
    'map.entity.point({',
    "  id: 'atlas-smoke-point',",
    '  position: [ORIGIN.lng, ORIGIN.lat, 0],',
    "  style: { pixelSize: 14, color: '#ff0000' },",
    '})',
  ].join('\n')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(smokeCode)
  await page.waitForFunction(() => window.demo?.getState?.().code.includes("id: 'atlas-smoke-point'"), undefined, {
    timeout: 10000,
  })
  await page.click('#btn-run')
  await page.waitForFunction(
    () => {
      const state = window.demo?.getState?.()
      return Boolean(state && !state.running && state.lastRunStatus === 'ok' && state.objectCount === 1)
    },
    undefined,
    { timeout: 30000 },
  )
  if (!(await page.evaluate(() => Boolean(window.demo.map.entity.get('atlas-smoke-point'))))) {
    throw new Error('执行改写代码后未创建 atlas-smoke-point')
  }

  // 错误代码应被捕获并显示
  await page.evaluate(() => window.demo.setCode("throw new Error('intentional atlas smoke error')"))
  await page.click('#btn-run')
  await waitForMethod('map.entity.point.add', 'error')
  if (!(await page.locator('#run-log').innerText()).includes('intentional atlas smoke error')) {
    throw new Error('执行错误未显示在 RUN OUTPUT')
  }

  // 还原 → 再执行
  await page.click('#btn-reset')
  await page.waitForFunction(
    () => {
      const state = window.demo?.getState?.()
      return Boolean(state && state.lastRunStatus === 'idle' && state.code.includes('atlas-param-basic'))
    },
    undefined,
    { timeout: 10000 },
  )
  await page.click('#btn-run')
  await page.waitForFunction(
    () => {
      const state = window.demo?.getState?.()
      return Boolean(state && state.lastRunStatus === 'ok' && !state.running && state.objectCount >= 20)
    },
    undefined,
    { timeout: 30000 },
  )

  const methodIds = await page.evaluate(() => window.demo.getState().methodIds)
  if (methodIds.length !== initial.methodCount) throw new Error('methodIds 与 methodCount 不一致')
  if (new Set(methodIds).size !== methodIds.length) throw new Error('方法 id 存在重复')
  const entityAddIds = methodIds.filter((id) => id.startsWith('map.entity.') && id.endsWith('.add'))
  if (entityAddIds.length !== 17) throw new Error(`实体类型 add 示例数量不正确: ${entityAddIds.length}`)
  const entityKeys = [
    'point',
    'polyline',
    'polygon',
    'billboard',
    'label',
    'model',
    'box',
    'cylinder',
    'ellipse',
    'ellipsoid',
    'corridor',
    'rectangle',
    'wall',
    'polylineVolume',
    'plane',
    'path',
    'particleSystem',
  ]
  const entityActions = ['add', 'update', 'get', 'has', 'listByLayer', 'setSelfVisible', 'changeLayer', 'remove']
  for (const key of entityKeys) {
    for (const action of entityActions) {
      if (!methodIds.includes(`map.entity.${key}.${action}`)) {
        throw new Error(`实体通用方法缺失: map.entity.${key}.${action}`)
      }
    }
  }
  if (!methodIds.includes('map.entity.particleSystem.setParticleUpdateCallback')) {
    throw new Error('particleSystem 的 setParticleUpdateCallback 示例缺失')
  }
  const primitiveAddIds = methodIds.filter((id) => id.startsWith('map.primitive.') && id.endsWith('.add'))
  if (primitiveAddIds.length !== 17) throw new Error(`Primitive 类型 add 示例数量不正确: ${primitiveAddIds.length}`)
  for (const key of entityKeys) {
    for (const action of entityActions) {
      if (!methodIds.includes(`map.primitive.${key}.${action}`)) {
        throw new Error(`Primitive 通用方法缺失: map.primitive.${key}.${action}`)
      }
    }
  }
  if (!methodIds.includes('map.primitive.particleSystem.setParticleUpdateCallback')) {
    throw new Error('primitive particleSystem 的 setParticleUpdateCallback 示例缺失')
  }
  if (methodIds.includes('map.primitive.point') || methodIds.includes('map.primitive.get')) {
    throw new Error('旧的扁平 primitive 方法 id 仍存在')
  }
  if (!methodIds.includes('map.raw.label')) {
    throw new Error('扁平模块的叶子方法缺失')
  }
  if (!methodIds.includes('createMap.init')) throw new Error('初始化地图入口缺失')

  if (RUN_ALL) {
    // createMap.init 是向导配置页，不执行示例代码；其重建 / 校验 / 回滚由 scripts/check-init.mjs 专项验收。
    const runnableIds = methodIds.filter((id) => id !== 'createMap.init')
    const runIds = ONLY.length > 0 ? ONLY.filter((id) => id !== 'createMap.init') : runnableIds
    for (let index = 0; index < runIds.length; index += 1) {
      const id = runIds[index]
      await page.evaluate((methodId) => {
        void window.demo.selectMethod(methodId)
      }, id)
      await waitForMethod(id, 'ok', 60000).catch(async (error) => {
        const state = await page.evaluate(() => window.demo.getState())
        throw new Error(`方法执行失败 ${id}: ${state.lastRunMessage} (${error.message})`)
      })
      if (index > 0 && index % 20 === 0) console.log(`  smoke: ${index}/${runIds.length} methods`)
    }
    console.log(`  smoke: 已执行 ${runIds.length} 个方法示例，全部成功（createMap.init 由 check-init.mjs 专项验收）`)
  }

  // 重新载入回到默认方法，截图时目录只展开默认路径
  await page.reload({ waitUntil: 'load', timeout: 60000 })
  await waitForBoot()
  await new Promise((resolveWait) => setTimeout(resolveWait, 800))
  const artifactDir = resolve(demoRoot, 'artifacts')
  mkdirSync(artifactDir, { recursive: true })
  await page.screenshot({ path: resolve(artifactDir, 'demo.png') })

  const reloadState = await page.evaluate(() => window.demo.getState())
  if (reloadState.activeMethodId !== 'createMap.init' || reloadState.viewMode !== 'config') {
    throw new Error(`重新打开路由未回到初始化地图: ${reloadState.activeMethodId} / ${reloadState.viewMode}`)
  }

  // 选点测试需要点示例的近景视角：从默认的初始化地图切到点示例，再切回地图页。
  await page.evaluate(() => { void window.demo.selectMethod('map.entity.point.add') })
  await waitForMethod('map.entity.point.add')
  await page.waitForFunction(() => window.demo.getState().viewMode === 'form', undefined, { timeout: 5000 })
  await page.click('#btn-view-map')
  await page.waitForFunction(() => window.demo.getState().viewMode === 'map', undefined, { timeout: 5000 })

  // 经纬高数组右侧的选点图标：检测 → 点击图标 → 点击地图回填 → Esc 取消
  const defaultCode = await page.evaluate(() => window.demo.getState().code)
  const pickerCode = [
    'const a = [10, 20, 0]',
    'const b = [1, 2]',
    "const c = ['a', 'b', 'c']",
    "const d = [1, 'x', 0]",
    'const e = [ORIGIN.lng, ORIGIN.lat, 0]',
    'const f = [ORIGIN.lng + 0.012, ORIGIN.lat + 0.008, 0]',
    'const g = [70, 120, 90]',
    'const h = [Math.cos(1) * 2, Math.sin(1) * 2, 0]',
    'const i = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]',
    'const j = [1, 2, 3,]',
  ].join('\n')
  await page.evaluate((code) => window.demo.setCode(code), pickerCode)
  await page.waitForFunction(() => document.querySelectorAll('.cm-coord-pick').length === 9, undefined, {
    timeout: 10000,
  })
  await page.locator('.cm-coord-pick').first().click()
  await page.waitForFunction(
    () => document.getElementById('coord-pick-hint')?.classList.contains('is-visible'),
    undefined,
    { timeout: 5000 },
  )
  const stageBox = await page.locator('#map').boundingBox()
  if (!stageBox) throw new Error('无法获取地图位置')
  await page.mouse.click(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2)
  await page.waitForFunction(
    () => /^const a = \[-?\d+(?:\.\d+)?, -?\d+(?:\.\d+)?, -?\d+(?:\.\d+)?\]$/m.test(window.demo.getState().code),
    undefined,
    { timeout: 15000 },
  )
  const pickedCode = await page.evaluate(() => window.demo.getState().code)
  const pickedMatch = pickedCode.match(/^const a = \[(-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\]$/m)
  if (!pickedMatch) throw new Error('点击地图后未把经纬高数组替换为选中坐标')
  const pickedLng = Number(pickedMatch[1])
  const pickedLat = Number(pickedMatch[2])
  const pickedHeight = Number(pickedMatch[3])
  if (Math.abs(pickedLng) > 0.09 || Math.abs(pickedLat) > 0.09) {
    throw new Error(`地图选点不在地图中心附近: ${pickedLng}, ${pickedLat}`)
  }
  if (Math.abs(pickedHeight) > 0.1) throw new Error(`地图选点高度异常: ${pickedHeight}`)

  const codeBeforeCancel = pickedCode
  await page.locator('.cm-coord-pick').nth(1).click()
  await page.waitForFunction(() => document.querySelectorAll('.cm-coord-pick.is-picking').length === 1, undefined, {
    timeout: 5000,
  })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.querySelectorAll('.cm-coord-pick.is-picking').length === 0, undefined, {
    timeout: 5000,
  })
  if ((await page.evaluate(() => window.demo.getState().code)) !== codeBeforeCancel) {
    throw new Error('Esc 取消选点后代码被意外修改')
  }
  await page.evaluate((code) => window.demo.setCode(code), defaultCode)

  // 从点示例通过真实菜单点击切回初始化地图：旧 Viewer 必须销毁，新 Viewer 是 0 对象的纯地球。
  await page.evaluate(() => { window.__pointMapBeforeInit = window.demo.map })
  await page.click('.method-item[data-method-id="createMap.init"]')
  await page.waitForFunction(
    () => {
      const state = window.demo?.getState?.()
      return Boolean(
        state &&
          state.activeMethodId === 'createMap.init' &&
          !state.running &&
          state.lastRunStatus === 'ok' &&
          window.demo.map !== window.__pointMapBeforeInit,
      )
    },
    undefined,
    { timeout: 120000 },
  )
  const switchedBack = await page.evaluate(() => {
    const state = window.demo.getState()
    return {
      activeMethodId: state.activeMethodId,
      viewMode: state.viewMode,
      lastRunStatus: state.lastRunStatus,
      lastRunMessage: state.lastRunMessage,
      objectCount: state.objectCount,
      layerCount: state.layerCount,
      oldDestroyed: window.__pointMapBeforeInit.isDestroyed(),
      newAlive: !window.demo.map.isDestroyed(),
      changedMap: window.demo.map !== window.__pointMapBeforeInit,
      log: document.getElementById('run-log')?.innerText ?? '',
    }
  })
  if (!switchedBack.oldDestroyed || !switchedBack.newAlive || !switchedBack.changedMap) {
    throw new Error(`从点示例切回初始化地图时没有销毁并重建 Viewer: ${JSON.stringify(switchedBack)}`)
  }
  if (switchedBack.activeMethodId !== 'createMap.init' || switchedBack.viewMode !== 'config') {
    throw new Error(`切回初始化地图后的页面状态不正确: ${JSON.stringify(switchedBack)}`)
  }
  if (switchedBack.objectCount !== 0 || switchedBack.layerCount !== 1 || switchedBack.lastRunStatus !== 'ok') {
    throw new Error(`切回初始化地图后应为 0 对象的纯地球: ${JSON.stringify(switchedBack)}`)
  }
  if (!switchedBack.log.includes('旧地图已销毁') || !switchedBack.log.includes('新 Viewer 已就绪')) {
    throw new Error('切回初始化地图后的 RUN OUTPUT 未说明重建结果')
  }

  const finalState = await page.evaluate(() => window.demo.getState())
  console.log(
    `PASS demo — methods=${finalState.methodCount}, categories=${finalState.categoryCount}, modules=${finalState.moduleCount}, entityTypes=${finalState.groupCount}, editor=${await page.locator('.cm-editor').count()}, pickers=${await page.locator('.cm-coord-pick').count()}, stage=${Math.round(layout.stageWidth)}px / code=${Math.round(layout.codeWidth)}px, runAll=${RUN_ALL}`,
  )
  if (pageErrors.length) {
    console.log(`pageerrors:\n${pageErrors.join('\n')}`)
    failed = true
  }
  if (consoleErrors.length) {
    console.log(`console.error（${consoleErrors.length}）:\n${consoleErrors.slice(0, 8).join('\n')}`)
    if (httpErrors.length) console.log(`http errors:\n${[...new Set(httpErrors)].slice(0, 12).join('\n')}`)
  }
} catch (error) {
  failed = true
  console.log(`FAIL demo — ${error.message}`)
  if (page) {
    try {
      await page.screenshot({ path: resolve(demoRoot, 'artifacts/failure.png') })
    } catch {
      // ignore screenshot failure while reporting the original error
    }
  }
} finally {
  await page?.close().catch(() => {})
  await browser.close()
  server.close()
}
process.exit(failed ? 1 : 0)
