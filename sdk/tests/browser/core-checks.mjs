import * as sdk from '../../dist/index.all.mjs'

const results = []
let mapA
let mapB
let viewerA
let viewerB
let mainA

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function assertEqual(actual, expected, message) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a !== e) throw new Error(`${message}: 期望 ${e}，实际 ${a}`)
}

function assertThrows(fn, message) {
  let threw = false
  try {
    fn()
  } catch {
    threw = true
  }
  if (!threw) throw new Error(message)
}

async function assertRejects(fn, message) {
  let threw = false
  try {
    await fn()
  } catch {
    threw = true
  }
  if (!threw) throw new Error(message)
}

function waitFrames(count = 2) {
  return new Promise((resolve) => {
    let remaining = count
    const tick = () => {
      remaining -= 1
      if (remaining <= 0) resolve()
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

function waitEvent(busOwner, eventName, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      busOwner.off(token)
      reject(new Error(`等待事件超时: ${eventName}`))
    }, timeout)
    const token = busOwner.on(eventName, (payload) => {
      clearTimeout(timer)
      busOwner.off(token)
      resolve(payload)
    })
  })
}

function findDataSource(viewer, name) {
  for (let i = 0; i < viewer.dataSources.length; i += 1) {
    const source = viewer.dataSources.get(i)
    if (source.name === name) return source
  }
  return undefined
}

function findTilesetPrimitive(viewer, urlPart) {
  for (let i = 0; i < viewer.scene.primitives.length; i += 1) {
    const primitive = viewer.scene.primitives.get(i)
    const url = primitive?.resource?.url
    if (primitive && typeof url === 'string' && url.includes(urlPart)) return primitive
  }
  return undefined
}

function normalizeState(state) {
  return {
    mainLayerId: state.mainLayerId,
    layers: state.layers
      .map((layer) => ({
        record: layer.record,
        clustering: layer.clustering,
        objects: [...layer.objects].sort((a, b) => a.id.localeCompare(b.id)),
      }))
      .sort((a, b) => a.record.order - b.record.order),
    dataSourceFeatures: (state.dataSourceFeatures ?? [])
      .map((item) => ({ ...item }))
      .sort((a, b) =>
        a.sourceId === b.sourceId ? a.featureIndex - b.featureIndex : a.sourceId.localeCompare(b.sourceId),
      ),
  }
}

function assertStatesEqual(mapAInstance, mapBInstance, message) {
  const a = normalizeState(mapAInstance.exportState())
  const b = normalizeState(mapBInstance.exportState())
  assertEqual(b, a, message)
}

async function runStep(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
  } catch (error) {
    results.push({ name, ok: false, error: error?.stack || String(error) })
    throw error
  }
}

async function run() {
  await runStep('初始化：默认图层与主图层', async () => {
    mapA = await sdk.createMap({ container: 'mapA', clientId: 'A' })
    viewerA = mapA.getViewer()
    const layers = mapA.layer.list()
    assertEqual(layers.length, 1, '初始图层数量')
    assertEqual(mapA.layer.getMain(), layers[0].id, '默认图层即主图层')
    assertEqual(layers[0].visible, true, '默认图层可见')
    assert(mapA.isDestroyed() === false, '初始未销毁')
    assert(typeof mapA.ready === 'function', 'ready 方法存在')
    await mapA.ready()
  })

  await runStep('默认纯净地图 DOM（隐藏 Cesium 内置 UI）', async () => {
    const host = document.createElement('div')
    host.style.width = '320px'
    host.style.height = '240px'
    document.body.appendChild(host)
    let probe
    try {
      probe = await sdk.createMap({ container: host, clientId: 'ui-probe' })
      const probeViewer = probe.getViewer()
      const chromeSelectors = [
        '.cesium-viewer-toolbar',
        '.cesium-viewer-bottom',
        '.cesium-viewer-animationContainer',
        '.cesium-viewer-timelineContainer',
        '.cesium-viewer-fullscreenContainer',
        '.cesium-viewer-vrContainer',
        '.cesium-viewer-geocoderContainer',
        '.cesium-viewer-infoBoxContainer',
        '.cesium-viewer-selectionIndicatorContainer',
        '.cesium-widget-credits',
        '.cesium-credit-logoContainer',
        '.cesium-credit-lightbox-overlay',
      ]
      for (const selector of chromeSelectors) {
        assert(host.querySelector(selector) === null, `默认地图容器内不应渲染 ${selector}`)
      }
      assertEqual(
        document.querySelectorAll('.cesium-credit-lightbox-overlay').length,
        0,
        '默认版权弹层不挂载到文档',
      )
      const nodes = Array.from(host.querySelectorAll('*')).map(
        (node) => `${node.tagName}.${typeof node.className === 'string' ? node.className : ''}`,
      )
      assertEqual(
        nodes,
        [
          'DIV.cesium-viewer',
          'DIV.cesium-viewer-cesiumWidgetContainer',
          'DIV.cesium-widget',
          'CANVAS.',
        ],
        '地图容器内只保留画布与必要包裹节点',
      )
      assertEqual(host.querySelectorAll('canvas').length, 1, '只保留地图画布')
      assert(probeViewer.creditDisplay.container.isConnected === false, '版权信息容器不挂载到文档')

      probe.destroy()
      probe = undefined
      assertEqual(probeViewer.isDestroyed(), true, '默认清理空容器后 Viewer 仍可正常销毁')
      assertEqual(host.innerHTML, '', '销毁后清空地图容器')
    } finally {
      if (probe && !probe.isDestroyed()) probe.destroy()
      host.remove()
    }
  })

  await runStep('viewerOptions 可显式恢复内置控件与版权信息', async () => {
    const host = document.createElement('div')
    host.style.width = '320px'
    host.style.height = '240px'
    const credits = document.createElement('div')
    document.body.appendChild(host)
    document.body.appendChild(credits)
    let probe
    try {
      probe = await sdk.createMap({
        container: host,
        clientId: 'ui-opt-in',
        viewerOptions: { homeButton: true, creditContainer: credits },
      })
      const probeViewer = probe.getViewer()
      assert(host.querySelector('.cesium-viewer-toolbar') !== null, '开启 homeButton 后保留工具条')
      assert(host.querySelector('.cesium-home-button') !== null, 'homeButton 覆盖默认配置后显示')
      assert(credits.querySelector('.cesium-widget-credits') !== null, '显式 creditContainer 后版权信息展示在指定容器')
      assert(credits.textContent.trim().length > 0, '版权信息内容非空')

      probe.destroy()
      probe = undefined
      assertEqual(probeViewer.isDestroyed(), true, '显式开启 UI 后 Viewer 仍可正常销毁')
    } finally {
      if (probe && !probe.isDestroyed()) probe.destroy()
      host.remove()
      credits.remove()
    }
  })

  let changesA = []
  let eventsA = []

  await runStep('实体系列创建与查询', async () => {
    mapA.onAny((payload) => eventsA.push(payload))
    mapA.onChange((message) => changesA.push(message))
    mainA = mapA.layer.getMain()

    const pointId = mapA.entity.point({
      id: 'p1',
      position: [116.39, 39.9, 0],
      style: { pixelSize: 12, color: '#ff0000' },
    })
    assertEqual(pointId, 'p1', '点 id')
    const p1 = mapA.entity.get('p1')
    assertEqual(p1.type, 'entity:point', '点类型')
    assertEqual(p1.layerId, mainA, '点默认归属主图层')
    assertEqual(p1.position, { lng: 116.39, lat: 39.9, height: 0 }, '点坐标归一化')
    assertEqual(p1.style, { pixelSize: 12, color: '#ff0000' }, '点样式')
    assert(viewerA.dataSources.length >= 1, 'Viewer 数据源存在')
    const ds = findDataSource(viewerA, mainA)
    assert(ds && ds.entities.getById('p1'), 'Cesium Entity 已创建')

    mapA.entity.polyline({
      id: 'l1',
      positions: [
        [116.35, 39.95, 0],
        [116.45, 39.95, 0],
      ],
      style: { width: 3, color: '#00ff00' },
    })
    mapA.entity.polygon({
      id: 'g1',
      positions: [
        [116.35, 39.95, 0],
        [116.37, 39.95, 0],
        [116.37, 39.97, 0],
        [116.35, 39.97, 0],
      ],
      style: { fillColor: '#0000ff80', outline: true, outlineColor: '#ffffff' },
    })
    mapA.entity.billboard({
      id: 'b1',
      position: [117.0, 40.0, 0],
      style: {
        image:
          'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjQiIGZpbGw9InJlZCIvPjwvc3ZnPg==',
        width: 24,
        height: 24,
      },
    })
    mapA.entity.label({
      id: 't1',
      position: [117.2, 40.2, 0],
      style: { text: '测试标牌', font: '14px sans-serif', fillColor: '#ffff00' },
    })
    mapA.entity.model({
      id: 'm1',
      position: [117.4, 40.4, 0],
      selfVisible: false,
      style: {
        uri: 'data:model/gltf-binary;base64,AAAA',
        scale: 1,
        minimumPixelSize: 16,
      },
    })
    mapA.entity.box({
      id: 'bx1',
      position: [100, 20, 100],
      style: { dimensions: { length: 10, width: 10, height: 10 }, color: '#ff00ff' },
    })
    mapA.entity.plane({
      id: 'pl1',
      position: [100, 20, 100],
      style: {
        dimensions: { x: 10, y: 10 },
        normal: { x: 0, y: 0, z: 1 },
        color: '#00ffff',
      },
    })

    assertEqual(mapA.entity.get('l1').type, 'entity:polyline', '线类型')
    assertEqual(mapA.entity.get('g1').style.fillColor, '#0000ff80', '面色')
    assertEqual(mapA.entity.get('b1').type, 'entity:billboard', '图标类型')
    assertEqual(mapA.entity.get('t1').type, 'entity:label', '标牌类型')
    assertEqual(mapA.entity.get('m1').type, 'entity:model', '模型类型')
    assertEqual(mapA.entity.get('bx1').type, 'entity:box', '几何体类型')
    assertEqual(mapA.entity.get('pl1').type, 'entity:plane', '平面类型')
    assertEqual(mapA.layer.getEntities(mainA).length, 8, '主图层对象数')

    const addMessages = changesA.filter((message) => message.module === 'entity' && message.action === 'add')
    assertEqual(addMessages.length, 8, 'onChange 收到 8 条 entity:add')
    for (const message of addMessages) {
      assertEqual(message.schemaVersion, 1, '消息版本')
      assertEqual(message.source, 'A', '消息 source')
      assert(message.timestamp > 0, '消息 timestamp')
      assert(!JSON.stringify(message).includes('Cesium'), '消息不包含 Cesium 引用')
      JSON.stringify(message)
    }
    assert(eventsA.some((payload) => payload.module === 'entity' && payload.action === 'add'), 'onAny 收到新增')
    assertEqual(mapA.entity.get('p1').style.pixelSize, 12, 'get 返回与创建一致')
  })

  await runStep('重复 id、非法参数与 id 复用', async () => {
    assertThrows(
      () => mapA.entity.point({ id: 'p1', position: [0, 0, 0] }),
      '重复 id 应报错',
    )
    assertThrows(() => mapA.entity.point({ position: [0, 0, 0], style: { color: 'not-a-color' } }), '非法颜色应报错')
    assertThrows(() => mapA.entity.point({ position: [200, 0, 0] }), '越界经度应报错')
    assertThrows(() => mapA.entity.point({ position: [0, 0, 0], style: { nope: 1 } }), '未知样式字段应报错')
    assertThrows(() => mapA.entity.billboard({ position: [0, 0, 0] }), 'billboard 缺少 image 应报错')
    assertThrows(
      () => mapA.entity.label({ position: [0, 0, 0], style: { text: 'x' }, meta: { fn: () => {} } }),
      'meta 不可序列化应报错',
    )

    const tempId = mapA.entity.point({ id: 'reuse', position: [1, 1, 0] })
    const removeEvents = []
    const token = mapA.entity.on('remove', (payload) => {
      removeEvents.push({ payload, current: mapA.entity.get(payload.id) })
    })
    mapA.entity.remove(tempId)
    mapA.entity.off(token)
    assertEqual(mapA.entity.get(tempId), null, '删除后 get 返回 null')
    assertEqual(removeEvents[0].current, null, 'remove 事件回调中 get 已是 null')
    assert(removeEvents[0].payload.snapshot.id === tempId, 'remove 事件携带快照')
    assertThrows(() => mapA.entity.remove(tempId), '重复删除应报错')
    assertThrows(() => mapA.entity.update('not-exist', { style: {} }), '更新不存在对象应报错')
    const reused = mapA.entity.point({ id: 'reuse', position: [1, 1, 0] })
    assertEqual(reused, 'reuse', '删除后 id 可复用')
    mapA.entity.remove(reused)
  })

  await runStep('图层显隐与自身显隐互不改写', async () => {
    assertEqual(mapA.entity.get('p1').selfVisible, true, '初始自身显隐')
    mapA.layer.hide(mainA)
    const ds = findDataSource(viewerA, mainA)
    assertEqual(ds.show, false, 'dataSource.show false')
    assertEqual(mapA.entity.get('p1').selfVisible, true, '隐藏图层不改写自身显隐')
    assertEqual(ds.entities.getById('p1').show, true, '隐藏图层不改写 Cesium Entity.show')
    assertEqual(mapA.layer.get(mainA).visible, false, '图层记录 visible false')
    const hiddenMessage = changesA.find(
      (message) => message.module === 'layer' && message.action === 'visibilityChange' && message.visible === false,
    )
    assert(hiddenMessage && hiddenMessage.snapshot.visible === false, '图层显隐变更消息')
    mapA.layer.show(mainA)
    assertEqual(ds.show, true, 'dataSource.show true')

    mapA.entity.setSelfVisible('p1', false)
    assertEqual(mapA.entity.get('p1').selfVisible, false, 'setSelfVisible false')
    assertEqual(ds.entities.getById('p1').show, false, 'Cesium Entity.show false')
    assertEqual(mapA.layer.get(mainA).visible, true, '改自身显隐不改写图层 visible')
    assert(
      changesA.some((message) => message.module === 'entity' && message.action === 'selfVisibleChange'),
      'selfVisibleChange 消息',
    )
    mapA.entity.setSelfVisible('p1', true)
    assertEqual(ds.entities.getById('p1').show, true, '恢复自身显隐')
  })

  await runStep('raw 一级类游离于图层体系', async () => {
    const before = changesA.length
    const rawPoint = mapA.raw.point({ position: [116.6, 39.7, 0], style: { pixelSize: 6, color: '#ffffff' } })
    assert(rawPoint.id && rawPoint.entity, 'raw 返回包装对象')
    assert(rawPoint.entity.id === rawPoint.id, 'raw.entity 为 Cesium Entity')
    assert(rawPoint.raw === rawPoint.entity, 'raw.raw 指向原始 Entity')
    assert(viewerA.entities.getById(rawPoint.id), 'raw 实体已加入 viewer.entities')
    assert(!mapA.layer.getEntities(mainA).some((info) => info.id === rawPoint.id), 'raw 不进入图层查询')
    assertEqual(changesA.length, before, 'raw 不触发 onChange')
    const rawLine = mapA.raw.line({ positions: [[116.6, 39.7, 0], [116.7, 39.8, 0]] })
    assert(rawLine.id !== rawPoint.id, 'raw id 唯一')
    const rawBox = mapA.raw.box({
      position: [117.6, 40.6, 10],
      style: { dimensions: { length: 10, width: 10, height: 10 }, color: '#ffffff' },
    })
    assert(viewerA.entities.getById(rawBox.id), 'raw 几何体已创建')
  })

  await runStep('拾取：点、隐藏图层、raw 不返回', async () => {
    mapA.camera.setView({ lng: 116.39, lat: 39.9, height: 500000, heading: 0, pitch: -90, roll: 0 })
    await waitFrames(3)
    const world = mapA.utils.lngLatToCartesian(116.39, 39.9, 0)
    const screen = mapA.utils.worldToScreen(world)
    assert(screen, 'worldToScreen 有结果')
    const picks = mapA.mouseEvent.pick({ x: screen.x, y: screen.y })
    assert(picks.some((item) => item.id === 'p1'), 'pick 命中 p1')
    const hit = picks.find((item) => item.id === 'p1')
    assertEqual(hit.type, 'entity:point', 'pick 与 get 同构（type）')
    assertEqual(hit.layerId, mainA, 'pick 含 layerId')
    assert(hit.screen && hit.mouse && hit.world, 'pick 含坐标')
    assert(!picks.some((item) => String(item.id).includes('raw')), 'pick 不返回 raw')

    mapA.layer.hide(mainA)
    await waitFrames(2)
    assertEqual(mapA.mouseEvent.pick({ x: screen.x, y: screen.y }).length, 0, '隐藏图层拾取不到')
    mapA.layer.show(mainA)
    await waitFrames(2)

    mapA.entity.setSelfVisible('p1', false)
    await waitFrames(2)
    assertEqual(mapA.mouseEvent.pick({ x: screen.x, y: screen.y }).length, 0, '自身隐藏后拾取不到')
    mapA.entity.setSelfVisible('p1', true)
    await waitFrames(2)

    let clicks = 0
    const token = mapA.mouseEvent.leftClick(() => {
      clicks += 1
    })
    mapA.mouseEvent.unLeftClick(token)
    assertEqual(clicks, 0, '取消订阅后不触发')

    // Primitive 点拾取与图层/自身显隐
    const primitivePickId = mapA.primitive.point({
      id: 'ppick',
      position: [114.5, 38.5, 0],
      style: { pixelSize: 12, color: '#00ff00' },
    })
    mapA.camera.setView({ lng: 114.5, lat: 38.5, height: 500000, heading: 0, pitch: -90, roll: 0 })
    await waitFrames(3)
    const primitiveScreen = mapA.utils.worldToScreen(mapA.utils.lngLatToCartesian(114.5, 38.5, 0))
    assert(primitiveScreen, 'primitive worldToScreen 有结果')
    const primitivePicks = mapA.mouseEvent.pick({ x: primitiveScreen.x, y: primitiveScreen.y })
    assert(
      primitivePicks.some((item) => item.id === primitivePickId),
      'pick 命中 primitive',
    )
    mapA.primitive.setSelfVisible(primitivePickId, false)
    await waitFrames(2)
    const primitiveHiddenPicks = mapA.mouseEvent.pick({ x: primitiveScreen.x, y: primitiveScreen.y })
    assertEqual(
      primitiveHiddenPicks.length,
      0,
      `primitive 自身隐藏后拾取不到（实际 ${primitiveHiddenPicks.map((item) => item.id).join(',')}）`,
    )
    mapA.primitive.setSelfVisible(primitivePickId, true)
    mapA.layer.hide(mainA)
    await waitFrames(2)
    assertEqual(
      mapA.mouseEvent.pick({ x: primitiveScreen.x, y: primitiveScreen.y }).length,
      0,
      'primitive 所在图层隐藏后拾取不到',
    )
    mapA.layer.show(mainA)
    mapA.primitive.remove(primitivePickId)
  })

  await runStep('更新、事件与补丁限制', async () => {
    const before = changesA.length
    mapA.entity.update('p1', { style: { pixelSize: 16, color: '#0000ff' } })
    const updated = mapA.entity.get('p1')
    assertEqual(updated.style.pixelSize, 16, 'update 生效')
    const ds = findDataSource(viewerA, mainA)
    assertEqual(ds.entities.getById('p1').point.pixelSize.getValue(), 16, 'Cesium 图形同步更新')
    const updateMessage = changesA.slice(before).find((message) => message.action === 'update')
    assert(updateMessage && updateMessage.snapshot.style.pixelSize === 16, 'update 事件携带完整快照')
    assertThrows(() => mapA.entity.update('p1', { id: 'other' }), 'update 不允许改 id')
    assertThrows(() => mapA.entity.update('p1', { layerId: mainA }), 'update 不允许改图层')
    assertThrows(() => mapA.entity.update('p1', { selfVisible: false }), 'update 不允许改 selfVisible')
    mapA.entity.update('p1', { meta: { label: 'point-one' } })
    assertEqual(mapA.entity.get('p1').meta.label, 'point-one', 'meta 更新')
    mapA.entity.update('p1', { meta: undefined })
    assertEqual(mapA.entity.get('p1').meta, undefined, 'meta 清除')
    mapA.entity.update('p1', { position: [116.3901, 39.9001, 10] })
    assertEqual(mapA.entity.get('p1').position.height, 10, '位置更新')
  })

  await runStep('图层 CRUD、主图层、meta、排序、跨图层移动', async () => {
    const layer2 = mapA.layer.add({ id: 'layer2', name: '第二层', meta: { k: 1 } })
    assertEqual(layer2, 'layer2', '指定图层 id')
    mapA.layer.setMetaKey('layer2', 'k2', { nested: true })
    const metaRef = mapA.layer.getMeta('layer2')
    metaRef.k = 999
    assertEqual(mapA.layer.getMeta('layer2').k, 1, 'getMeta 返回副本')
    mapA.layer.deleteMetaKey('layer2', 'k2')
    assertEqual(mapA.layer.getMeta('layer2'), { k: 1 }, '删除 meta key')
    assertThrows(() => mapA.layer.setMeta('layer2', { fn: () => {} }), '图层 meta 必须可序列化')

    mapA.layer.setMain('layer2')
    assertEqual(mapA.layer.getMain(), 'layer2', '切换主图层')
    assert(mapA.layer.list().some((layer) => layer.id === 'layer2'), 'list 包含新图层')
    assertThrows(() => mapA.layer.remove('layer2'), '主图层不可直接删除')
    const defaultInLayer2 = mapA.entity.point({ id: 'p-layer2', position: [118, 31, 0] })
    assertEqual(mapA.entity.get(defaultInLayer2).layerId, 'layer2', '新实体默认归当前主图层')

    mapA.layer.rename('layer2', '第二层改名', '描述')
    assertEqual(mapA.layer.get('layer2').name, '第二层改名', '图层重命名')

    // 跨图层移动：id、自身显隐保留
    mapA.entity.setSelfVisible('p1', false)
    mapA.layer.moveEntity('p1', 'layer2')
    await Promise.resolve()
    await Promise.resolve()
    const moved = mapA.entity.get('p1')
    assertEqual(moved.layerId, 'layer2', '移动后 layerId 更新')
    assertEqual(moved.selfVisible, false, '移动保留自身显隐')
    const dsMain = findDataSource(viewerA, mainA)
    const ds2 = findDataSource(viewerA, 'layer2')
    if (!dsMain || !ds2) {
      const names = []
      for (let i = 0; i < viewerA.dataSources.length; i += 1) names.push(viewerA.dataSources.get(i).name)
      throw new Error(`数据源查找失败: 期望 ${mainA}/layer2，实际 ${JSON.stringify(names)}`)
    }
    assert(!dsMain.entities.getById('p1') && ds2.entities.getById('p1'), 'Cesium Entity 已迁移数据源')
    assert(
      changesA.some((message) => message.module === 'entity' && message.action === 'layerChange'),
      'layerChange 消息',
    )
    mapA.entity.setSelfVisible('p1', true)

    // 目标图层不存在：warn 并回退主图层
    const originalWarn = console.warn
    const warnings = []
    console.warn = (...args) => warnings.push(args.join(' '))
    try {
      mapA.layer.moveEntity('p1', 'missing-layer')
    } finally {
      console.warn = originalWarn
    }
    assertEqual(mapA.entity.get('p1').layerId, 'layer2', '不存在目标图层回退主图层')
    assert(warnings.some((text) => text.includes('不存在')), '回退时输出 warning')

    // 排序只影响 list 顺序
    const orderBefore = mapA.layer.list().map((layer) => layer.id)
    mapA.layer.moveUp('layer2')
    const orderAfter = mapA.layer.list().map((layer) => layer.id)
    assertEqual(orderAfter[0], 'layer2', 'moveUp 影响列表顺序')
    assert(orderAfter.join(',') !== orderBefore.join(','), '顺序发生变化')
    mapA.layer.moveDown('layer2')

    // 清空图层
    const clearEvents = []
    const token = mapA.entity.on('remove', (payload) => clearEvents.push(payload.id))
    mapA.layer.clear('layer2')
    mapA.entity.off(token)
    assertEqual(mapA.layer.get('layer2') !== null, true, 'clear 保留图层')
    assertEqual(mapA.layer.getEntities('layer2').length, 0, 'clear 清空对象')
    assert(clearEvents.includes('p1') && clearEvents.includes('p-layer2'), 'clear 触发实体 remove')
    assert(
      changesA.some((message) => message.module === 'layer' && message.action === 'clear'),
      'layer:clear 消息',
    )

    // 切换回默认主图层，删除非主图层
    mapA.layer.setMain(mainA)
    assertThrows(() => mapA.layer.remove(mainA), '主图层仍不可直接删除')
    mapA.layer.remove('layer2')
    assertEqual(mapA.layer.get('layer2'), null, '非主图层可删除')

    // 图层聚合配置
    mapA.layer.setClustering(mainA, {
      enabled: true,
      pixelRange: 60,
      minimumClusterSize: 2,
      clusterLabels: true,
    })
    const clusterMain = mapA.layer.getClustering(mainA)
    assertEqual(clusterMain.enabled, true, '聚合启用')
    assertEqual(clusterMain.pixelRange, 60, '聚合像素范围')
    assertEqual(clusterMain.minimumClusterSize, 2, '聚合最小数量')
    assertEqual(clusterMain.clusterBillboards, true, '聚合默认包含图标')
    const mainDataSource = findDataSource(viewerA, mainA)
    assert(mainDataSource.clustering.enabled === true, 'Cesium EntityCluster 已启用')
    assert(mainDataSource.clustering.pixelRange === 60, 'Cesium EntityCluster pixelRange 生效')
    assert(
      changesA.some((message) => message.module === 'layer' && message.action === 'clusteringChange'),
      '聚合配置变更进入 onChange',
    )
    assertThrows(() => mapA.layer.setClustering(mainA, { minimumClusterSize: 1 }), '非法聚合数量应报错')
    assertThrows(() => mapA.layer.setClustering(mainA, { unknownKey: true }), '未知聚合字段应报错')
  })

  await runStep('Tileset 管理器（本地空 tileset）', async () => {
    const ready = waitEvent(mapA, 'tileset:ready', 8000)
    const tsId = mapA.tileset.add({
      id: 'ts1',
      url: '/tests/fixtures/empty-tileset.json',
      tilesetOptions: {},
    })
    assertEqual(tsId, 'ts1', 'tileset id')
    const payload = await ready
    assertEqual(payload.type, 'tileset:tileset', 'tileset ready 事件')
    assert(mapA.tileset.get('ts1'), 'tileset 可通过管理器查询')
    assert(
      mapA.tileset.list().some((item) => item.id === 'ts1'),
      'tileset 列表包含新增项',
    )
    assert(
      changesA.some((message) => message.module === 'tileset' && message.action === 'add'),
      'tileset 新增进入 onChange',
    )
    assert(
      !changesA.some((message) => message.module === 'tileset' && message.action === 'ready'),
      'tileset:ready 不进入 onChange',
    )

    const readyAfterUpdate = waitEvent(mapA, 'tileset:ready', 8000)
    mapA.tileset.update('ts1', { tilesetOptions: { maximumScreenSpaceError: 16 } })
    await readyAfterUpdate
    assertEqual(mapA.tileset.get('ts1').style.options.maximumScreenSpaceError, 16, 'tileset 配置更新')
    assert(
      changesA.some((message) => message.module === 'tileset' && message.action === 'update'),
      'tileset 更新进入 onChange',
    )
  })

  await runStep('3D Tiles 样式、CustomShader、裁剪平面与要素拾取', async () => {
    const sampleUrl = '/tests/fixtures/cesium-sample-tileset/tileset.json'
    const sampleId = 'ts-visual'
    const shader = {
      lightingModel: 'unlit',
      uniforms: { u_color: { type: 'vec4', value: [0.1, 0.6, 0.9, 1] } },
      fragmentShaderText:
        'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) { material.diffuse = u_color.rgb; }',
    }
    let readyCount = 0
    const readyCounter = mapA.tileset.on('ready', (payload) => {
      if (payload.id === sampleId) readyCount += 1
    })
    try {
      const ready = waitEvent(mapA, 'tileset:ready', 12000)
      mapA.tileset.add({
        id: sampleId,
        url: sampleUrl,
        tileStyle: { color: 'color("deepskyblue")' },
        clippingPlanes: {
          planes: [{ normal: { x: 0, y: 0, z: 2 }, distance: 20 }],
          edgeColor: '#00e5ff',
          edgeWidth: 2,
          unionClippingRegions: true,
        },
      })
      await ready
      assertEqual(readyCount, 1, 'tileset add 后 ready 一次')

      let native = findTilesetPrimitive(viewerA, 'cesium-sample-tileset')
      assert(native, '示例 tileset 已挂到原生场景')
      assert(native.style && native.style.style.color === 'color("deepskyblue")', 'add 直接套用 3D Tiles 样式')
      const initialStyle = mapA.tileset.getStyle(sampleId)
      assertEqual(initialStyle.color, 'color("deepskyblue")', 'getStyle 读回声明式样式')
      assertEqual(native.clippingPlanes.length, 1, 'add 直接套用裁剪平面集合')
      assert(Math.abs(native.clippingPlanes.get(0).distance - 10) < 1e-9, '裁剪平面 distance 随法线归一化')
      assertEqual(mapA.tileset.getClippingPlanes(sampleId).planes[0].distance, 10, '描述模型保存归一化后的裁剪平面')
      assertEqual(native.clippingPlanes.edgeWidth, 2, '裁剪边缘宽度生效')
      assertEqual(native.clippingPlanes.unionClippingRegions, true, '裁剪布尔模式生效')

      const updatesBeforeStyle = changesA.length
      mapA.tileset.setStyle(sampleId, { color: 'color("orange")', show: '${Height} > 0' })
      assertEqual(readyCount, 1, '只更新样式不触发 ready')
      assert(findTilesetPrimitive(viewerA, 'cesium-sample-tileset') === native, '只更新样式不重建原生 tileset')
      assert(native.style.style.color === 'color("orange")', '样式原地应用到 Cesium3DTileStyle')
      assert(
        changesA
          .slice(updatesBeforeStyle)
          .some((message) => message.module === 'tileset' && message.action === 'update'),
        '样式变更进入 onChange update',
      )

      const reloaded = waitEvent(mapA, 'tileset:ready', 12000)
      mapA.tileset.update(sampleId, { tilesetOptions: { maximumScreenSpaceError: 8 } })
      await reloaded
      const reloadedNative = findTilesetPrimitive(viewerA, 'cesium-sample-tileset')
      assert(reloadedNative && reloadedNative !== native, '源配置更新后重新加载原生 tileset')
      assertEqual(reloadedNative.style.style.color, 'color("orange")', '源重载后重新套用当前样式')
      assertEqual(reloadedNative.clippingPlanes.length, 1, '源重载后重新套用当前裁剪平面')
      assertEqual(readyCount, 2, '源配置更新后 ready 一次')
      native = reloadedNative

      assertThrows(
        () => mapA.tileset.setCustomShader(sampleId, shader),
        'tileStyle 与 customShader 同时存在应报错',
      )
      assert(native.customShader === undefined, '互斥校验失败不应写入 CustomShader')
      assertEqual(mapA.tileset.getStyle(sampleId).color, 'color("orange")', '互斥校验失败保留原样式')

      const shaderChangesBefore = changesA.length
      mapA.tileset.update(sampleId, { tileStyle: null, customShader: shader })
      assertEqual(mapA.tileset.getStyle(sampleId), null, 'update 同时清除 tileStyle')
      assert(native.style === undefined, '清除样式后原生 style 为空')
      assert(native.customShader && native.customShader.uniforms.u_color.value.x === 0.1, 'CustomShader uniform 已转为 Cesium 值')
      assertEqual(mapA.tileset.getCustomShader(sampleId).lightingModel, 'unlit', 'getCustomShader 读回枚举')
      assertEqual(native.customShader.lightingModel, 0, 'CustomShader lightingModel 映射为 UNLIT')
      assert(findTilesetPrimitive(viewerA, 'cesium-sample-tileset') === native, '只更新 CustomShader 不重建 tileset')
      assertEqual(readyCount, 2, '只更新 CustomShader 不触发 ready')
      assert(
        changesA
          .slice(shaderChangesBefore)
          .some((message) => message.module === 'tileset' && message.action === 'update'),
        'CustomShader 变更进入 onChange update',
      )

      assertThrows(
        () => mapA.tileset.setCustomShader(sampleId, { fragmentShaderText: 'void main() {}' }),
        '缺少 fragmentMain 的 shader 应报错',
      )
      assert(native.customShader && !native.customShader.isDestroyed(), '失败的 shader 更新保留旧 CustomShader')

      const previousClipping = native.clippingPlanes
      mapA.tileset.setClippingPlanes(sampleId, {
        planes: [{ normal: { x: 0, y: 0, z: 1 }, distance: 10 }],
        enabled: false,
        edgeColor: '#ffcc00',
        edgeWidth: 3,
      })
      assert(native.clippingPlanes !== previousClipping, '裁剪平面更新替换原生集合')
      assert(previousClipping.isDestroyed(), '旧裁剪集合由 Cesium setter 销毁')
      assertEqual(native.clippingPlanes.length, 1, '新裁剪集合平面数')
      assertEqual(native.clippingPlanes.enabled, false, '新裁剪集合 enabled 生效')
      assertEqual(native.clippingPlanes.edgeWidth, 3, '新裁剪集合 edgeWidth 生效')
      assertEqual(readyCount, 2, '只更新裁剪平面不触发 ready')
      assertEqual(mapA.tileset.getClippingPlanes(sampleId).planes[0].normal.z, 1, 'getClippingPlanes 读回归一化平面')

      mapA.tileset.setCustomShader(sampleId, null)
      assert(native.customShader === undefined, 'setCustomShader(null) 清除原生 shader')
      assertEqual(mapA.tileset.getCustomShader(sampleId), null, '清除后 getCustomShader 为 null')
      mapA.tileset.setClippingPlanes(sampleId, null)
      assertEqual(native.clippingPlanes, undefined, 'setClippingPlanes(null) 清除原生裁剪')
      assertEqual(mapA.tileset.getClippingPlanes(sampleId), null, '清除后 getClippingPlanes 为 null')

      // 真实要素拾取：将相机放到 Cesium 示例建筑群，等待 tilesLoaded 后在画布上寻找命中点。
      mapA.camera.setView({ lng: -75.6121, lat: 40.0425, height: 300, heading: 20, pitch: -45, roll: 0 })
      let loaded = false
      const loadDeadline = performance.now() + 10000
      while (performance.now() < loadDeadline) {
        await waitFrames(4)
        if (native.tilesLoaded) {
          loaded = true
          break
        }
      }
      assert(loaded, '示例 3D Tiles 内容加载完成')

      let hitScreen
      let hit
      for (let y = 80; y < 560 && !hitScreen; y += 20) {
        for (let x = 80; x < 760; x += 20) {
          const picks = mapA.tileset.pick({ x, y }, { limit: 4 })
          if (picks.length > 0) {
            hitScreen = { x, y }
            hit = picks[0]
            break
          }
        }
      }
      assert(hitScreen && hit, '能在示例 3D Tiles 上拾取到内容要素')
      assertEqual(hit.type, 'tileset:feature', '专用拾取结果类型')
      assertEqual(hit.tilesetId, sampleId, '拾取结果所属 tileset')
      assertEqual(hit.layerId, mainA, '拾取结果所属图层')
      assert(typeof hit.featureId === 'number' && Number.isFinite(hit.featureId), '拾取结果包含 featureId')
      assert(Object.keys(hit.properties).length > 0, '拾取结果包含纯 JSON 要素属性快照')
      assert(Number.isFinite(hit.world.x) && Number.isFinite(hit.world.y) && Number.isFinite(hit.world.z), '拾取结果包含世界坐标')
      assertEqual(JSON.parse(JSON.stringify(hit)).featureId, hit.featureId, '拾取结果可直接 JSON 序列化')

      const unifiedPicks = mapA.mouseEvent.pick(hitScreen)
      assert(
        unifiedPicks.some(
          (item) => item.type === 'tileset:feature' && item.tilesetId === sampleId && item.featureId === hit.featureId,
        ),
        'mouseEvent.pick 统一返回 3D Tiles 内容要素',
      )
      assertEqual(mapA.tileset.pick(hitScreen, { tilesetId: 'ts1' }).length, 0, 'tilesetId 过滤只保留目标 tileset')
      assertThrows(() => mapA.tileset.pick(hitScreen, { limit: 0 }), 'tileset.pick limit 必须为正整数')
      assertThrows(() => mapA.tileset.pick(hitScreen, { tilesetId: 'missing-tileset' }), 'tileset.pick 不存在的 tilesetId 应报错')

      mapA.tileset.setSelfVisible(sampleId, false)
      await waitFrames(2)
      assertEqual(mapA.tileset.pick(hitScreen).length, 0, '自身隐藏后拾取不到 3D Tiles 要素')
      mapA.tileset.setSelfVisible(sampleId, true)
      await waitFrames(2)
      assert(mapA.tileset.pick(hitScreen).length > 0, '重新显示后可再次拾取')

      mapA.tileset.setStyle(sampleId, { show: 'false' })
      await waitFrames(3)
      assertEqual(mapA.tileset.pick(hitScreen).length, 0, '样式隐藏的 3D Tiles 要素拾取不到')
      mapA.tileset.setStyle(sampleId, null)

      mapA.tileset.remove(sampleId)
      await waitFrames(2)
      assertEqual(findTilesetPrimitive(viewerA, 'cesium-sample-tileset'), undefined, '移除对象后原生 tileset 已清理')
      assertEqual(mapA.tileset.get(sampleId), null, '移除后 get 为 null')
    } finally {
      mapA.tileset.off(readyCounter)
    }
  })

  await runStep('Primitive 12 种类型、校验与事件', async () => {
    const primitiveBefore = changesA.length
    const ids = {}
    ids.point = mapA.primitive.point({ id: 'prim-point', position: [110, 30, 0], style: { pixelSize: 10, color: '#ff0000' } })
    ids.polyline = mapA.primitive.polyline({
      id: 'prim-line',
      positions: [
        [110.1, 30.1, 0],
        [110.2, 30.2, 0],
      ],
      style: { width: 3, color: '#00ff00' },
    })
    ids.billboard = mapA.primitive.billboard({
      id: 'prim-billboard',
      position: [110.3, 30.3, 0],
      style: {
        image:
          'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjQiIGZpbGw9InJlZCIvPjwvc3ZnPg==',
        width: 20,
        height: 20,
      },
    })
    ids.polygon = mapA.primitive.polygon({
      id: 'prim-polygon',
      positions: [
        [110.4, 30.4, 0],
        [110.5, 30.4, 0],
        [110.5, 30.5, 0],
      ],
      style: { fillColor: '#0000ff80' },
    })
    ids.box = mapA.primitive.box({
      id: 'prim-box',
      position: [110.6, 30.6, 50],
      style: { dimensions: { length: 10, width: 10, height: 10 }, color: '#ffaa00' },
    })
    ids.cylinder = mapA.primitive.cylinder({
      id: 'prim-cylinder',
      position: [110.7, 30.7, 50],
      style: { length: 20, topRadius: 5, bottomRadius: 5, color: '#00aaff' },
    })
    ids.ellipse = mapA.primitive.ellipse({
      id: 'prim-ellipse',
      position: [110.8, 30.8, 0],
      style: { semiMajorAxis: 50, semiMinorAxis: 20, fillColor: '#ffff00' },
    })
    ids.ellipsoid = mapA.primitive.ellipsoid({
      id: 'prim-ellipsoid',
      position: [110.9, 30.9, 50],
      style: { radii: { x: 10, y: 20, z: 30 }, color: '#ff00ff' },
    })
    ids.corridor = mapA.primitive.corridor({
      id: 'prim-corridor',
      positions: [
        [111.0, 31.0, 0],
        [111.1, 31.1, 0],
      ],
      style: { width: 20, fillColor: '#00ffff' },
    })
    ids.rectangle = mapA.primitive.rectangle({
      id: 'prim-rectangle',
      style: {
        coordinates: { west: 111.2, south: 31.2, east: 111.3, north: 31.3 },
        fillColor: '#ff8800',
      },
    })
    ids.wall = mapA.primitive.wall({
      id: 'prim-wall',
      positions: [
        [111.4, 31.4, 0],
        [111.5, 31.5, 0],
      ],
      style: { maximumHeights: [20, 20], minimumHeights: [0, 0], fillColor: '#8800ff' },
    })
    ids.polylineVolume = mapA.primitive.polylineVolume({
      id: 'prim-volume',
      positions: [
        [111.6, 31.6, 0],
        [111.7, 31.7, 0],
      ],
      style: { shape: { type: 'circle', radius: 5 }, fillColor: '#008888' },
    })
    for (const [kind, id] of Object.entries(ids)) {
      assert(mapA.primitive.get(id), `primitive ${kind} 可查询`)
      assert(mapA.layer.getEntities(mainA).some((info) => info.id === id), `primitive ${kind} 绑定图层`)
    }
    assertEqual(
      changesA.slice(primitiveBefore).filter((message) => message.module === 'primitive' && message.action === 'add').length,
      12,
      'primitive 新增进入 onChange',
    )
    assert(
      changesA.slice(primitiveBefore).every((message) => message.source === 'A'),
      'primitive 消息 source',
    )
    // 描边与贴地支持
    mapA.primitive.polygon({
      id: 'prim-outline-polygon',
      positions: [
        [110.95, 30.1, 0],
        [111.05, 30.1, 0],
        [111.05, 30.2, 0],
      ],
      style: { fillColor: '#00ff0055', outline: true, outlineColor: '#ffffff' },
    })
    mapA.primitive.box({
      id: 'prim-outline-box',
      position: [111.1, 30.75, 30],
      style: { dimensions: { length: 10, width: 10, height: 10 }, outline: true, outlineColor: '#ffffff' },
    })
    mapA.primitive.cylinder({
      id: 'prim-outline-cylinder',
      position: [111.15, 30.8, 30],
      style: { length: 20, topRadius: 5, bottomRadius: 5, outline: true, outlineColor: '#ffffff' },
    })
    mapA.primitive.ellipse({
      id: 'prim-outline-ellipse',
      position: [111.2, 30.85, 0],
      style: { semiMajorAxis: 50, semiMinorAxis: 20, outline: true, outlineColor: '#ffffff' },
    })
    mapA.primitive.ellipsoid({
      id: 'prim-outline-ellipsoid',
      position: [111.25, 30.9, 50],
      style: { radii: { x: 10, y: 20, z: 30 }, outline: true, outlineColor: '#ffffff' },
    })
    mapA.primitive.corridor({
      id: 'prim-outline-corridor',
      positions: [
        [111.3, 30.95, 0],
        [111.35, 31.0, 0],
      ],
      style: { width: 20, outline: true, outlineColor: '#ffffff' },
    })
    mapA.primitive.rectangle({
      id: 'prim-outline-rectangle',
      style: {
        coordinates: { west: 111.4, south: 31.0, east: 111.5, north: 31.1 },
        outline: true,
        outlineColor: '#ffffff',
      },
    })
    mapA.primitive.wall({
      id: 'prim-outline-wall',
      positions: [
        [111.55, 31.15, 0],
        [111.6, 31.2, 0],
      ],
      style: { maximumHeights: [20, 20], minimumHeights: [0, 0], outline: true, outlineColor: '#ffffff' },
    })
    mapA.primitive.polylineVolume({
      id: 'prim-outline-volume',
      positions: [
        [111.65, 31.25, 0],
        [111.7, 31.3, 0],
      ],
      style: { shape: { type: 'circle', radius: 5 }, outline: true, outlineColor: '#ffffff' },
    })
    for (const id of [
      'prim-outline-polygon',
      'prim-outline-box',
      'prim-outline-cylinder',
      'prim-outline-ellipse',
      'prim-outline-ellipsoid',
      'prim-outline-corridor',
      'prim-outline-rectangle',
      'prim-outline-wall',
      'prim-outline-volume',
    ]) {
      assert(mapA.primitive.get(id), `primitive 描边创建成功: ${id}`)
    }

    mapA.primitive.polyline({
      id: 'prim-ground-line',
      positions: [
        [110.95, 30.3, 0],
        [111.05, 30.35, 0],
      ],
      style: { clampToGround: true, width: 3, color: '#ffffff' },
    })
    mapA.primitive.polygon({
      id: 'prim-ground-polygon',
      positions: [
        [110.9, 30.5, 0],
        [111.0, 30.5, 0],
        [111.0, 30.6, 0],
      ],
      style: { heightReference: 'clampToGround', fillColor: '#ff00ff55' },
    })
    assert(mapA.primitive.get('prim-ground-line'), 'primitive 贴地线创建成功')
    assert(mapA.primitive.get('prim-ground-polygon'), 'primitive 贴地面创建成功')
    assertThrows(
      () =>
        mapA.primitive.ellipse({
          position: [0, 0, 0],
          style: { semiMajorAxis: 10, semiMinorAxis: 10, heightReference: 'relativeToGround' },
        }),
      '非法 heightReference 应报错',
    )
    assertThrows(
      () =>
        mapA.primitive.point({
          position: [0, 0, 0],
          style: { heightReference: 'clampToGround' },
        }),
      'primitive point 不支持 heightReference',
    )
    mapA.primitive.update('prim-point', { style: { pixelSize: 14, color: '#00ff00' } })
    assertEqual(mapA.primitive.get('prim-point').style.pixelSize, 14, 'primitive 更新')

    // 几何体 primitive 拾取
    mapA.camera.setView({ lng: 110.4667, lat: 30.4333, height: 500000, heading: 0, pitch: -90, roll: 0 })
    await waitFrames(3)
    const polygonScreen = mapA.utils.worldToScreen(mapA.utils.lngLatToCartesian(110.4667, 30.4333, 0))
    assert(polygonScreen, 'primitive 几何体 worldToScreen 有结果')
    const polygonPicks = mapA.mouseEvent.pick({ x: polygonScreen.x, y: polygonScreen.y })
    assert(
      polygonPicks.some((item) => item.id === 'prim-polygon'),
      `pick 命中几何体 primitive（实际 ${polygonPicks.map((item) => item.id).join(',')}）`,
    )
  })

  let persistentDataSourceId
  await runStep('Primitive 原生类型补齐（label/model/plane/path/particleSystem）', async () => {
    const before = changesA.length
    const modelReady = waitEvent(mapA, 'primitive:ready', 10000)
    const labelId = mapA.primitive.label({
      id: 'prim-label',
      position: [112, 32, 20],
      style: {
        text: 'Primitive Label',
        font: '16px sans-serif',
        fillColor: '#ffffff',
        outlineColor: '#000000',
        outlineWidth: 2,
        scale: 1.2,
      },
    })
    const planeId = mapA.primitive.plane({
      id: 'prim-plane',
      position: [112.2, 32.2, 20],
      style: {
        dimensions: { x: 30, y: 20 },
        normal: { x: 0, y: 0, z: 1 },
        color: '#00ffff',
        outline: true,
        outlineColor: '#ffffff',
      },
    })
    const pathId = mapA.primitive.path({
      id: 'prim-path',
      samples: [
        { time: '2026-01-01T00:00:00Z', position: [112.3, 32.3, 0] },
        { time: '2026-01-01T00:00:10Z', position: [112.4, 32.4, 30] },
      ],
      style: { width: 3, color: '#ff00ff', trailTime: 20 },
    })
    const particleSvg =
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjQiIGZpbGw9IiNmZmZmZmYiLz48L3N2Zz4='
    const particleId = mapA.primitive.particleSystem({
      id: 'prim-particle',
      position: [112.5, 32.5, 0],
      style: { image: particleSvg, emissionRate: 5, lifetime: 2, loop: false },
    })
    const particleAliasId = mapA.primitive.particle({
      id: 'prim-particle-alias',
      position: [112.6, 32.6, 0],
      style: { image: particleSvg, emissionRate: 1, lifetime: 1, loop: false },
    })
    const modelId = mapA.primitive.model({
      id: 'prim-model',
      position: [112.1, 32.1, 20],
      style: { uri: '/tests/fixtures/models/signal-beacon.gltf', scale: 1.5, minimumPixelSize: 10 },
    })

    assertEqual(mapA.primitive.get(labelId, 'primitive:label')?.style.text, 'Primitive Label', 'primitive label 可查询')
    assertEqual(mapA.primitive.get(planeId, 'primitive:plane')?.style.dimensions.x, 30, 'primitive plane 可查询')
    assertEqual(mapA.primitive.get(modelId, 'primitive:model')?.style.uri, '/tests/fixtures/models/signal-beacon.gltf', 'primitive model 可查询')
    assertEqual(mapA.primitive.get(pathId, 'primitive:path')?.samples?.length, 2, 'primitive path 可查询')
    assertEqual(mapA.primitive.get(particleId, 'primitive:particleSystem')?.style.emissionRate, 5, 'primitive particleSystem 可查询')
    assertEqual(mapA.primitive.get(particleAliasId, 'primitive:particleSystem')?.style.emissionRate, 1, 'primitive particle 别名')

    await modelReady
    let foundModel = false
    const primitives = viewerA.scene.primitives
    for (let i = 0; i < primitives.length; i += 1) {
      if (primitives.get(i).id === modelId) foundModel = true
    }
    assert(foundModel, 'primitive model 加载后加入场景 primitives')

    const pathEntity = findDataSource(viewerA, mainA).entities.getById(pathId)
    assert(pathEntity && pathEntity.path, 'primitive path 使用 Entity PathGraphics 运行')

    mapA.primitive.update(labelId, 'primitive:label', { style: { text: 'Updated Label', font: '18px sans-serif' } })
    assertEqual(mapA.primitive.get(labelId).style.text, 'Updated Label', 'primitive label 更新')
    assertThrows(
      () =>
        mapA.primitive.plane({
          position: [0, 0, 0],
          style: { dimensions: { x: 10, y: 10 }, normal: { x: 0, y: 0, z: 0 } },
        }),
      'primitive plane 零法线应报错',
    )
    assertThrows(
      () => mapA.primitive.model({ position: [0, 0, 0], style: { uri: '' } }),
      'primitive model 空 uri 应报错',
    )

    const addedTypes = changesA
      .slice(before)
      .filter((message) => message.module === 'primitive' && message.action === 'add')
      .map((message) => message.type)
    assert(addedTypes.includes('primitive:label'), 'primitive label 进入 onChange')
    assert(addedTypes.includes('primitive:plane'), 'primitive plane 进入 onChange')
    assert(addedTypes.includes('primitive:model'), 'primitive model 进入 onChange')
    assert(!addedTypes.includes('primitive:path'), 'primitive path 不进入 onChange')
    assert(!addedTypes.includes('primitive:particleSystem'), 'primitive particleSystem 不进入 onChange')

    const exportedIds = mapA
      .exportState()
      .layers.flatMap((layer) => layer.objects.map((object) => object.id))
    assert(exportedIds.includes(labelId), 'primitive label 进入 exportState')
    assert(exportedIds.includes(planeId), 'primitive plane 进入 exportState')
    assert(exportedIds.includes(modelId), 'primitive model 进入 exportState')
    assert(!exportedIds.includes(pathId), 'primitive path 不进入 exportState')
    assert(!exportedIds.includes(particleId), 'primitive particleSystem 不进入 exportState')
    mapA.primitive.remove(pathId)
    mapA.primitive.remove(particleId)
    mapA.primitive.remove(particleAliasId)
  })

  await runStep('DataSource 管理器（GeoJSON 源配置）', async () => {
    const geoJson = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'source-polygon' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [113.4, 33.4],
                [113.6, 33.4],
                [113.6, 33.6],
                [113.4, 33.6],
                [113.4, 33.4],
              ],
            ],
          },
        },
      ],
    }
    const ready1 = waitEvent(mapA, 'dataSource:ready', 8000)
    const ds1 = mapA.dataSource.add({ id: 'ds-temp', type: 'geojson', data: geoJson })
    await ready1
    assertEqual(ds1, 'ds-temp', 'dataSource id')
    assert(mapA.dataSource.get('ds-temp'), 'dataSource 可查询')
    assertEqual(mapA.layer.getEntities(mainA).some((info) => info.id === 'ds-temp'), true, 'dataSource 绑定图层')

    const features = mapA.dataSource.listFeatures('ds-temp')
    assertEqual(features.length, 1, '数据源生成的要素可查询')
    const feature = features[0]
    assertEqual(feature.type, 'dataSource:feature', '要素类型')
    assertEqual(feature.dataSourceId, 'ds-temp', '要素所属数据源')
    assertEqual(feature.layerId, mainA, '要素所属图层')
    assertEqual(feature.style.dataSourceId, 'ds-temp', '要素样式可序列化')
    assert(feature.name === 'source-polygon', '要素名称')
    assertEqual(mapA.dataSource.getFeature('ds-temp', feature.id).id, feature.id, '按 id 查询要素')
    assertEqual(mapA.entity.get(feature.id), null, '数据源要素不进入 EntityRegistry')

    // 数据源要素拾取
    mapA.camera.setView({ lng: 113.5, lat: 33.5, height: 300000, heading: 0, pitch: -90, roll: 0 })
    await waitFrames(3)
    const featureScreen = mapA.utils.worldToScreen(mapA.utils.lngLatToCartesian(113.5, 33.5, 0))
    assert(featureScreen, '要素 worldToScreen 有结果')
    let featurePicks = []
    const pickDeadline = performance.now() + 6000
    while (performance.now() < pickDeadline) {
      await waitFrames(2)
      featurePicks = mapA.mouseEvent.pick({ x: featureScreen.x, y: featureScreen.y })
      if (featurePicks.some((item) => item.type === 'dataSource:feature')) break
    }
    assert(
      featurePicks.some(
        (item) => item.type === 'dataSource:feature' && item.dataSourceId === 'ds-temp' && item.id === feature.id,
      ),
      `pick 返回数据源要素（实际 ${featurePicks.map((item) => `${item.type}:${item.id}`).join(',')}）`,
    )
    mapA.layer.hide(mainA)
    await waitFrames(2)
    assertEqual(
      mapA.mouseEvent.pick({ x: featureScreen.x, y: featureScreen.y }).length,
      0,
      '隐藏图层中的数据源要素拾取不到',
    )
    mapA.layer.show(mainA)

    const readyAfterUpdate = waitEvent(mapA, 'dataSource:ready', 8000)
    mapA.dataSource.update('ds-temp', { options: { markerSize: 24 } })
    await readyAfterUpdate
    assertEqual(mapA.dataSource.get('ds-temp').style.options.markerSize, 24, 'dataSource 配置更新')
    assert(
      changesA.some((message) => message.module === 'dataSource' && message.action === 'update'),
      'dataSource 更新进入 onChange',
    )
    assertEqual(mapA.dataSource.listFeatures('ds-temp').length, 1, '更新后要素仍可查询')

    // 单要素本端操作：显隐 / 重命名 / 删除，不进入 onChange 同步
    const featureAfterUpdate = mapA.dataSource.listFeatures('ds-temp')[0]
    const changeCountBeforeFeatureOps = changesA.length
    const eventCountBeforeFeatureOps = eventsA.length
    assertEqual(
      mapA.dataSource.setFeatureVisible('ds-temp', featureAfterUpdate.id, false),
      true,
      '要素显隐更新',
    )
    assertEqual(mapA.dataSource.getFeature('ds-temp', featureAfterUpdate.id).selfVisible, false, '要素自身显隐')
    assertEqual(
      mapA.dataSource.updateFeature('ds-temp', featureAfterUpdate.id, { selfVisible: true, name: 'renamed-feature' }),
      true,
      '要素更新',
    )
    assertEqual(mapA.dataSource.getFeature('ds-temp', featureAfterUpdate.id).name, 'renamed-feature', '要素重命名')
    assertEqual(
      eventsA.slice(eventCountBeforeFeatureOps).some((payload) => payload.module === 'dataSource' && payload.action === 'featureUpdate'),
      true,
      '要素更新事件',
    )
    assertEqual(mapA.dataSource.removeFeature('ds-temp', featureAfterUpdate.id), true, '要素删除')
    assertEqual(mapA.dataSource.getFeature('ds-temp', featureAfterUpdate.id), null, '要素删除后可查询为 null')
    assertEqual(mapA.dataSource.listFeatures('ds-temp').length, 0, '要素删除后列表为空')
    assertEqual(mapA.dataSource.setFeatureVisible('ds-temp', 'missing-feature', true), false, '不存在要素返回 false')
    assertEqual(mapA.dataSource.get('ds-temp') !== null, true, '删除要素不影响数据源对象')
    assertEqual(
      changesA.slice(changeCountBeforeFeatureOps).filter(
        (message) => message.module === 'dataSource' && (message.action === 'featureUpdate' || message.action === 'featureRemove'),
      ).length,
      3,
      '要素操作进入 onChange',
    )
    assert(
      eventsA.slice(eventCountBeforeFeatureOps).some((payload) => payload.module === 'dataSource' && payload.action === 'featureRemove'),
      '要素删除事件',
    )

    mapA.dataSource.remove('ds-temp')
    assertEqual(mapA.dataSource.get('ds-temp'), null, 'dataSource 删除')
    assertEqual(mapA.dataSource.getFeature('ds-temp', feature.id), null, '删除后要素查询返回 null')

    const ready2 = waitEvent(mapA, 'dataSource:ready', 8000)
    persistentDataSourceId = mapA.dataSource.add({
      id: 'ds-main',
      type: 'geojson',
      data: geoJson,
    })
    await ready2
    assert(
      changesA.some((message) => message.module === 'dataSource' && message.action === 'add' && message.id === 'ds-main'),
      'dataSource 新增进入 onChange',
    )
    assert(
      !changesA.some((message) => message.module === 'dataSource' && message.action === 'ready'),
      'dataSource:ready 不进入 onChange',
    )
    assertEqual(persistentDataSourceId, 'ds-main', '持久 dataSource id')
    assertEqual(mapA.dataSource.listFeatures('ds-main').length, 1, '持久数据源要素可查询')
    const mainFeature = mapA.dataSource.listFeatures('ds-main')[0]
    assertEqual(mainFeature.featureIndex, 0, '持久要素索引')
    assertEqual(mapA.dataSource.setFeatureVisible('ds-main', mainFeature.id, false), true, '持久要素隐藏')
    assertEqual(
      mapA.dataSource.updateFeature('ds-main', mainFeature.id, { name: 'main-feature-renamed' }),
      true,
      '持久要素重命名',
    )
  })

  await runStep('动态对象（path/particleSystem）仅本地、不进入同步', async () => {
    const changeStart = changesA.length
    const pathId = mapA.entity.path({
      id: 'path-local',
      samples: [
        { time: '2026-01-01T00:00:00Z', position: [112, 35, 1000] },
        { time: '2026-01-01T00:10:00Z', position: [112.1, 35.1, 2000] },
        { time: '2026-01-01T00:20:00Z', position: [112.2, 35.2, 3000] },
      ],
      style: {
        width: 2,
        color: '#ff0000',
        trailTime: 600,
        leadTime: 0,
        interpolation: { type: 'lagrange', degree: 2 },
      },
    })
    const pathInfo = mapA.entity.get(pathId)
    assertEqual(pathInfo.type, 'entity:path', 'path 类型')
    assertEqual(pathInfo.samples.length, 3, 'path 采样点')
    assertEqual(pathInfo.samples[0].time, '2026-01-01T00:00:00Z', 'path 时间规范化')
    const pathEntity = findDataSource(viewerA, mainA).entities.getById(pathId)
    assert(pathEntity && pathEntity.path, 'path 图形已创建')
    assert(pathEntity.position instanceof Object && typeof pathEntity.position.getValue === 'function', 'path 位置属性')
    assertEqual(pathEntity.position.interpolationDegree, 2, 'path 插值阶数')
    assertThrows(
      () =>
        mapA.entity.path({
          samples: [{ time: '2026-01-01T00:00:00Z', position: [0, 0, 0] }],
          style: { interpolation: { type: 'invalid' } },
        }),
      '非法 path 插值类型应报错',
    )

    const particleId = mapA.entity.particleSystem({
      id: 'particle-local',
      position: [112.5, 35.5, 500],
      style: {
        image:
          'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjQiIGZpbGw9InJlZCIvPjwvc3ZnPg==',
        startColor: '#ffff00',
        endColor: '#ff000080',
        emissionRate: 10,
        lifetime: 2,
        minimumImageSize: { x: 4, y: 4 },
        maximumImageSize: { x: 8, y: 8 },
        bursts: [{ time: 0.5, minimum: 5, maximum: 10 }],
        minimumMass: 0.1,
        maximumMass: 2,
        sizeInMeters: false,
        emitter: { type: 'circle', radius: 2 },
      },
    })
    assertEqual(mapA.entity.get(particleId).type, 'entity:particleSystem', 'particleSystem 类型')
    const particleAliasId = mapA.entity.particle({
      position: [112.6, 35.6, 500],
      style: {
        image:
          'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjQiIGZpbGw9InJlZCIvPjwvc3ZnPg==',
        emissionRate: 2,
        lifetime: 1,
      },
    })
    assertEqual(mapA.entity.get(particleAliasId).type, 'entity:particleSystem', 'particle 别名')

    // 本地粒子回调：不进入 descriptor / 同步 / 快照
    const findParticleCallback = (callback) => {
      const primitives = viewerA.scene.primitives
      for (let i = 0; i < primitives.length; i += 1) {
        if (primitives.get(i).updateCallback === callback) return true
      }
      return false
    }
    const particleCallback = () => {}
    const callbackParticleId = mapA.entity.particleSystem({
      id: 'particle-callback',
      position: [112.7, 35.7, 500],
      style: {
        image:
          'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjQiIGZpbGw9InJlZCIvPjwvc3ZnPg==',
        emissionRate: 1,
        lifetime: 1,
      },
      updateCallback: particleCallback,
    })
    assertEqual(mapA.entity.get(callbackParticleId).style.updateCallback, undefined, 'updateCallback 不进入 descriptor')
    assert(findParticleCallback(particleCallback), '粒子 updateCallback 已挂载')
    const replacementCallback = () => {}
    mapA.entity.setParticleUpdateCallback(callbackParticleId, replacementCallback)
    assert(findParticleCallback(replacementCallback), 'setParticleUpdateCallback 已更新')
    mapA.entity.setParticleUpdateCallback(callbackParticleId, undefined)
    assert(!findParticleCallback(replacementCallback), '清除 updateCallback 生效')
    assertThrows(
      () => mapA.entity.setParticleUpdateCallback(pathId, replacementCallback),
      '非 particleSystem 设置更新回调应报错',
    )

    // 动态对象不进入 onChange / exportState
    assertEqual(changesA.length, changeStart, 'path/particleSystem 不触发 onChange')
    const exported = mapA.exportState()
    const exportedIds = exported.layers.flatMap((layer) => layer.objects.map((item) => item.id))
    assert(!exportedIds.includes(pathId), 'exportState 不包含 path')
    assert(!exportedIds.includes(particleId), 'exportState 不包含 particleSystem')
    mapA.entity.update(pathId, {
      samples: [
        { time: '2026-01-01T00:00:00Z', position: [112, 35, 1000] },
        { time: '2026-01-01T00:05:00Z', position: [112.05, 35.05, 1500] },
      ],
      style: { width: 3, color: '#00ff00', trailTime: 300 },
    })
    assertEqual(mapA.entity.get(pathId).samples.length, 2, 'path samples 更新')
    mapA.entity.remove(pathId)
    mapA.entity.remove(particleId)
    mapA.entity.remove(particleAliasId)
    mapA.entity.remove(callbackParticleId)
    assertEqual(changesA.length, changeStart, 'path/particleSystem 删除也不触发 onChange')
  })

  await runStep('地图级管理器：相机/时钟/影像/地形/天空盒/光照/后处理/场景事件', async () => {
    mapA.camera.setView({ lng: 116.4, lat: 39.9, height: 800000, heading: 10, pitch: -60, roll: 0 })
    const cam = mapA.camera.get()
    assert(Math.abs(cam.lng - 116.4) < 0.001, '相机 lng')
    assert(Math.abs(cam.lat - 39.9) < 0.001, '相机 lat')
    assert(Math.abs(cam.height - 800000) < 1, '相机 height')
    assert(Math.abs(cam.heading - 10) < 0.01, '相机 heading')

    mapA.clock.set({
      startTime: '2026-01-01T00:00:00Z',
      stopTime: '2026-01-02T00:00:00Z',
      currentTime: '2026-01-01T01:00:00Z',
      multiplier: 2,
      shouldAnimate: false,
      clockRange: 'LOOP_STOP',
      clockStep: 'SYSTEM_CLOCK_MULTIPLIER',
    })
    const clock = mapA.clock.get()
    assertEqual(clock.multiplier, 2, '时钟倍率')
    assertEqual(clock.shouldAnimate, false, '时钟暂停')
    assertEqual(clock.clockRange, 'LOOP_STOP', '时钟范围')
    assertEqual(clock.clockStep, 'SYSTEM_CLOCK_MULTIPLIER', '时钟步进')
    assertEqual(new Date(clock.currentTime).getTime(), new Date('2026-01-01T01:00:00Z').getTime(), '时钟当前时间')
    mapA.clock.start()
    assertEqual(mapA.clock.get().shouldAnimate, true, '时钟启动')
    mapA.clock.pause()
    assertEqual(mapA.clock.get().shouldAnimate, false, '时钟暂停')

    const imageryId = mapA.imagery.add({
      type: 'url',
      template: '/tiles/{z}/{x}/{y}.png',
      maximumLevel: 2,
      visible: false,
    })
    assert(mapA.imagery.list().some((item) => item.id === imageryId), '影像列表')
    mapA.imagery.setVisible(imageryId, false)
    mapA.imagery.remove(imageryId)
    assertEqual(mapA.imagery.list().length, 0, '影像删除')
    assertThrows(() => mapA.imagery.remove(imageryId), '重复删除影像报错')

    // WMS / WMTS provider 配置（visible:false，不触发瓦片请求）
    const wmsId = mapA.imagery.add({
      type: 'wms',
      url: 'https://example.invalid/wms',
      layers: 'demo:layer',
      parameters: { transparent: true },
      visible: false,
    })
    assertEqual(mapA.imagery.get(wmsId).type, 'wms', 'WMS 影像配置')
    assertEqual(mapA.imagery.get(wmsId).layers, 'demo:layer', 'WMS layers')
    mapA.imagery.remove(wmsId)
    assertThrows(
      () => mapA.imagery.add({ type: 'wms', url: 'https://example.invalid/wms' }),
      'WMS 缺少 layers 应报错',
    )

    const wmtsId = mapA.imagery.add({
      type: 'wmts',
      url: 'https://example.invalid/wmts',
      layer: 'demo-layer',
      style: 'default',
      format: 'image/png',
      tileMatrixSetID: 'default',
      visible: false,
    })
    assertEqual(mapA.imagery.get(wmtsId).type, 'wmts', 'WMTS 影像配置')
    mapA.imagery.update(wmtsId, { style: 'custom' })
    assertEqual(mapA.imagery.get(wmtsId).style, 'custom', 'WMTS 配置更新')
    mapA.imagery.remove(wmtsId)
    assertThrows(() => mapA.imagery.add({ type: 'arcgis' }), 'ArcGIS 缺少 url 应报错')
    assertThrows(() => mapA.imagery.add({ type: 'ion' }), 'Ion 影像缺少 assetId 应报错')
    assertThrows(() => mapA.imagery.add({ type: 'ion', assetId: 0 }), 'Ion 影像非法 assetId 应报错')
    assertThrows(() => mapA.imagery.add({ type: 'bing' }), 'Bing 影像缺少 key 应报错')
    assertThrows(
      () => mapA.imagery.add({ type: 'mapbox', mapId: 'demo' }),
      'Mapbox 影像缺少 accessToken 应报错',
    )
    assertThrows(
      () => mapA.imagery.add({ type: 'mapboxStyle', accessToken: 'token' }),
      'MapboxStyle 影像缺少 styleId 应报错',
    )
    assertThrows(() => mapA.imagery.add({ type: 'tms' }), 'TMS 影像缺少 url 应报错')
    assertThrows(() => mapA.imagery.add({ type: 'singleTile' }), 'SingleTile 影像缺少 url 应报错')

    // 可同步构造的新 Provider：只校验创建与读回，visible:false 避免请求瓦片
    const mapboxId = mapA.imagery.add({
      type: 'mapbox',
      mapId: 'demo-map',
      accessToken: 'test-token',
      visible: false,
    })
    assertEqual(mapA.imagery.get(mapboxId).type, 'mapbox', 'Mapbox 影像创建')
    mapA.imagery.remove(mapboxId)
    const mapboxStyleId = mapA.imagery.add({
      type: 'mapboxStyle',
      styleId: 'demo-style',
      accessToken: 'test-token',
      username: 'demo-user',
      visible: false,
    })
    assertEqual(mapA.imagery.get(mapboxStyleId).username, 'demo-user', 'MapboxStyle 影像创建')
    mapA.imagery.remove(mapboxStyleId)

    // ImageryLayer 显示参数：写入底层 layer，update 同一 Provider 时原地修改
    const displayId = mapA.imagery.add({
      type: 'url',
      template: '/tiles-a/{z}/{x}/{y}.png',
      visible: false,
      alpha: 0.6,
      dayAlpha: 0.7,
      nightAlpha: 0.8,
      brightness: 1.2,
      contrast: 0.9,
      saturation: 1.1,
      gamma: 1.3,
      hue: 90,
      splitDirection: 'right',
      cutoutRectangle: { west: 1, south: 2, east: 3, north: 4 },
      colorToAlpha: '#ff0000',
      colorToAlphaThreshold: 0.02,
    })
    const displayIndex = viewerA.imageryLayers.length - 1
    const displayLayer = viewerA.imageryLayers.get(displayIndex)
    assertEqual(displayLayer.show, false, '影像 visible 写入 layer.show')
    assert(Math.abs(displayLayer.alpha - 0.6) < 1e-6, '影像 alpha 写入 layer.alpha')
    assert(Math.abs(displayLayer.dayAlpha - 0.7) < 1e-6, '影像 dayAlpha 写入 layer.dayAlpha')
    assert(Math.abs(displayLayer.nightAlpha - 0.8) < 1e-6, '影像 nightAlpha 写入 layer.nightAlpha')
    assert(Math.abs(displayLayer.brightness - 1.2) < 1e-6, '影像 brightness 写入 layer.brightness')
    assert(Math.abs(displayLayer.contrast - 0.9) < 1e-6, '影像 contrast 写入 layer.contrast')
    assert(Math.abs(displayLayer.saturation - 1.1) < 1e-6, '影像 saturation 写入 layer.saturation')
    assert(Math.abs(displayLayer.gamma - 1.3) < 1e-6, '影像 gamma 写入 layer.gamma')
    assert(Math.abs(displayLayer.hue - Math.PI / 2) < 1e-6, '影像 hue 度数转弧度')
    assertEqual(displayLayer.splitDirection, 1, '影像 splitDirection 写入 layer.splitDirection')
    assert(Math.abs(displayLayer.cutoutRectangle.west - (1 * Math.PI) / 180) < 1e-9, '影像 cutoutRectangle 写入')
    assert(displayLayer.colorToAlpha.red === 1, '影像 colorToAlpha 写入')
    assert(Math.abs(displayLayer.colorToAlphaThreshold - 0.02) < 1e-9, '影像 colorToAlphaThreshold 写入')
    mapA.imagery.update(displayId, { alpha: 0.25, brightness: 1.5 })
    assertEqual(viewerA.imageryLayers.length - 1, displayIndex, '只改显示参数不重建 ImageryLayer')
    assert(viewerA.imageryLayers.get(displayIndex) === displayLayer, '只改显示参数复用同一 ImageryLayer')
    assert(Math.abs(displayLayer.alpha - 0.25) < 1e-6, '影像 alpha 原地更新')
    assert(Math.abs(displayLayer.brightness - 1.5) < 1e-6, '影像 brightness 原地更新')
    assertEqual(mapA.imagery.get(displayId).alpha, 0.25, '影像 get 读回更新后的 alpha')
    assertThrows(() => mapA.imagery.update(displayId, { alpha: 2 }), '影像 alpha 越界应报错')
    assertEqual(mapA.imagery.get(displayId).alpha, 0.25, '非法 update 不改旧配置')
    mapA.imagery.update(displayId, { template: '/tiles-b/{z}/{x}/{y}.png' })
    const rebuiltLayer = viewerA.imageryLayers.get(displayIndex)
    assert(rebuiltLayer !== displayLayer, 'Provider 字段变化时重建 ImageryLayer')
    assert(Math.abs(rebuiltLayer.alpha - 0.25) < 1e-6, '重建后保留 alpha')
    assert(Math.abs(rebuiltLayer.brightness - 1.5) < 1e-6, '重建后保留 brightness')
    assert(Math.abs(rebuiltLayer.hue - Math.PI / 2) < 1e-6, '重建后保留 hue')
    mapA.imagery.update(displayId, { alpha: undefined })
    assert(!('alpha' in mapA.imagery.get(displayId)), 'update undefined 清除已设置字段')
    assert(Math.abs(rebuiltLayer.alpha - 1) < 1e-6, '清除 alpha 后回落到 Cesium 默认值')
    mapA.imagery.remove(displayId)

    // 影像排序：list 按真实渲染顺序（从下到上），moveUp/moveDown 对应 raise/lower
    const orderA = mapA.imagery.add({ type: 'url', template: '/order-a/{z}/{x}/{y}.png', visible: false })
    const orderB = mapA.imagery.add({ type: 'url', template: '/order-b/{z}/{x}/{y}.png', visible: false })
    assertEqual(mapA.imagery.list().map((item) => item.id), [orderA, orderB], '影像 list 按渲染顺序')
    let moveEvents = 0
    const moveToken = mapA.imagery.on('moveDown', () => {
      moveEvents += 1
    })
    mapA.imagery.moveDown(orderB)
    mapA.imagery.off(moveToken)
    assertEqual(mapA.imagery.list().map((item) => item.id), [orderB, orderA], 'moveDown 降低渲染顺序')
    assertEqual(moveEvents, 1, 'imagery:moveDown 事件')
    mapA.imagery.moveUp(orderB)
    assertEqual(mapA.imagery.list().map((item) => item.id), [orderA, orderB], 'moveUp 提升渲染顺序')
    mapA.imagery.remove(orderA)
    mapA.imagery.remove(orderB)

    await mapA.terrain.set({ type: 'ellipsoid' })
    assertEqual(mapA.terrain.get(), { type: 'ellipsoid' }, '地形设置')
    await assertRejects(() => mapA.terrain.set({ type: 'ion', assetId: 0 }), 'ion 地形非法 assetId 应报错')
    await assertRejects(() => mapA.terrain.set({ type: 'ion' }), 'ion 地形缺少 assetId 应报错')
    await assertRejects(() => mapA.terrain.set({ type: 'arcgis' }), 'arcgis 地形缺少 url 应报错')
    await assertRejects(() => mapA.terrain.set({ type: '3dtiles' }), '3dtiles 地形缺少 url/assetId 应报错')
    await assertRejects(
      () => mapA.terrain.set({ type: '3dtiles', assetId: 0 }),
      '3dtiles 地形非法 assetId 应报错',
    )
    await assertRejects(
      () => mapA.terrain.set({ type: 'url', url: 'https://example.invalid/terrain', requestMetadata: 'yes' }),
      'terrain.requestMetadata 非布尔应报错',
    )

    // 地形垂直夸张 / depthTest 写入 Scene 与 Globe，update 只改 Globe 字段时不重建 Provider
    await mapA.terrain.set({
      type: 'ellipsoid',
      terrainExaggeration: 2,
      terrainExaggerationRelativeHeight: 100,
      depthTestAgainstTerrain: true,
    })
    assertEqual(mapA.terrain.get().terrainExaggeration, 2, '地形快照垂直夸张')
    assertEqual(viewerA.scene.verticalExaggeration, 2, 'Scene.verticalExaggeration 写入')
    assertEqual(viewerA.scene.verticalExaggerationRelativeHeight, 100, 'Scene.verticalExaggerationRelativeHeight 写入')
    assertEqual(viewerA.scene.globe.depthTestAgainstTerrain, true, 'Globe.depthTestAgainstTerrain 写入')
    const terrainProviderBefore = viewerA.scene.terrainProvider
    let terrainChanges = 0
    const terrainToken = mapA.terrain.on('change', () => {
      terrainChanges += 1
    })
    await mapA.terrain.update({ depthTestAgainstTerrain: false })
    mapA.terrain.off(terrainToken)
    assertEqual(terrainChanges, 1, 'terrain:change 事件')
    assert(viewerA.scene.terrainProvider === terrainProviderBefore, '只改 Globe 字段不重建地形 Provider')
    assertEqual(viewerA.scene.globe.depthTestAgainstTerrain, false, '仅 depthTest 更新生效')
    assertEqual(viewerA.scene.verticalExaggeration, 2, '仅 depthTest 更新保留垂直夸张')
    await mapA.terrain.set({ type: 'ellipsoid' })
    assertEqual(viewerA.scene.verticalExaggeration, 1, 'set 整体替换回落到夸张默认值 1')
    assertEqual(viewerA.scene.globe.depthTestAgainstTerrain, false, 'set 整体替换回落到 depthTest 默认值 false')

    // 高程采样：ellipsoid 返回 0，非法入参拒绝，输入不被回写
    assertEqual(await mapA.terrain.sampleHeight([116.4, 39.9]), 0, 'ellipsoid sampleHeight 返回 0')
    assertEqual(
      await mapA.terrain.sampleHeights([{ lng: 0, lat: 0, height: 99 }, [10, 20]]),
      [0, 0],
      'ellipsoid sampleHeights 返回 0 数组',
    )
    await assertRejects(() => mapA.terrain.sampleHeights([]), 'sampleHeights 空数组应报错')
    await assertRejects(() => mapA.terrain.sampleHeight([200, 0]), 'sampleHeight 越界经度应报错')
    await assertRejects(
      () => mapA.terrain.sampleHeight([0, 0], { level: -1 }),
      'sampleHeight 非法 level 应报错',
    )
    await assertRejects(
      () => mapA.terrain.sampleHeight([0, 0], { level: 0, unknown: true }),
      'sampleHeight 未知选项应报错',
    )

    const lightingBefore = mapA.lighting.get()
    mapA.lighting.set({ enableLighting: true, globeShow: true, showGroundAtmosphere: false })
    assertEqual(mapA.lighting.get().enableLighting, true, '光照设置')
    mapA.lighting.set({
      enableLighting: lightingBefore.enableLighting ?? false,
      globeShow: lightingBefore.globeShow ?? true,
      showGroundAtmosphere: lightingBefore.showGroundAtmosphere ?? true,
    })

    mapA.skybox.set({ show: false })
    assertEqual(mapA.skybox.get().show, false, '天空盒隐藏')
    mapA.skybox.set({ show: true })
    assertEqual(mapA.skybox.get().show, true, '天空盒显示')

    const postId = mapA.postProcess.add({
      fragmentShader: `
        uniform sampler2D colorTexture;
        in vec2 v_textureCoordinates;
        void main() {
          vec4 color = texture(colorTexture, v_textureCoordinates);
          out_FragColor = vec4(color.rgb, color.a);
        }
      `,
    })
    assertEqual(mapA.postProcess.list().length, 1, '后处理列表')
    mapA.postProcess.remove(postId)
    assertEqual(mapA.postProcess.list().length, 0, '后处理删除')

    let sceneTicks = 0
    const sceneToken = mapA.sceneEvent.on('postRender', () => {
      sceneTicks += 1
    })
    await waitFrames(2)
    mapA.sceneEvent.off(sceneToken)
    assert(sceneTicks > 0, 'sceneEvent postRender 触发')
    const ticksAfterOff = sceneTicks
    await waitFrames(2)
    assertEqual(sceneTicks, ticksAfterOff, 'sceneEvent 取消订阅生效')

    const nonContent = changesA.filter(
      (message) => !['layer', 'entity', 'primitive', 'tileset', 'dataSource'].includes(message.module),
    )
    assertEqual(nonContent.length, 0, 'onChange 不包含地图级模块')
  })

  await runStep('大气/雾/阴影与内置后处理', async () => {
    const scene = viewerA.scene
    const anyEvents = []
    const anyToken = mapA.onAny((payload) => anyEvents.push(payload))
    let nonContentChanges = 0
    const changeToken = mapA.onChange(() => {
      nonContentChanges += 1
    })
    try {
      // 大气：三组分别映射到 SkyAtmosphere / Globe / Scene.Atmosphere，未传字段保持不变
      const atmosphereBefore = mapA.atmosphere.get()
      let atmosphereSnapshot
      const atmosphereToken = mapA.atmosphere.on('change', (payload) => {
        atmosphereSnapshot = payload.snapshot
      })
      mapA.atmosphere.set({
        sky: { show: false, perFragment: true, lightIntensity: 42, hueShift: 0.25 },
        ground: { lightIntensity: 13, hueShift: 0.1, saturationShift: -0.2, brightnessShift: 0.05 },
        content: { lightIntensity: 17, brightnessShift: 0.1, dynamicLighting: 'sun' },
      })
      mapA.atmosphere.off(atmosphereToken)
      assertEqual(scene.skyAtmosphere.show, false, 'skyAtmosphere.show 写入')
      assertEqual(scene.skyAtmosphere.perFragmentAtmosphere, true, 'skyAtmosphere.perFragmentAtmosphere 写入')
      assertEqual(scene.skyAtmosphere.atmosphereLightIntensity, 42, 'skyAtmosphere.atmosphereLightIntensity 写入')
      assertEqual(scene.skyAtmosphere.hueShift, 0.25, 'skyAtmosphere.hueShift 写入')
      assertEqual(scene.globe.atmosphereLightIntensity, 13, 'globe.atmosphereLightIntensity 写入')
      assertEqual(scene.globe.atmosphereSaturationShift, -0.2, 'globe.atmosphereSaturationShift 写入')
      assertEqual(scene.atmosphere.lightIntensity, 17, 'scene.atmosphere.lightIntensity 写入')
      assertEqual(scene.atmosphere.dynamicLighting, 2, 'scene.atmosphere.dynamicLighting 映射为 SUNLIGHT')
      const atmosphereAfter = mapA.atmosphere.get()
      assertEqual(atmosphereAfter.sky.saturationShift, atmosphereBefore.sky.saturationShift, '大气未传字段保持不变')
      assertEqual(atmosphereAfter.ground.lightIntensity, 13, '大气 ground 分组读回')
      assertEqual(atmosphereAfter.content.dynamicLighting, 'sun', '大气动态光照枚举读回为小驼峰')
      assert(atmosphereSnapshot && JSON.stringify(atmosphereSnapshot).includes('"dynamicLighting":"sun"'), 'atmosphere:change 快照可序列化')
      atmosphereAfter.sky.show = true
      assertEqual(mapA.atmosphere.get().sky.show, false, 'atmosphere.get 返回深拷贝')

      scene.skyAtmosphere.hueShift = 0.6
      assertEqual(mapA.atmosphere.get().sky.hueShift, 0.6, 'getViewer 原生修改可被 atmosphere.get 读回')
      assertThrows(
        () => mapA.atmosphere.set({ sky: { show: true, unknown: 1 } }),
        'atmosphere 未知嵌套字段应报错',
      )
      assertEqual(mapA.atmosphere.get().sky.show, false, 'atmosphere 校验失败不改已生效值')
      mapA.atmosphere.set(atmosphereBefore)
      assertEqual(mapA.atmosphere.get(), atmosphereBefore, 'atmosphere 恢复原值')

      // 雾：按字段写入 scene.fog，update 只改传入字段
      const fogBefore = mapA.fog.get()
      let fogSnapshot
      const fogToken = mapA.fog.on('change', (payload) => {
        fogSnapshot = payload.snapshot
      })
      mapA.fog.set({
        enabled: true,
        renderable: false,
        density: 0.0012,
        heightScalar: 0.002,
        heightFalloff: 0.5,
        maxHeight: 123456,
        visualDensityScalar: 0.2,
        screenSpaceErrorFactor: 1.2,
        minimumBrightness: 0.1,
      })
      mapA.fog.off(fogToken)
      assertEqual(scene.fog.enabled, true, 'scene.fog.enabled 写入')
      assertEqual(scene.fog.renderable, false, 'scene.fog.renderable 写入')
      assertEqual(scene.fog.density, 0.0012, 'scene.fog.density 写入')
      assertEqual(scene.fog.heightFalloff, 0.5, 'scene.fog.heightFalloff 写入')
      assertEqual(scene.fog.maxHeight, 123456, 'scene.fog.maxHeight 写入')
      assertEqual(scene.fog.screenSpaceErrorFactor, 1.2, 'scene.fog.screenSpaceErrorFactor 写入')
      assertEqual(fogSnapshot.minimumBrightness, 0.1, 'fog:change 快照')
      mapA.fog.update({ density: 0.0009 })
      assertEqual(scene.fog.density, 0.0009, 'fog.update 写入 density')
      assertEqual(scene.fog.heightScalar, 0.002, 'fog.update 保留未传字段')
      assertThrows(() => mapA.fog.set({ density: -1 }), 'fog 非法 density 应报错')
      assertThrows(() => mapA.fog.set({ fogColor: '#ffffff' }), 'fog 未知字段应报错')
      assertEqual(mapA.fog.get().density, 0.0009, 'fog 校验失败不改已生效值')
      mapA.fog.set(fogBefore)
      assertEqual(mapA.fog.get(), fogBefore, 'fog 恢复原值')

      // 阴影：场景级 scene.shadowMap，不触碰任何内容对象的阴影模式
      const shadowBefore = mapA.shadow.get()
      let shadowSnapshot
      const shadowToken = mapA.shadow.on('change', (payload) => {
        shadowSnapshot = payload.snapshot
      })
      mapA.shadow.set({
        enabled: true,
        darkness: 0.55,
        size: 1024,
        softShadows: true,
        normalOffset: false,
        fadingEnabled: false,
        maximumDistance: 8000,
      })
      mapA.shadow.off(shadowToken)
      assertEqual(scene.shadowMap.enabled, true, 'scene.shadowMap.enabled 写入')
      assertEqual(scene.shadowMap.darkness, 0.55, 'scene.shadowMap.darkness 写入')
      assertEqual(scene.shadowMap.size, 1024, 'scene.shadowMap.size 写入')
      assertEqual(scene.shadowMap.softShadows, true, 'scene.shadowMap.softShadows 写入')
      assertEqual(scene.shadowMap.normalOffset, false, 'scene.shadowMap.normalOffset 写入')
      assertEqual(scene.shadowMap.fadingEnabled, false, 'scene.shadowMap.fadingEnabled 写入')
      assertEqual(scene.shadowMap.maximumDistance, 8000, 'scene.shadowMap.maximumDistance 写入')
      assertEqual(shadowSnapshot.size, 1024, 'shadow:change 快照')
      mapA.shadow.update({ darkness: 0.4 })
      assertEqual(scene.shadowMap.size, 1024, 'shadow.update 保留未传字段')
      assertThrows(() => mapA.shadow.set({ size: 100.5 }), 'shadow.size 非整数应报错')
      assertThrows(() => mapA.shadow.set({ shadows: true }), 'shadow 未知字段应报错')
      mapA.shadow.set(shadowBefore)
      assertEqual(mapA.shadow.get(), shadowBefore, 'shadow 恢复原值')

      // 内置后处理：调用的是原生集合上的固定 stage，不影响自定义 stage 列表
      const builtinBefore = mapA.postProcess.getBuiltin()
      const customId = mapA.postProcess.add({
        fragmentShader: `
          uniform sampler2D colorTexture;
          in vec2 v_textureCoordinates;
          void main() {
            out_FragColor = texture(colorTexture, v_textureCoordinates);
          }
        `,
      })
      let builtinSnapshot
      let builtinChanges = 0
      const builtinToken = mapA.postProcess.on('change', (payload) => {
        builtinChanges += 1
        builtinSnapshot = payload.snapshot
      })
      mapA.postProcess.setBuiltin({
        tonemapper: 'filmic',
        exposure: 1.3,
        fxaa: true,
        bloom: { enabled: true, contrast: 140, brightness: -0.2, delta: 1.1, sigma: 2.4, stepSize: 4 },
        ambientOcclusion: {
          enabled: true,
          intensity: 2.5,
          bias: 0.2,
          lengthCap: 0.3,
          directionCount: 4,
          stepCount: 12,
        },
      })
      mapA.postProcess.off(builtinToken)
      assertEqual(builtinChanges, 1, '内置后处理只发一次 postProcess:change')
      assertEqual(scene.postProcessStages.fxaa.enabled, true, 'FXAA 开启')
      assertEqual(scene.postProcessStages.bloom.enabled, true, 'Bloom 开启')
      assertEqual(scene.postProcessStages.bloom.uniforms.contrast, 140, 'Bloom contrast 写入')
      assertEqual(scene.postProcessStages.bloom.uniforms.sigma, 2.4, 'Bloom sigma 写入')
      assertEqual(scene.postProcessStages.ambientOcclusion.enabled, true, 'HBAO 开启')
      assertEqual(scene.postProcessStages.ambientOcclusion.uniforms.directionCount, 4, 'HBAO directionCount 写入')
      assertEqual(scene.postProcessStages.ambientOcclusion.uniforms.stepCount, 12, 'HBAO stepCount 写入')
      assertEqual(scene.postProcessStages.exposure, 1.3, '曝光写入')
      assertEqual(mapA.postProcess.list().length, 1, '内置后处理不进入自定义 stage 列表')
      const builtinAfter = mapA.postProcess.getBuiltin()
      assertEqual(builtinAfter.tonemapper, 'filmic', 'tonemapper 小驼峰读回')
      assertEqual(builtinAfter.bloom.contrast, 140, '内置 Bloom 配置读回')
      assertEqual(builtinAfter.ambientOcclusion.stepCount, 12, '内置 HBAO 配置读回')
      assertEqual(builtinSnapshot.bloom.enabled, true, 'postProcess:change 快照为内置配置')
      assertThrows(
        () => mapA.postProcess.setBuiltin({ exposure: 0, fxaa: false }),
        '内置后处理非法 exposure 应报错',
      )
      assertEqual(scene.postProcessStages.fxaa.enabled, true, '内置后处理校验失败不改原值')
      assertThrows(() => mapA.postProcess.setBuiltin({ bloom: { size: 2 } }), 'Bloom 未知字段应报错')

      if (scene.highDynamicRangeSupported) {
        mapA.postProcess.setBuiltin({ hdr: true })
        assertEqual(scene.highDynamicRange, true, 'HDR 开启')
        assertEqual(mapA.postProcess.getBuiltin().hdr, true, 'HDR 读回')
      } else {
        assertThrows(() => mapA.postProcess.setBuiltin({ hdr: true }), '不支持 HDR 时应明确报错')
        assertEqual(scene.highDynamicRange, false, 'HDR 开启失败不改变原值')
      }

      mapA.postProcess.remove(customId)
      mapA.postProcess.setBuiltin(builtinBefore)
      assertEqual(mapA.postProcess.getBuiltin(), builtinBefore, '内置后处理恢复原值')
      assertEqual(mapA.postProcess.list().length, 0, '自定义 stage 生命周期不受内置后处理影响')

      const modules = new Set(anyEvents.map((payload) => payload.module))
      for (const module of ['atmosphere', 'fog', 'shadow', 'postProcess']) {
        assert(modules.has(module), `onAny 收到 ${module} 地图级事件`)
      }
    } finally {
      mapA.offChange(changeToken)
      mapA.offAny(anyToken)
    }
    assertEqual(nonContentChanges, 0, '大气/雾/阴影/内置后处理不进入 onChange')
  })

  await runStep('大气：Viewer 无 skyAtmosphere 时按需创建', async () => {
    const host = document.createElement('div')
    host.style.width = '320px'
    host.style.height = '240px'
    document.body.appendChild(host)
    let probe
    try {
      probe = await sdk.createMap({
        container: host,
        clientId: 'atmosphere-probe',
        viewerOptions: { skyAtmosphere: false },
      })
      const probeViewer = probe.getViewer()
      assertEqual(probeViewer.scene.skyAtmosphere, undefined, 'skyAtmosphere:false 创建时没有 skyAtmosphere')
      const before = probe.atmosphere.get()
      assertEqual(before.sky.show, false, '缺少 skyAtmosphere 时 get 将天空组呈现为关闭')
      assertEqual(before.sky.lightIntensity, 50, '缺少 skyAtmosphere 时回显 Cesium 默认强度')

      probe.atmosphere.set({ sky: { lightIntensity: 33 } })
      assert(probeViewer.scene.skyAtmosphere, '首次 set sky 按需创建 skyAtmosphere')
      assertEqual(probeViewer.scene.skyAtmosphere.show, false, '按需创建时不因只设强度而自动显示天空')
      assertEqual(probeViewer.scene.skyAtmosphere.atmosphereLightIntensity, 33, '按需创建后光强写入')
      probe.atmosphere.set({ sky: { show: true } })
      assertEqual(probeViewer.scene.skyAtmosphere.show, true, '显式 show:true 才显示天空')
      probe.atmosphere.set(before)
      assertEqual(probeViewer.scene.skyAtmosphere.show, false, '恢复 before 后天空处于关闭状态')
      assertEqual(probe.atmosphere.get(), before, '缺少 skyAtmosphere 时的大气快照可完整恢复')
    } finally {
      if (probe && !probe.isDestroyed()) probe.destroy()
      host.remove()
    }
  })

  await runStep('batch 聚合 onChange', async () => {
    const changeStart = changesA.length
    const eventStart = eventsA.length
    let addEvents = 0
    const addToken = mapA.entity.on('add', () => {
      addEvents += 1
    })
    mapA.batch(() => {
      mapA.entity.point({ id: 'batch-1', position: [119.0, 30.0, 0] })
      mapA.entity.point({ id: 'batch-2', position: [119.1, 30.1, 0] })
      mapA.entity.point({ id: 'batch-3', position: [119.2, 30.2, 0] })
    })
    mapA.entity.off(addToken)
    assertEqual(addEvents, 0, 'batch 内不触发单条 entity:add')
    const newMessages = changesA.slice(changeStart)
    assertEqual(newMessages.length, 1, 'batch 产出 1 条 onChange')
    assertEqual(newMessages[0].action, 'batchAdd', 'batch 聚合为 batchAdd')
    assertEqual(newMessages[0].items.length, 3, 'batchAdd 包含 3 项')
    const newEvents = eventsA.slice(eventStart)
    assert(newEvents.some((payload) => payload.action === 'batchAdd'), 'onAny 收到 batchAdd')
  })

  await runStep('exportState 与 importState 基线同步', async () => {
    const baseline = mapA.exportState()
    assertEqual(baseline.schemaVersion, 1, '快照版本')
    assertEqual(baseline.clientId, 'A', '快照 clientId')
    JSON.stringify(baseline)
    const totalObjects = baseline.layers.reduce((sum, layer) => sum + layer.objects.length, 0)
    const layerTotal = mapA.layer.list().reduce((sum, layer) => sum + mapA.layer.getEntities(layer.id).length, 0)
    assertEqual(totalObjects, layerTotal, '快照对象总数')

    mapB = await sdk.createMap({ container: 'mapB', clientId: 'B' })
    viewerB = mapB.getViewer()
    const changesB = []
    const eventsB = []
    let imported = 0
    mapB.onAny((payload) => {
      eventsB.push(payload)
      if (payload.module === 'map' && payload.action === 'importState') imported += 1
    })
    mapB.onChange((message) => changesB.push(message))
    const readyB = waitEvent(mapB, 'dataSource:ready', 8000)
    mapB.importState(baseline)
    assertEqual(imported, 1, 'importState 事件')
    assertEqual(changesB.length, 0, 'importState 不触发 onChange')
    await readyB
    assertStatesEqual(mapA, mapB, 'importState 后两端状态一致')
    assertEqual(mapB.layer.getClustering(mainA).enabled, true, 'B 端聚合配置随基线导入')
    await Promise.resolve()
    await Promise.resolve()
    assert(findDataSource(viewerB, mainA).clustering.pixelRange === 60, 'B 端 Cesium 聚合配置生效')
  })

  await runStep('onChange/applyChange 增量同步与批量聚合', async () => {
    const changesB = []
    const eventsB = []
    mapB.onChange((message) => changesB.push(message))
    mapB.onAny((payload) => eventsB.push(payload))

    const startA = changesA.length
    mapA.batch(() => {
      mapA.layer.add({ id: 'syncLayer', name: '同步层' })
      mapA.entity.point({
        id: 'syncPoint',
        layerId: 'syncLayer',
        position: [121.47, 31.23, 0],
        style: { pixelSize: 9, color: '#00ff00' },
      })
      mapA.entity.point({
        id: 'syncPoint2',
        layerId: 'syncLayer',
        position: [121.49, 31.25, 0],
      })
    })
    const messages = changesA.slice(startA)
    assertEqual(messages.length, 2, '新增图层与实体产出 2 条聚合消息')
    assert(messages.some((m) => m.module === 'layer' && m.action === 'batchAdd'), 'layer:batchAdd')
    assert(messages.some((m) => m.module === 'entity' && m.action === 'batchAdd'), 'entity:batchAdd')

    const eventStartB = eventsB.length
    mapB.applyChanges(messages)
    const appliedEventsB = eventsB.slice(eventStartB)
    assert(
      appliedEventsB.some((payload) => payload.module === 'entity' && payload.action === 'batchAdd'),
      'B 端只发出聚合事件',
    )
    assert(
      !appliedEventsB.some((payload) => payload.module === 'entity' && payload.action === 'add'),
      'B 端不发送单条 add 事件',
    )
    assertEqual(changesB.length, 0, 'B 端默认不回环导出')
    assertEqual(mapB.layer.get('syncLayer').name, '同步层', 'B 端图层')
    assertEqual(mapB.entity.get('syncPoint').layerId, 'syncLayer', 'B 端实体')
    assertStatesEqual(mapA, mapB, '批量增量同步后状态一致')

    // 逐条动作
    const applyAndCheck = async (fn, messageCount = 1) => {
      const start = changesA.length
      fn()
      const newMessages = changesA.slice(start)
      assertEqual(newMessages.length, messageCount, `期望 ${messageCount} 条变更消息`)
      mapB.applyChanges(newMessages)
      assertStatesEqual(mapA, mapB, '增量同步后状态一致')
      assertEqual(changesB.length, 0, 'B 端仍不回环')
      return newMessages
    }

    await applyAndCheck(() => mapA.layer.moveEntity('syncPoint', mainA))
    assertEqual(mapB.entity.get('syncPoint').layerId, mainA, 'B 端跨图层移动')
    await applyAndCheck(() => mapA.entity.setSelfVisible('syncPoint', false))
    assertEqual(mapB.entity.get('syncPoint').selfVisible, false, 'B 端自身显隐')
    await applyAndCheck(() => mapA.entity.update('syncPoint', { style: { pixelSize: 15, color: '#123456' } }))
    assertEqual(mapB.entity.get('syncPoint').style.color, '#123456', 'B 端样式更新')
    await applyAndCheck(() => mapA.entity.update('syncPoint', { meta: { foo: 'bar' } }))
    assertEqual(mapB.entity.get('syncPoint').meta.foo, 'bar', 'B 端 meta 更新')
    await applyAndCheck(() => mapA.layer.rename('syncLayer', '重命名同步层', '描述'))
    await applyAndCheck(() => mapA.layer.setMetaKey('syncLayer', 'k', 'v'))
    await applyAndCheck(() => mapA.layer.moveUp('syncLayer'))
    await applyAndCheck(() => mapA.layer.hide('syncLayer'))
    assertEqual(mapB.layer.get('syncLayer').visible, false, 'B 端图层隐藏')
    await applyAndCheck(() =>
      mapA.layer.setClustering(mainA, {
        enabled: true,
        pixelRange: 90,
        minimumClusterSize: 4,
        clusterLabels: false,
      }),
    )
    assertEqual(mapB.layer.getClustering(mainA).pixelRange, 90, 'B 端聚合配置同步')
    assertEqual(mapB.layer.getClustering(mainA).minimumClusterSize, 4, 'B 端聚合数量同步')
    assertEqual(mapB.layer.getClustering(mainA).clusterLabels, false, 'B 端聚合标牌开关同步')
    await applyAndCheck(() =>
      mapA.tileset.update('ts1', { tilesetOptions: { maximumScreenSpaceError: 12 } }),
    )
    assertEqual(mapB.tileset.get('ts1').style.options.maximumScreenSpaceError, 12, 'B 端 tileset 配置更新')
    await applyAndCheck(() => mapA.tileset.setStyle('ts1', { color: 'color("orange")' }))
    assertEqual(mapB.tileset.getStyle('ts1').color, 'color("orange")', 'B 端 3D Tiles 样式同步')
    await applyAndCheck(() =>
      mapA.tileset.update('ts1', {
        tileStyle: null,
        customShader: {
          fragmentShaderText:
            'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) { material.diffuse = vec3(0.2, 0.7, 0.9); }',
        },
      }),
    )
    assertEqual(mapB.tileset.getStyle('ts1'), null, 'B 端清除样式同步')
    assertEqual(
      mapB.tileset.getCustomShader('ts1')?.fragmentShaderText,
      'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) { material.diffuse = vec3(0.2, 0.7, 0.9); }',
      'B 端 CustomShader 同步',
    )
    await applyAndCheck(() =>
      mapA.tileset.setClippingPlanes('ts1', {
        planes: [{ normal: { x: 0, y: 0, z: 2 }, distance: 20 }],
        edgeColor: '#00e5ff',
        edgeWidth: 2,
      }),
    )
    assertEqual(mapB.tileset.getClippingPlanes('ts1')?.planes[0]?.distance, 10, 'B 端裁剪平面同步并保留归一化')
    const readyAForDsUpdate = waitEvent(mapA, 'dataSource:ready', 8000)
    const readyBForDsUpdate = waitEvent(mapB, 'dataSource:ready', 8000)
    await applyAndCheck(() => mapA.dataSource.update('ds-main', { options: { markerSize: 28 } }))
    assertEqual(mapB.dataSource.get('ds-main').style.options.markerSize, 28, 'B 端 dataSource 配置更新')
    await readyAForDsUpdate
    await readyBForDsUpdate

    // DataSource 单要素操作跨端同步
    const featureForSync = mapA.dataSource.listFeatures('ds-main')[0]
    assert(featureForSync, 'A 端要素可用于同步')
    await applyAndCheck(() =>
      mapA.dataSource.updateFeature('ds-main', featureForSync.id, { name: 'feature-synced-name' }),
    )
    assertEqual(mapB.dataSource.listFeatures('ds-main')[0].name, 'feature-synced-name', 'B 端要素重命名同步')
    assertEqual(
      mapB.dataSource.listFeatures('ds-main')[0].featureIndex,
      featureForSync.featureIndex,
      '两端要素索引一致',
    )
    await applyAndCheck(() => mapA.dataSource.setFeatureVisible('ds-main', featureForSync.id, false))
    assertEqual(mapB.dataSource.listFeatures('ds-main')[0].selfVisible, false, 'B 端要素显隐同步')
    await applyAndCheck(() => mapA.dataSource.removeFeature('ds-main', featureForSync.id))
    assertEqual(mapB.dataSource.listFeatures('ds-main').length, 0, 'B 端要素移除同步')
    await applyAndCheck(() => mapA.entity.remove('syncPoint2'))
    assertEqual(mapB.entity.get('syncPoint2'), null, 'B 端删除')
    await applyAndCheck(() => mapA.entity.point({ id: 'syncPoint3', layerId: 'syncLayer', position: [121.5, 31.26, 0] }))
    await applyAndCheck(() => mapA.layer.remove('syncLayer'), 2)
    assertEqual(mapB.layer.get('syncLayer'), null, 'B 端删除图层')
    assertEqual(mapB.entity.get('syncPoint3'), null, 'B 端级联删除')

    // echo 选项
    const echoMessages = []
    mapB.onChange((message) => echoMessages.push(message))
    const startA2 = changesA.length
    mapA.entity.point({ id: 'echoPoint', position: [122, 31, 0] })
    const echoSource = changesA.slice(startA2)
    assertEqual(echoSource.length, 1, 'echo 源消息')
    mapB.applyChange(echoSource[0], { echo: true })
    assertEqual(echoMessages.length, 1, 'echo:true 时 B 端 onChange 触发')
    assertEqual(echoMessages[0].source, 'B', 'B 端本地导出的 source 为 B')

    // batchRemove 端到端
    const removeStart = changesA.length
    mapA.batch(() => {
      mapA.entity.point({ id: 'rb-1', position: [120.1, 30.1, 0] })
      mapA.entity.point({ id: 'rb-2', position: [120.2, 30.2, 0] })
    })
    mapB.applyChanges(changesA.slice(removeStart))
    assertEqual(mapB.entity.get('rb-1').id, 'rb-1', 'B 端收到批量新增')
    const removeStart2 = changesA.length
    mapA.batch(() => {
      mapA.entity.remove('rb-1')
      mapA.entity.remove('rb-2')
    })
    const removeMessages = changesA.slice(removeStart2)
    assertEqual(removeMessages.length, 1, '批量删除产出 1 条聚合消息')
    assertEqual(removeMessages[0].action, 'batchRemove', '批量删除消息动作')
    assertEqual(removeMessages[0].items.length, 2, '批量删除包含 2 项')
    mapB.applyChanges(removeMessages)
    assertEqual(mapB.entity.get('rb-1'), null, 'B 端批量删除 rb-1')
    assertEqual(mapB.entity.get('rb-2'), null, 'B 端批量删除 rb-2')
    assertStatesEqual(mapA, mapB, '批量删除同步后状态一致')
  })

  await runStep('B 端独立编辑与远端回流', async () => {
    const startA = changesA.length
    mapA.layer.add({ id: 'bLayer', name: 'B 同步层' })
    mapA.entity.point({ id: 'bPoint', layerId: 'bLayer', position: [123, 31, 0] })
    const messages = changesA.slice(startA)
    // 先聚合：这些消息已各自为单条 add，直接 apply 可工作
    mapB.applyChanges(messages)
    const bMessages = []
    const bToken = mapB.onChange((message) => bMessages.push(message))
    mapB.entity.update('bPoint', { style: { pixelSize: 22 } })
    mapB.layer.rename('bLayer', 'B 端修改')
    mapB.offChange(bToken)
    assertEqual(bMessages.length, 2, 'B 端本地编辑产出 2 条消息')
    // 把 B 端编辑当作新消息交给 A 端应用（模拟双向业务）
    mapA.applyChanges(bMessages)
    assertEqual(mapA.entity.get('bPoint').style.pixelSize, 22, 'A 端应用 B 端更新')
    assertEqual(mapA.layer.get('bLayer').name, 'B 端修改', 'A 端应用 B 端图层改名')
    assertStatesEqual(mapA, mapB, '双向同步后状态一致')
  })

  await runStep('销毁行为与生命周期', async () => {
    mapB.destroy()
    assertEqual(mapB.isDestroyed(), true, 'B isDestroyed')
    assertEqual(viewerB.isDestroyed(), true, 'B Viewer 已销毁')
    assertThrows(() => mapB.entity.get('x'), '销毁后调用方法报错')
    assertThrows(() => mapB.getViewer(), '销毁后 getViewer 报错')
    assertThrows(() => mapB.onChange(() => {}), '销毁后 onChange 报错')

    mapA.destroy()
    assertEqual(mapA.isDestroyed(), true, 'A isDestroyed')
    assertEqual(viewerA.isDestroyed(), true, 'A Viewer 已销毁')
    assertThrows(() => mapA.layer.list(), '销毁后 layer 方法报错')
  })
}

window.runCoreChecks = async function runCoreChecks() {
  try {
    await run()
  } catch (error) {
    results.push({
      name: 'TOTAL',
      ok: false,
      error: error?.stack || String(error),
    })
  }
  return results
}
