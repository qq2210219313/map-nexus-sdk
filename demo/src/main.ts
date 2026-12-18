import {
  createMap,
  type CesiumMap,
  type ChangeMessage,
  type EntityInfo,
  type LayerInfo,
  type PickResult,
} from 'xingshu-sdk'
import './style.css'

const CENTER = { lng: 116.391, lat: 39.907 }
const CESIUM_BASE_URL = '/cesium-static/'
const ICON_IMAGE =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiM0ZjhjZmYiIHN0cm9rZT0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSIyIi8+PC9zdmc+'
const PALETTE = ['#ff6b6b', '#ffd43b', '#36cfc9', '#4f8cff', '#b084ff', '#ff9f43', '#38d39f']

interface DemoState {
  changeCount: number
  aObjects: number
  bObjects: number
  aMainLayer: string
  bMainLayer: string
  aLayers: LayerInfo[]
  bLayers: LayerInfo[]
}

interface DemoHandle {
  mapA: CesiumMap
  mapB: CesiumMap
  getState: () => DemoState
}

declare global {
  interface Window {
    demo?: DemoHandle
    __demoReady?: boolean
    __demoError?: string
  }
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`页面缺少元素 #${id}`)
  return element as T
}

const layerListEl = byId<HTMLDivElement>('layer-list')
const objectListEl = byId<HTMLDivElement>('object-list')
const objectCountEl = byId<HTMLSpanElement>('object-count')
const layerCountEl = byId<HTMLSpanElement>('layer-count')
const layerNameInput = byId<HTMLInputElement>('layer-name')
const clusterToggle = byId<HTMLInputElement>('toggle-cluster')
const pickInfoEl = byId<HTMLDivElement>('pick-info')
const syncLogEl = byId<HTMLDivElement>('sync-log')
const syncCountEl = byId<HTMLElement>('sync-count')
const statusTextEl = byId<HTMLSpanElement>('status-text')
const loadingEl = byId<HTMLDivElement>('loading')

let mapA: CesiumMap
let mapB: CesiumMap
let changeCount = 0
let entityCounter = 0

/**
 * 让目标点大致落在画面中心：
 * 相机放在目标点南侧（heading=0、向下俯视），水平偏移 = 高度 / tan(俯角)。
 */
function targetView(
  targetLng: number,
  targetLat: number,
  height = 20000,
  pitch = -45,
): { lng: number; lat: number; height: number; heading: number; pitch: number; roll: number } {
  const pitchRad = (Math.abs(pitch) * Math.PI) / 180
  const groundDistance = height / Math.tan(pitchRad)
  const latOffset = groundDistance / 111320
  return { lng: targetLng, lat: targetLat - latOffset, height, heading: 0, pitch, roll: 0 }
}

const INITIAL_VIEW = targetView(CENTER.lng, CENTER.lat, 10000, -45)

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function countObjects(map: CesiumMap): number {
  return map.layer.list().reduce((sum, layer) => sum + map.layer.getEntities(layer.id).length, 0)
}

function nextPosition(height = 0): [number, number, number] {
  const index = entityCounter++
  const angle = index * 2.399963
  const radius = 0.006 + (index % 6) * 0.0022
  return [
    CENTER.lng + Math.cos(angle) * radius,
    CENTER.lat + Math.sin(angle) * radius * 0.8,
    height,
  ]
}

function nextColor(): string {
  return PALETTE[entityCounter % PALETTE.length] ?? PALETTE[0]!
}

function reportError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  statusTextEl.textContent = `操作失败：${message}`
  statusTextEl.classList.add('error')
  console.error('[xingshu-demo]', error)
}

function act(action: () => void): void {
  try {
    action()
  } catch (error) {
    reportError(error)
  }
  renderAll()
}

/* ------------------------------------------------------------------ */
/* 渲染                                                                */
/* ------------------------------------------------------------------ */

function shortType(type: string): string {
  return type.split(':')[1] ?? type
}

function createButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.textContent = label
  button.addEventListener('click', onClick)
  return button
}

function renderLayers(): void {
  const layers = mapA.layer.list()
  const main = mapA.layer.getMain()
  layerCountEl.textContent = `${layers.length} 个`
  layerListEl.replaceChildren()

  for (const layer of layers) {
    const row = document.createElement('div')
    row.className = 'row layer-row'
    row.dataset.layerId = layer.id

    const visibility = document.createElement('input')
    visibility.type = 'checkbox'
    visibility.checked = layer.visible
    visibility.title = '图层显隐'
    visibility.setAttribute('aria-label', `图层 ${layer.name} 显隐`)
    visibility.addEventListener('change', () => {
      act(() => mapA.layer.setVisible(layer.id, visibility.checked))
    })
    row.append(visibility)

    const name = document.createElement('div')
    name.className = 'row-main'
    const nameText = document.createElement('span')
    nameText.textContent = layer.name
    name.append(nameText)
    if (layer.id === main) {
      const badge = document.createElement('span')
      badge.className = 'badge'
      badge.textContent = '主图层'
      name.append(badge)
    }
    const sub = document.createElement('div')
    sub.className = 'row-sub'
    sub.textContent = layer.description || layer.id
    name.append(sub)
    row.append(name)

    if (layer.id !== main) {
      row.append(
        createButton('设为主', 'btn btn-mini', () => {
          act(() => mapA.layer.setMain(layer.id))
        }),
      )
    }

    const removeButton = createButton('删除', 'btn btn-mini btn-danger', () => {
      act(() => mapA.layer.remove(layer.id))
    })
    removeButton.disabled = layer.id === main || layers.length <= 1
    if (removeButton.disabled) removeButton.title = '主图层或最后一个图层不可删除'
    row.append(removeButton)
    layerListEl.append(row)
  }
  clusterToggle.checked = mapA.layer.getClustering(main).enabled
}

function focusObject(info: EntityInfo): void {
  const position = info.position ?? info.positions?.[0] ?? info.samples?.[0]?.position
  if (!position) return
  // 相机不在内容同步范围内；Demo 为了操作方便这里同时设置两端相机
  const view = targetView(position.lng, position.lat, Math.max(8000, (position.height ?? 0) + 8000), -50)
  mapA.camera.setView(view)
  mapB.camera.setView(view)
}

function renderObjects(): void {
  const layers = mapA.layer.list()
  const layerNames = new Map(layers.map((layer) => [layer.id, layer.name]))
  const objects = layers.flatMap((layer) =>
    mapA.layer.getEntities(layer.id).map((info) => ({ info, layerId: layer.id })),
  )
  objectCountEl.textContent = `${objects.length} 个`
  objectListEl.replaceChildren()

  if (objects.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'empty'
    empty.textContent = '还没有对象，点击左侧按钮添加'
    objectListEl.append(empty)
    return
  }

  for (const { info, layerId } of objects.slice(0, 100)) {
    const row = document.createElement('div')
    row.className = 'row object-row'
    row.dataset.objectId = info.id

    const typeBadge = document.createElement('span')
    typeBadge.className = 'type-badge'
    typeBadge.textContent = shortType(info.type)
    row.append(typeBadge)

    const main = document.createElement('div')
    main.className = 'row-main'
    const idText = document.createElement('span')
    idText.textContent = info.id
    idText.title = info.id
    main.append(idText)
    const sub = document.createElement('div')
    sub.className = 'row-sub'
    sub.textContent = layerNames.get(layerId) ?? layerId
    main.append(sub)
    row.append(main)

    const visible = document.createElement('input')
    visible.type = 'checkbox'
    visible.checked = info.selfVisible
    visible.title = '对象自身显隐'
    visible.setAttribute('aria-label', `对象 ${info.id} 显隐`)
    visible.addEventListener('change', () => {
      act(() => mapA.entity.setSelfVisible(info.id, visible.checked))
    })
    row.append(visible)

    row.append(createButton('定位', 'btn btn-mini', () => focusObject(info)))
    row.append(createButton('删除', 'btn btn-mini btn-danger', () => act(() => mapA.entity.remove(info.id))))
    objectListEl.append(row)
  }

  if (objects.length > 100) {
    const more = document.createElement('div')
    more.className = 'empty'
    more.textContent = `仅显示前 100 个，共 ${objects.length} 个`
    objectListEl.append(more)
  }
}

function renderAll(): void {
  if (!mapA) return
  renderLayers()
  renderObjects()
}

function showPicks(origin: string, picks: PickResult[]): void {
  pickInfoEl.classList.remove('muted')
  pickInfoEl.replaceChildren()
  if (picks.length === 0) {
    pickInfoEl.textContent = `${origin} 端：没有拾取到已注册对象`
    return
  }
  const header = document.createElement('div')
  header.className = 'pick-header'
  header.textContent = `${origin} 端拾取到 ${picks.length} 个对象`
  pickInfoEl.append(header)
  for (const pick of picks.slice(0, 6)) {
    const line = document.createElement('div')
    line.className = 'pick-line'
    line.textContent = `${pick.type}  ·  ${pick.id}`
    pickInfoEl.append(line)
  }
}

function appendSyncLog(message: ChangeMessage): void {
  const line = document.createElement('div')
  line.className = 'log-line'
  const moduleText = document.createElement('span')
  moduleText.className = 'log-module'
  moduleText.textContent = `${message.module}:${message.action}`
  line.append(moduleText)
  const suffix = message.items
    ? ` · ${message.items.length} 项`
    : message.id
      ? ` · ${message.id}`
      : ''
  line.append(document.createTextNode(suffix))
  line.title = JSON.stringify(message)
  syncLogEl.prepend(line)
  while (syncLogEl.childElementCount > 12) syncLogEl.lastElementChild?.remove()
}

/* ------------------------------------------------------------------ */
/* 场景与操作                                                          */
/* ------------------------------------------------------------------ */

function setupInitialScene(): void {
  const layerId = mapA.layer.add({
    id: 'demo-layer',
    name: '演示图层',
    description: '主图层 · 实时同步到 B 端',
  })
  mapA.layer.setMain(layerId)
  mapA.layer.add({ id: 'demo-extra', name: '辅助图层', description: '用于演示多图层切换' })

  mapA.entity.point({
    id: 'init-point',
    layerId,
    position: [CENTER.lng + 0.004, CENTER.lat - 0.002, 0],
    style: { pixelSize: 14, color: '#ff5d5d', outlineColor: '#ffffff', outlineWidth: 2 },
  })
  mapA.entity.polyline({
    id: 'init-line',
    layerId,
    positions: [
      [CENTER.lng - 0.025, CENTER.lat - 0.012, 0],
      [CENTER.lng - 0.005, CENTER.lat + 0.006, 0],
      [CENTER.lng + 0.02, CENTER.lat + 0.002, 0],
    ],
    style: { width: 4, color: '#36cfc9' },
  })
  mapA.entity.polygon({
    id: 'init-polygon',
    layerId,
    positions: [
      [CENTER.lng - 0.006, CENTER.lat - 0.018, 0],
      [CENTER.lng + 0.016, CENTER.lat - 0.018, 0],
      [CENTER.lng + 0.016, CENTER.lat - 0.004, 0],
      [CENTER.lng - 0.006, CENTER.lat - 0.004, 0],
    ],
    style: { fillColor: '#2f7dff66', outline: true, outlineColor: '#7fb2ff', outlineWidth: 2 },
  })
  mapA.entity.label({
    id: 'init-label',
    layerId,
    position: [CENTER.lng, CENTER.lat + 0.002, 0],
    style: {
      text: '星枢 Cesium SDK',
      font: '16px sans-serif',
      fillColor: '#ffffff',
      outlineColor: '#000000',
      outlineWidth: 2,
      pixelOffset: { x: 0, y: -18 },
    },
  })
  mapA.entity.billboard({
    id: 'init-billboard',
    layerId,
    position: [CENTER.lng + 0.012, CENTER.lat + 0.01, 0],
    style: { image: ICON_IMAGE, width: 32, height: 32 },
  })
  mapA.entity.box({
    id: 'init-box',
    layerId,
    position: [CENTER.lng - 0.014, CENTER.lat + 0.008, 90],
    style: {
      dimensions: { length: 120, width: 120, height: 180 },
      color: '#ffb020',
      outline: true,
      outlineColor: '#ffffff',
      outlineWidth: 1,
    },
  })
  mapA.entity.label({
    id: 'init-extra-label',
    layerId: 'demo-extra',
    position: [CENTER.lng + 0.02, CENTER.lat - 0.012, 0],
    style: { text: '辅助图层', font: '13px sans-serif', fillColor: '#c8fffb', outlineColor: '#000000' },
  })
  entityCounter = 8
}

function addPoint(): void {
  mapA.entity.point({
    position: nextPosition(),
    style: {
      pixelSize: 12,
      color: nextColor(),
      outlineColor: '#ffffff',
      outlineWidth: 2,
    },
  })
}

function addPolyline(): void {
  const center = nextPosition()
  const color = nextColor()
  mapA.entity.polyline({
    positions: [
      [center[0] - 0.006, center[1] - 0.004, 0],
      [center[0], center[1] + 0.002, 0],
      [center[0] + 0.006, center[1] - 0.003, 0],
    ],
    style: { width: 3, color },
  })
}

function addPolygon(): void {
  const center = nextPosition()
  const color = nextColor()
  mapA.entity.polygon({
    positions: [
      [center[0] - 0.005, center[1] - 0.004, 0],
      [center[0] + 0.005, center[1] - 0.004, 0],
      [center[0] + 0.005, center[1] + 0.004, 0],
      [center[0] - 0.005, center[1] + 0.004, 0],
    ],
    style: { fillColor: `${color}55`, outline: true, outlineColor: color, outlineWidth: 2 },
  })
}

function addLabel(): void {
  const position = nextPosition()
  mapA.entity.label({
    position,
    style: {
      text: `标牌 ${entityCounter}`,
      font: '14px sans-serif',
      fillColor: '#ffffff',
      outlineColor: '#000000',
      outlineWidth: 2,
    },
  })
}

function addBillboard(): void {
  mapA.entity.billboard({
    position: nextPosition(),
    style: { image: ICON_IMAGE, width: 30, height: 30 },
  })
}

function addBox(): void {
  mapA.entity.box({
    position: nextPosition(60),
    style: {
      dimensions: { length: 90, width: 90, height: 120 },
      color: nextColor(),
      outline: true,
      outlineColor: '#ffffff',
    },
  })
}

function bindUi(): void {
  byId<HTMLButtonElement>('btn-add-point').addEventListener('click', () => act(addPoint))
  byId<HTMLButtonElement>('btn-add-polyline').addEventListener('click', () => act(addPolyline))
  byId<HTMLButtonElement>('btn-add-polygon').addEventListener('click', () => act(addPolygon))
  byId<HTMLButtonElement>('btn-add-label').addEventListener('click', () => act(addLabel))
  byId<HTMLButtonElement>('btn-add-billboard').addEventListener('click', () => act(addBillboard))
  byId<HTMLButtonElement>('btn-add-box').addEventListener('click', () => act(addBox))

  byId<HTMLButtonElement>('btn-clear-layer').addEventListener('click', () => {
    act(() => {
      const mainLayer = mapA.layer.getMain()
      mapA.batch(() => {
        mapA.layer.clear(mainLayer)
      })
    })
  })

  const addLayer = (): void => {
    const name = layerNameInput.value.trim()
    act(() => {
      mapA.layer.add(name ? { name } : undefined)
      layerNameInput.value = ''
    })
  }
  byId<HTMLButtonElement>('btn-add-layer').addEventListener('click', addLayer)
  layerNameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') addLayer()
  })
  clusterToggle.addEventListener('change', () => {
    act(() =>
      mapA.layer.setClustering(mapA.layer.getMain(), {
        enabled: clusterToggle.checked,
        minimumClusterSize: 2,
        pixelRange: 40,
      }),
    )
  })
}

function handleChange(message: ChangeMessage): void {
  changeCount += 1
  syncCountEl.textContent = String(changeCount)
  appendSyncLog(message)
  try {
    mapB.applyChange(message)
  } catch (error) {
    reportError(error)
  }
  renderAll()
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

async function boot(): Promise<void> {
  try {
    mapA = await createMap({ container: 'mapA', clientId: 'demo-A', cesiumBaseUrl: CESIUM_BASE_URL })
    mapB = await createMap({ container: 'mapB', clientId: 'demo-B', cesiumBaseUrl: CESIUM_BASE_URL })

    // 先让 B 端对齐 A 端基线（仅默认图层），之后增量变更走 onChange/applyChange
    mapB.importState(mapA.exportState())
    mapA.onChange(handleChange)

    mapA.camera.setView(INITIAL_VIEW)
    mapB.camera.setView(INITIAL_VIEW)

    mapA.mouseEvent.leftClick((event) => {
      showPicks('A', mapA.mouseEvent.pick(event.screen))
    })
    mapB.mouseEvent.leftClick((event) => {
      showPicks('B', mapB.mouseEvent.pick(event.screen))
    })

    bindUi()
    setupInitialScene()
    renderAll()

    window.demo = {
      mapA,
      mapB,
      getState: () => ({
        changeCount,
        aObjects: countObjects(mapA),
        bObjects: countObjects(mapB),
        aMainLayer: mapA.layer.getMain(),
        bMainLayer: mapB.layer.getMain(),
        aLayers: mapA.layer.list(),
        bLayers: mapB.layer.list(),
      }),
    }
    window.__demoReady = true
    loadingEl.classList.add('hidden')
    statusTextEl.textContent = '已就绪 · A ↔ B 自动同步'
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    window.__demoError = message
    statusTextEl.textContent = `初始化失败：${message}`
    statusTextEl.classList.add('error')
    const loadingText = loadingEl.querySelector('span')
    if (loadingText) loadingText.textContent = `初始化失败：${message}`
    loadingEl.querySelector<HTMLElement>('.spinner')?.remove()
    console.error('[xingshu-demo] 初始化失败', error)
  }
}

void boot()
