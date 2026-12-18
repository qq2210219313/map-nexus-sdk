import { createMap } from '../../dist/index.all.mjs'

const CENTER = { lng: 116.391, lat: 39.907 }
const ARCGIS_TERRAIN_URL =
  'https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer'
const SAMPLE_TILESET_URL = '/tests/fixtures/cesium-sample-tileset/tileset.json'
const SAMPLE_TILESET_VIEW = { lng: -75.6121, lat: 40.0425, height: 600, heading: 0, pitch: -90, roll: 0 }
const ICON_IMAGE =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjQiIGZpbGw9IiM0ZjhjZmYiLz48L3N2Zz4='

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

function scatter(index) {
  const col = index % 100
  const row = Math.floor(index / 100) % 50
  return [CENTER.lng + (col - 50) * 0.003, CENTER.lat + (row - 25) * 0.003, 0]
}

function now() {
  return performance.now()
}

async function waitUntil(predicate, timeoutMs) {
  const start = now()
  while (!predicate()) {
    if (now() - start > timeoutMs) return false
    await waitFrames(1)
  }
  return true
}

function findTileset(viewer) {
  const primitives = viewer.scene.primitives
  for (let i = 0; i < primitives.length; i += 1) {
    const primitive = primitives.get(i)
    if (primitive && primitive.root && primitive.statistics) return primitive
  }
  return null
}

async function run() {
  const result = {
    userAgent: navigator.userAgent,
    counts: {},
    timings: {},
    realData: { terrain: {}, tileset: {} },
    memory: null,
  }

  map: {
    const map = await createMap({ container: 'map', clientId: 'bench', cesiumBaseUrl: '/cesium-static/' })
    const viewer = map.getViewer()
    const layerId = map.layer.add({ id: 'bench-layer', name: '5000 实体基准' })
    map.layer.setMain(layerId)
    map.layer.add({ id: 'bench-infra', name: '地形与瓦片' })

    // 真实地形：ArcGIS WorldElevation3D；无网络时回退到椭球并记录原因
    let start = now()
    try {
      await map.terrain.set({ type: 'arcgis', url: ARCGIS_TERRAIN_URL })
      result.realData.terrain = {
        type: 'arcgis',
        url: ARCGIS_TERRAIN_URL,
        tilesLoaded: false,
      }
    } catch (error) {
      result.realData.terrain = {
        type: 'ellipsoid',
        fallbackFrom: 'arcgis',
        error: error instanceof Error ? error.message : String(error),
        tilesLoaded: false,
      }
      await map.terrain.set({ type: 'ellipsoid' })
    }
    result.timings.terrainSetMs = now() - start
    result.realData.terrain.providerType = viewer.scene.terrainProvider?.constructor?.name ?? null

    // 真实 3D Tiles：Cesium 示例 Tileset（5 个 b3dm，本地静态资源）
    const tilesetReady = new Promise((resolve) => {
      const onReady = () => {
        cleanup()
        resolve({ ok: true })
      }
      const onError = (payload) => {
        cleanup()
        resolve({ ok: false, message: String(payload.message ?? 'error') })
      }
      const cleanup = () => {
        map.off(tokenReady)
        map.off(tokenError)
      }
      const tokenReady = map.on('tileset:ready', onReady)
      const tokenError = map.on('tileset:error', onError)
    })
    start = now()
    map.tileset.add({ id: 'bench-tileset', layerId: 'bench-infra', url: SAMPLE_TILESET_URL })
    const tilesetResult = await tilesetReady
    result.timings.tilesetReadyMs = now() - start
    result.tilesetReady = tilesetResult.ok
    result.realData.tileset = {
      source: 'CesiumGS/cesium sample Tileset (5 b3dm)',
      url: SAMPLE_TILESET_URL,
      ready: tilesetResult.ok,
      tilesLoaded: false,
      numberOfTilesLoaded: null,
      numberOfTilesTotal: null,
    }
    if (tilesetResult.ok) {
      map.camera.setView(SAMPLE_TILESET_VIEW)
      await waitFrames(6)
      const sceneLoadStart = now()
      let tilesetObject = findTileset(viewer)
      const tilesetWaitStart = now()
      const tilesetTilesLoaded = await waitUntil(() => {
        tilesetObject = tilesetObject ?? findTileset(viewer)
        return Boolean(
          tilesetObject?.tilesLoaded &&
            tilesetObject.statistics &&
            tilesetObject.statistics.numberOfTilesWithContentReady > 0,
        )
      }, 30000)
      result.timings.tilesetTilesLoadedMs = now() - tilesetWaitStart
      const terrainWaitStart = now()
      const terrainTilesLoaded = await waitUntil(() => viewer.scene.globe.tilesLoaded, 30000)
      result.timings.terrainTilesLoadedMs = now() - terrainWaitStart
      result.timings.realSceneLoadMs = now() - sceneLoadStart
      result.realData.terrain.tilesLoaded = terrainTilesLoaded
      result.realData.tileset.tilesLoaded = tilesetTilesLoaded
      result.realData.tileset.numberOfTilesLoaded = tilesetObject?.statistics?.numberOfTilesWithContentReady ?? null
      result.realData.tileset.numberOfTilesTotal = tilesetObject?.statistics?.numberOfTilesTotal ?? null
      result.realData.tileset.numberOfLoadedTilesTotal =
        tilesetObject?.statistics?.numberOfLoadedTilesTotal ?? null
    }

    // 5000 个混合实体：3000 点 + 1000 图标 + 500 标牌 + 250 线 + 250 面
    const POINTS = 3000
    const BILLBOARDS = 1000
    const LABELS = 500
    const POLYLINES = 250
    const POLYGONS = 250
    let index = 0

    start = now()
    map.batch(() => {
      for (let i = 0; i < POINTS; i += 1) {
        map.entity.point({
          id: `bench-point-${i}`,
          layerId,
          position: scatter(index++),
          style: { pixelSize: 5, color: '#4f8cff' },
        })
      }
      for (let i = 0; i < BILLBOARDS; i += 1) {
        map.entity.billboard({
          id: `bench-billboard-${i}`,
          layerId,
          position: scatter(index++),
          style: { image: ICON_IMAGE, width: 16, height: 16 },
        })
      }
      for (let i = 0; i < LABELS; i += 1) {
        map.entity.label({
          id: `bench-label-${i}`,
          layerId,
          position: scatter(index++),
          style: { text: `L${i}`, font: '12px sans-serif', fillColor: '#ffffff', outlineColor: '#000000' },
        })
      }
      for (let i = 0; i < POLYLINES; i += 1) {
        const base = scatter(index++)
        map.entity.polyline({
          id: `bench-line-${i}`,
          layerId,
          positions: [
            [base[0], base[1], 0],
            [base[0] + 0.002, base[1] + 0.001, 0],
          ],
          style: { width: 2, color: '#36cfc9' },
        })
      }
      for (let i = 0; i < POLYGONS; i += 1) {
        const base = scatter(index++)
        map.entity.polygon({
          id: `bench-polygon-${i}`,
          layerId,
          positions: [
            [base[0], base[1], 0],
            [base[0] + 0.002, base[1], 0],
            [base[0] + 0.002, base[1] + 0.002, 0],
            [base[0], base[1] + 0.002, 0],
          ],
          style: { fillColor: '#2f7dff55' },
        })
      }
    })
    result.timings.createEntitiesMs = now() - start
    result.counts = {
      points: POINTS,
      billboards: BILLBOARDS,
      labels: LABELS,
      polylines: POLYLINES,
      polygons: POLYGONS,
      total: POINTS + BILLBOARDS + LABELS + POLYLINES + POLYGONS,
      layerObjects: map.layer.getEntities(layerId).length,
    }
    if (result.counts.layerObjects !== result.counts.total) {
      throw new Error(`实体数量不一致: ${result.counts.layerObjects} != ${result.counts.total}`)
    }

    await waitFrames(5)

    // 图层显隐切换：先预热一次，再取 5 次中位数
    map.layer.hide(layerId)
    map.layer.show(layerId)
    const hideSamples = []
    const showSamples = []
    for (let i = 0; i < 5; i += 1) {
      start = now()
      map.layer.hide(layerId)
      hideSamples.push(now() - start)
      start = now()
      map.layer.show(layerId)
      showSamples.push(now() - start)
    }
    const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
    result.timings.layerHideMs = median(hideSamples)
    result.timings.layerShowMs = median(showSamples)
    result.timings.layerHideSamplesMs = hideSamples
    result.timings.layerShowSamplesMs = showSamples
    await waitFrames(2)

    // 拾取
    map.camera.setView({ lng: CENTER.lng, lat: CENTER.lat, height: 420000, heading: 0, pitch: -90, roll: 0 })
    await waitFrames(5)
    const canvas = map.getViewer().scene.canvas
    const screen = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 }
    const pickRuns = 20
    start = now()
    let lastPickCount = 0
    for (let i = 0; i < pickRuns; i += 1) {
      lastPickCount = map.mouseEvent.pick(screen).length
    }
    result.timings.pickAvgMs = (now() - start) / pickRuns
    result.timings.pickTotalMs = result.timings.pickAvgMs * pickRuns
    result.pickResultCount = lastPickCount

    // 导出全量快照
    start = now()
    const state = map.exportState()
    result.timings.exportStateMs = now() - start
    const json = JSON.stringify(state)
    result.exportJsonKB = +(new TextEncoder().encode(json).length / 1024).toFixed(1)

    // 聚合开关
    start = now()
    map.layer.setClustering(layerId, { enabled: true, pixelRange: 40, minimumClusterSize: 2 })
    result.timings.clusterEnableMs = now() - start
    await waitFrames(3)
    start = now()
    map.layer.setClustering(layerId, { enabled: false })
    result.timings.clusterDisableMs = now() - start
    await waitFrames(2)

    // 删除全部对象（批量 remove）
    start = now()
    map.batch(() => {
      map.entity.remove('bench-point-0')
    })
    result.timings.singleRemoveMs = now() - start

    if (performance.memory) {
      result.memory = {
        usedJSHeapMB: +(performance.memory.usedJSHeapSize / 1024 / 1024).toFixed(1),
        totalJSHeapMB: +(performance.memory.totalJSHeapSize / 1024 / 1024).toFixed(1),
      }
    }
    window.__benchmarkMap = map
  }

  window.__benchmarkResult = result
}

run().catch((error) => {
  window.__benchmarkError = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)
})
