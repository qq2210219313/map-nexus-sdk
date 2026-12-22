import { Color } from 'cesium'
import type { CesiumMap, MouseEventPayload, PickResult } from 'xingshu-sdk'
import { createCodeEditor, type CodeEditor, type PickedCoordinate } from './editor'
import { createDemoMap, DEMO_CONFIG } from './map-config'
import {
  DEFAULT_METHOD_ID,
  DEMO_CATEGORIES,
  DEMO_GROUP_COUNT,
  DEMO_METHODS,
  DEMO_METHOD_COUNT,
  DEMO_MODULE_COUNT,
  getMethod,
  moduleMenuName,
  type DemoCategory,
  type DemoGroup,
  type DemoMethod,
  type DemoModule,
  type ParamDoc,
} from './atlas'
import { exampleInputJson } from './atlas/samples'
import {
  INIT_CAPABILITIES,
  INIT_CODE_ONLY_COUNT,
  INIT_GROUPS,
  INIT_METHOD_ID,
  INIT_PARAMS,
  INIT_PARAM_BY_KEY,
  INIT_PRESETS,
  INIT_VIEWER_PARAM_COUNT,
  INIT_VISUAL_EDITABLE_COUNT,
  createDefaultInitValues,
  findInitPresetId,
  generateInitCode,
  getPresetValues,
  initValuesEqual,
  initValuesToCreateMapOptions,
  validateInitValues,
  type InitParamDef,
  type InitPresetDef,
  type InitValues,
} from './atlas/map-init'

/** 所有示例都围绕这个没有业务含义的坐标原点展开。 */
const ORIGIN = { lng: 0, lat: 0 }
const MODEL_URI = DEMO_CONFIG.modelUrl
const COLORS = ['#5ee8ff', '#a78bfa', '#ffcf70', '#5df2b3', '#ff6ec7', '#6ea8ff']

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${window.btoa(svg)}`
}

const ICON_IMAGE = svgDataUrl(
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
    '<defs><radialGradient id="g" cx="50%" cy="50%" r="50%">',
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".36" stop-color="#7ff3ff"/>',
    '<stop offset="1" stop-color="#2d6cff" stop-opacity="0"/>',
    '</radialGradient></defs>',
    '<circle cx="32" cy="32" r="30" fill="url(#g)" opacity=".6"/>',
    '<path d="M32 5 L39 25 L59 32 L39 39 L32 59 L25 39 L5 32 L25 25 Z" fill="#f0fdff" stroke="#5ee8ff" stroke-width="2.5" stroke-linejoin="round"/>',
    '<circle cx="32" cy="32" r="5.5" fill="#2a6fff"/>',
    '</svg>',
  ].join(''),
)

const SPARK_IMAGE = svgDataUrl(
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
    '<defs><radialGradient id="s" cx="50%" cy="50%" r="50%">',
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".24" stop-color="#d6fbff"/>',
    '<stop offset=".58" stop-color="#59d8ff" stop-opacity=".68"/>',
    '<stop offset="1" stop-color="#2b71ff" stop-opacity="0"/>',
    '</radialGradient></defs>',
    '<circle cx="32" cy="32" r="31" fill="url(#s)"/>',
    '</svg>',
  ].join(''),
)

const CATEGORY_ICONS: Record<string, string> = {
  content:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z"/><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5"/></svg>',
  scene:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.7 9.5h16.6M3.7 14.5h16.6M12 3.5c2.6 2.4 4 5.3 4 8.5s-1.4 6.1-4 8.5c-2.6-2.4-4-5.3-4-8.5s1.4-6.1 4-8.5Z"/></svg>',
  input:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 3 6.5 17 2.2-6.3L20 11.5 5 3Z"/><path d="m13.7 13.7 4.8 6.3"/></svg>',
  core:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/></svg>',
}

type RunState = 'idle' | 'running' | 'ok' | 'error'
type ViewMode = 'map' | 'form' | 'config'

interface DemoState {
  activeMethodId: string
  activePath: string
  activeTitle: string
  activeCategoryId: string
  activeCategoryTitle: string
  activeModuleId: string
  activeModuleAccess: string
  activeModuleClassName: string
  activeGroupId: string | null
  activeGroupAccess: string | null
  activeSignature: string
  activeIndex: string
  objectCount: number
  layerCount: number
  mapAlive: boolean
  moduleCount: number
  groupCount: number
  categoryCount: number
  methodCount: number
  running: boolean
  lastRunStatus: RunState
  lastRunMessage: string
  code: string
  viewMode: ViewMode
  exampleInput: string
  methodIds: string[]
  exampleIds: string[]
  initDraft: InitValues
  initApplied: InitValues
  initPresetId: InitPresetDef['id'] | null
  initDirty: boolean
  initParamCount: number
  initViewerParamCount: number
}

interface DemoHandle {
  map: CesiumMap
  getState: () => DemoState
  selectMethod: (id: string) => Promise<void>
  selectExample: (id: string) => Promise<void>
  setCode: (code: string) => void
  execute: () => Promise<void>
  setViewMode: (mode: ViewMode) => void
  applyInitConfig: () => Promise<void>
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

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** 页面过渡统一使用同一套时长与缓动，系统开启“减少动态效果”时全部跳过。 */
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

function canUseMotion(): boolean {
  return !reducedMotionQuery.matches && typeof Element.prototype.animate === 'function'
}

function animateElementIn(
  element: Element | null | undefined,
  options: { distance?: number; duration?: number } = {},
): void {
  if (!element || !(element instanceof HTMLElement) || !canUseMotion()) return
  if (element.offsetParent === null) return
  const { distance = 6, duration = 260 } = options
  element.animate(
    [
      { opacity: 0.25, transform: `translateY(${distance}px)` },
      { opacity: 1, transform: 'translateY(0)' },
    ],
    { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
}

/** 以 ORIGIN 为原点的偏移坐标，dx / dy 单位为经纬度（度），height 单位为米。 */
function at(dx: number, dy: number, height = 0): [number, number, number] {
  return [ORIGIN.lng + dx, ORIGIN.lat + dy, height]
}

function targetView(
  targetLng: number,
  targetLat: number,
  height = 12000,
  pitch = -45,
): { lng: number; lat: number; height: number; heading: number; pitch: number; roll: number } {
  const pitchRad = (Math.abs(pitch) * Math.PI) / 180
  const groundDistance = height / Math.tan(pitchRad)
  const latOffset = groundDistance / 111320
  return { lng: targetLng, lat: targetLat - latOffset, height, heading: 0, pitch, roll: 0 }
}

const DEFAULT_VIEW = targetView(ORIGIN.lng, ORIGIN.lat, 12000, -45)
/** 初始化完成后的纯地球视角：拉开到全球尺度，垂直俯视，不围绕示例原点近景。 */
const INIT_GLOBE_VIEW = { lng: 105, lat: 30, height: 18_000_000, heading: 0, pitch: -90, roll: 0 }

const methodTreeEl = byId<HTMLDivElement>('method-tree')
const methodCountEl = byId<HTMLSpanElement>('method-count')
const catalogSummaryEl = byId<HTMLSpanElement>('catalog-summary')
const searchInput = byId<HTMLInputElement>('method-search')
const headerMethodCountEl = byId<HTMLSpanElement>('header-method-count')
const activePathEl = byId<HTMLHeadingElement>('active-path')
const activeTitleEl = byId<HTMLSpanElement>('active-title')
const activeSummaryEl = byId<HTMLSpanElement>('active-summary')
const activeCategoryEl = byId<HTMLSpanElement>('active-category')
const methodSignatureEl = byId<HTMLElement>('method-signature')
const methodDescriptionEl = byId<HTMLParagraphElement>('method-description')
const methodReturnsEl = byId<HTMLElement>('method-returns')
const formScenarioCountEl = byId<HTMLSpanElement>('form-scenario-count')
const paramCountEl = byId<HTMLSpanElement>('param-count')
const paramListEl = byId<HTMLDivElement>('param-list')
const methodMetaEl = byId<HTMLDivElement>('method-meta')
const centerShellEl = byId<HTMLElement>('center-shell')
const centerModeTitleEl = byId<HTMLElement>('center-mode-title')
const centerPathEl = byId<HTMLElement>('center-path')
const mapViewEl = byId<HTMLElement>('map-view')
const formViewEl = byId<HTMLElement>('form-view')
const mapViewButton = byId<HTMLButtonElement>('btn-view-map')
const formViewButton = byId<HTMLButtonElement>('btn-view-form')
const initViewButton = byId<HTMLButtonElement>('btn-view-init')
const initViewEl = byId<HTMLElement>('init-view')
const initContentEl = byId<HTMLDivElement>('init-content')
const initApplyButton = byId<HTMLButtonElement>('btn-init-apply')
const initDraftStateEl = byId<HTMLSpanElement>('init-draft-state')
const initAppliedLabelEl = byId<HTMLSpanElement>('init-applied-label')
const runHintTextEl = byId<HTMLSpanElement>('run-hint-text')
const exampleInputEl = byId<HTMLDivElement>('example-input')
const payloadStatsEl = byId<HTMLSpanElement>('payload-stats')
const copyInputButton = byId<HTMLButtonElement>('btn-copy-input')
const formTitleEl = byId<HTMLElement>('form-title')
const formPathEl = byId<HTMLElement>('form-path')
const statObjectsEl = byId<HTMLElement>('stat-objects')
const statLayersEl = byId<HTMLElement>('stat-layers')
const statMethodIndexEl = byId<HTMLElement>('stat-method-index')
const statMethodCountEl = byId<HTMLElement>('stat-method-count')
const pickChipEl = byId<HTMLDivElement>('pick-chip')
const runStatusEl = byId<HTMLSpanElement>('run-status')
const runLogEl = byId<HTMLDivElement>('run-log')
const runButton = byId<HTMLButtonElement>('btn-run')
const resetButton = byId<HTMLButtonElement>('btn-reset')
const copyButton = byId<HTMLButtonElement>('btn-copy')
const loadingEl = byId<HTMLDivElement>('loading')
const statusTextEl = byId<HTMLSpanElement>('status-text')
const mapEl = byId<HTMLDivElement>('map')
const codeFileEl = byId<HTMLSpanElement>('code-file')
const coordinatePickHintEl = byId<HTMLDivElement>('coord-pick-hint')
const coordinatePickHintTextEl = byId<HTMLSpanElement>('coord-pick-hint-text')

let map: CesiumMap
let editor: CodeEditor | null = null
let baseLayerId = ''
let activeMethodId = DEFAULT_METHOD_ID
let running = false
let lastRunStatus: RunState = 'idle'
let lastRunMessage = '等待执行'
let viewMode: ViewMode = 'map'
let activeExampleInputJson = ''
const codeCache = new Map(DEMO_METHODS.map((method) => [method.id, method.code]))
let initDraft: InitValues = createDefaultInitValues()
let initApplied: InitValues = createDefaultInitValues()
let initErrors: Record<string, string> = {}
let activeInitPresetId: InitPresetDef['id'] | null = 'atlas'
let cancelCoordinatePick: (() => void) | null = null
const cleanups: Array<() => void> = []

/** 目录树展开状态；搜索时会临时强制展开匹配路径。 */
const expandedCategories = new Set<string>()
const expandedModules = new Set<string>()
const expandedGroups = new Set<string>()
let searchQuery = ''

/* ------------------------------------------------------------------ */
/* 通用工具                                                            */
/* ------------------------------------------------------------------ */

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function formatValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (value instanceof Error) return value.message
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function countObjects(): number {
  let total = 0
  for (const layer of map.layer.list()) total += map.layer.getEntities(layer.id).length
  return total
}

function addRunLine(message: string, tone: 'info' | 'ok' | 'error' | 'muted' = 'info'): void {
  const line = document.createElement('div')
  line.className = `run-line ${tone}`
  line.textContent = message
  runLogEl.append(line)
  runLogEl.scrollTop = runLogEl.scrollHeight
}

function clearRunLog(): void {
  runLogEl.replaceChildren()
}

function demoLog(...args: unknown[]): void {
  addRunLine(args.map(formatValue).join(' '), 'info')
}

function setRunStatus(state: RunState, message: string): void {
  lastRunStatus = state
  lastRunMessage = message
  runStatusEl.className = `run-status ${state}`
  runStatusEl.textContent =
    state === 'ok' ? 'SUCCESS' : state === 'error' ? 'ERROR' : state === 'running' ? 'RUNNING' : 'READY'
}

function isInitMethodActive(): boolean {
  return activeMethodId === INIT_METHOD_ID
}

function isInitDirty(): boolean {
  return !initValuesEqual(initDraft, initApplied)
}

function updateRunControls(): void {
  const label = runButton.querySelector('span')
  const initActive = isInitMethodActive()
  if (label) {
    label.textContent = running ? (initActive ? '初始化中' : '执行中') : initActive ? '应用并初始化' : '执行'
  }
  runButton.title = initActive ? '按当前向导配置销毁旧地图并重新创建' : ''
  runButton.disabled = running || (initActive && Object.keys(initErrors).length > 0)
  runButton.classList.toggle('is-running', running)
  initApplyButton.disabled = running || Object.keys(initErrors).length > 0
  initApplyButton.title =
    Object.keys(initErrors).length > 0
      ? '请先修正标记为红色的参数'
      : '按当前配置销毁旧地图并重新创建；失败会自动恢复上一次可用配置'
  runHintTextEl.textContent = initActive
    ? '配置实时生成只读代码 · 点击应用后重新创建地图'
    : '可修改代码 · 执行前自动重置场景'
}

function setBusy(busy: boolean): void {
  running = busy
  updateRunControls()
  if (busy) {
    statusTextEl.textContent = isInitMethodActive() ? '正在按新配置重新初始化地图…' : '正在执行示例代码…'
    statusTextEl.classList.remove('error')
  }
}

/**
 * 只有真正展示地图时才让 Cesium 连续渲染。配置 / 表单页盖在地图上时暂停默认渲染循环，
 * 否则 WebGL 会在不透明的表单背后持续重绘，让输入、滚动和点击都明显发卡。
 * 用户主动把 useDefaultRenderLoop 设为 false 时，切回地图也不强行恢复。
 */
function syncViewerRenderLoop(): void {
  try {
    if (map.isDestroyed()) return
    const viewer = map.getViewer()
    const configured = initApplied['viewerOptions.useDefaultRenderLoop'] !== false
    const shouldRun = configured && viewMode === 'map'
    if (viewer.useDefaultRenderLoop !== shouldRun) viewer.useDefaultRenderLoop = shouldRun
    if (shouldRun) viewer.scene.requestRender()
  } catch {
    // 地图重建 / 页面销毁过程中忽略渲染循环切换
  }
}

function updateStats(): void {
  const method = getMethod(activeMethodId) ?? DEMO_METHODS[0]!
  statObjectsEl.textContent = String(countObjects())
  statLayersEl.textContent = String(map.layer.list().length)
  statMethodIndexEl.textContent = method.index
  statMethodCountEl.textContent = String(DEMO_METHOD_COUNT)
}

function visibleMethodCount(category: DemoCategory): number {
  return category.modules.reduce((total, module) => total + module.methodCount, 0)
}

function renderParams(params: ParamDoc[]): void {
  paramListEl.replaceChildren()
  paramCountEl.textContent = `${params.length} 项`
  params.forEach((paramDoc, index) => {
    const row = createElement('div', `param-row${paramDoc.name.includes('.') ? ' is-nested' : ''}${paramDoc.required ? ' is-required' : ''}`)
    row.dataset.param = paramDoc.name
    row.setAttribute('role', 'listitem')
    row.style.setProperty('--enter-index', String(Math.min(index, 16)))
    const top = createElement('div', 'param-top')
    top.append(createElement('code', 'param-name', paramDoc.name))
    top.append(createElement('span', `param-flag${paramDoc.required ? '' : ' optional'}`, paramDoc.required ? '必填' : '可选'))
    top.append(createElement('code', 'param-type', paramDoc.type))
    row.append(top)
    row.append(createElement('p', 'param-description', paramDoc.description))
    if (paramDoc.defaultValue !== undefined) {
      row.append(createElement('div', 'param-default', `默认：${paramDoc.defaultValue}`))
    }
    paramListEl.append(row)
  })
}

function appendJsonTokens(parent: HTMLElement, line: string): void {
  const fragment = document.createDocumentFragment()
  const tokenPattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b-?\d+(?:\.\d+)?\b|\b(?:true|false|null)\b/g
  let lastIndex = 0
  for (const match of line.matchAll(tokenPattern)) {
    const index = match.index ?? 0
    if (index > lastIndex) fragment.append(document.createTextNode(line.slice(lastIndex, index)))
    const token = match[0]
    if (match[1]) {
      const stringNode = createElement('span', match[2] ? 'json-key' : 'json-string', match[1])
      fragment.append(stringNode)
      if (match[2]) fragment.append(document.createTextNode(match[2]))
    } else {
      fragment.append(createElement('span', /^(?:true|false|null)$/.test(token) ? 'json-literal' : 'json-number', token))
    }
    lastIndex = index + token.length
  }
  if (lastIndex < line.length) fragment.append(document.createTextNode(line.slice(lastIndex)))
  parent.append(fragment)
}

function renderJsonViewer(json: string): void {
  exampleInputEl.replaceChildren()
  const fragment = document.createDocumentFragment()
  const lines = json.split('\n')
  const width = String(lines.length).length
  lines.forEach((line, index) => {
    const row = createElement('div', 'json-line')
    row.style.setProperty('--enter-index', String(Math.min(index, 18)))
    row.append(createElement('span', 'json-line-no', String(index + 1).padStart(width, ' ')))
    const code = createElement('code', 'json-line-code')
    appendJsonTokens(code, line)
    row.append(code)
    fragment.append(row)
  })
  exampleInputEl.append(fragment)
}

/* ------------------------------------------------------------------ */
/* 初始化地图向导                                                      */
/* ------------------------------------------------------------------ */

function createInitParamCard(def: InitParamDef): HTMLElement {
  const card = createElement('article', `init-param-card kind-${def.kind}`)
  card.dataset.initParam = def.key

  const copy = createElement('div', 'init-param-copy')
  const head = createElement('div', 'init-param-head')
  head.append(createElement('span', 'init-param-label', def.label))
  head.append(
    createElement(
      'span',
      `init-param-source${def.kind === 'code' ? ' is-code' : def.kind === 'readonly' ? ' is-fixed' : ''}`,
      def.kind === 'code' ? '代码接入' : def.kind === 'readonly' ? '固定托管' : '可视化',
    ),
  )
  if (def.required) head.append(createElement('span', 'init-param-required', '必填'))
  copy.append(head, createElement('code', 'init-param-key', def.key), createElement('p', 'init-param-description', def.description))

  const meta = createElement('div', 'init-param-meta')
  meta.append(
    createElement('span', 'init-meta-label', '类型'),
    createElement('code', '', def.type),
    createElement('span', 'init-meta-label', '声明 / 默认'),
    createElement('code', '', def.defaultValue),
  )
  copy.append(meta)
  if (def.warning) copy.append(createElement('p', 'init-param-warning', def.warning))
  card.append(copy)

  if (def.kind === 'toggle') {
    const label = createElement('label', 'init-switch')
    const input = createElement('input')
    input.type = 'checkbox'
    input.dataset.initInput = def.key
    input.setAttribute('aria-label', def.label)
    const track = createElement('span', 'init-switch-track')
    const stateText = createElement('span', 'init-switch-text', '关闭')
    label.append(input, track, stateText)
    card.append(label)
  } else if (def.kind === 'select') {
    const select = createElement('select', 'init-select')
    select.dataset.initInput = def.key
    select.setAttribute('aria-label', def.label)
    for (const option of def.options ?? []) {
      const node = createElement('option', '', option.label)
      node.value = option.value
      select.append(node)
    }
    card.append(select)
  } else if (def.kind === 'number' || def.kind === 'text') {
    const input = createElement('input', def.kind === 'number' ? 'init-input init-number' : 'init-input')
    input.type = def.kind === 'number' ? 'number' : 'text'
    input.dataset.initInput = def.key
    input.setAttribute('aria-label', def.label)
    if (def.placeholder) input.placeholder = def.placeholder
    if (def.min !== undefined) input.min = String(def.min)
    if (def.max !== undefined) input.max = String(def.max)
    if (def.step !== undefined) input.step = String(def.step)
    input.spellcheck = false
    input.autocomplete = 'off'
    card.append(input)
  } else if (def.kind === 'code') {
    card.append(createElement('span', 'init-codeonly', '实例 / 代码传入'))
  } else {
    card.append(createElement('code', 'init-fixed-value', def.key === 'container' ? "'map'" : "'/cesium-static/'"))
  }

  if (def.kind !== 'code') {
    const error = createElement('p', 'init-field-error')
    error.dataset.initErrorFor = def.key
    error.setAttribute('role', 'alert')
    error.hidden = true
    card.append(error)
  }
  return card
}

function createSectionHeading(index: string, title: string, subtitle: string, count?: string): HTMLElement {
  const heading = createElement('header', 'init-section-heading')
  heading.append(createElement('span', 'init-section-index', index))
  const copy = createElement('div', 'init-section-copy')
  copy.append(createElement('h3', '', title), createElement('p', '', subtitle))
  heading.append(copy)
  if (count) heading.append(createElement('span', 'init-section-count', count))
  return heading
}

function renderInitWizard(): void {
  const fragment = document.createDocumentFragment()

  const hero = createElement('section', 'init-hero')
  const heroCopy = createElement('div', 'init-hero-copy')
  heroCopy.append(
    createElement('span', 'eyebrow', 'START HERE / 第一步'),
    createElement('h2', '', '像选套餐一样初始化地图'),
    createElement(
      'p',
      '',
      '先选一个最接近的预设，再按需微调。每个字段都展示类型、默认值与说明；不确定就保持推荐值，直接点「应用并重新初始化」。',
    ),
  )
  const metrics = createElement('div', 'init-metrics')
  for (const [value, label] of [
    [String(INIT_PARAMS.length), '字段全部展示'],
    [String(INIT_VISUAL_EDITABLE_COUNT), '可视化可改'],
    [String(INIT_VIEWER_PARAM_COUNT), 'Viewer 选项'],
    [String(INIT_PRESETS.length), '开箱预设'],
  ] as const) {
    const metric = createElement('div', 'init-metric')
    metric.append(createElement('strong', '', value), createElement('span', '', label))
    metrics.append(metric)
  }
  hero.append(heroCopy, metrics)
  fragment.append(hero)

  const signature = createElement('div', 'init-signature')
  signature.append(createElement('span', 'init-signature-label', '入口签名'))
  signature.append(createElement('code', '', 'createMap({ container, clientId, cesiumBaseUrl, config?, viewerOptions? }): Promise<CesiumMap>'))
  signature.append(
    createElement(
      'span',
      'init-signature-note',
      `createMap 5 个入口参数拆成 ${INIT_PARAMS.length} 个末级字段：基础 3 + MapConfig 5 + Viewer ${INIT_VIEWER_PARAM_COUNT}。其中 ${INIT_CODE_ONLY_COUNT} 个高级字段只做详细展示与代码接入说明。`,
    ),
  )
  fragment.append(signature)

  const presetSection = createElement('section', 'init-section init-presets-section')
  presetSection.append(
    createSectionHeading(
      '01',
      '选择预设起点',
      '预设只改写配置草稿，不会立刻重建地图；选好后仍可任意微调。',
      `${INIT_PRESETS.length} 个方案`,
    ),
  )
  const presetGrid = createElement('div', 'init-preset-grid')
  for (const preset of INIT_PRESETS) {
    const button = createElement('button', 'init-preset')
    button.type = 'button'
    button.dataset.initPreset = preset.id
    button.setAttribute('aria-pressed', 'false')
    const top = createElement('span', 'init-preset-top')
    top.append(createElement('strong', '', preset.title))
    if (preset.badge) top.append(createElement('em', '', preset.badge))
    top.append(createElement('span', 'init-preset-check', '✓'))
    const tags = createElement('span', 'init-preset-tags')
    for (const highlight of preset.highlights) tags.append(createElement('span', '', highlight))
    button.append(top, createElement('span', 'init-preset-description', preset.description), tags)
    presetGrid.append(button)
  }
  presetSection.append(presetGrid)
  fragment.append(presetSection)

  for (const group of INIT_GROUPS) {
    const defs = INIT_PARAMS.filter((item) => item.group === group.id)
    const section = createElement('section', `init-section init-group init-group-${group.id}`)
    section.dataset.initGroup = group.id
    section.append(createSectionHeading(group.index, group.title, group.subtitle, `${defs.length} 项`))
    const list = createElement('div', 'init-param-list')
    for (const def of defs) list.append(createInitParamCard(def))
    section.append(list)
    fragment.append(section)
  }

  const capabilities = createElement('section', 'init-section init-capabilities')
  capabilities.append(
    createSectionHeading(
      '08',
      '初始化完成后，map 上有什么',
      'await createMap(...) 成功即代表默认图层数据源已就绪；之后所有内容操作均为同步。',
      '3 组能力',
    ),
  )
  const capabilityList = createElement('div', 'init-capability-groups')
  for (const capability of INIT_CAPABILITIES) {
    const group = createElement('div', 'init-capability-group')
    const heading = createElement('div', 'init-capability-heading')
    heading.append(createElement('span', '', capability.kicker), createElement('strong', '', capability.title))
    group.append(heading)
    const items = createElement('div', 'init-capability-items')
    for (const item of capability.items) {
      const row = createElement('div', 'init-capability-item')
      row.append(createElement('span', 'init-capability-label', item.label), createElement('code', '', item.name))
      row.append(createElement('p', '', item.description))
      items.append(row)
    }
    group.append(items)
    capabilityList.append(group)
  }
  capabilities.append(capabilityList)
  fragment.append(capabilities)

  const footnote = createElement(
    'p',
    'init-footnote',
    '提示：右侧代码由当前配置实时生成，初始化方法下为只读，可直接复制；需要注入类实例时在业务工程中按参数类型补充。',
  )
  fragment.append(footnote)
  initContentEl.replaceChildren(fragment)
  syncInitControls()
  refreshInitDerived()
}

function syncInitControls(): void {
  for (const control of initContentEl.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-init-input]')) {
    const key = control.dataset.initInput
    if (!key) continue
    const def = INIT_PARAM_BY_KEY.get(key)
    if (!def) continue
    const value = initDraft[key]
    if (control instanceof HTMLInputElement && control.type === 'checkbox') {
      control.checked = value === true
      const text = control.closest('.init-switch')?.querySelector<HTMLElement>('.init-switch-text')
      if (text) text.textContent = control.checked ? '开启' : '关闭'
    } else {
      control.value = value === undefined || value === null ? '' : String(value)
    }
  }
}

function refreshInitDerived(): void {
  initErrors = validateInitValues(initDraft).errors
  const errorCount = Object.keys(initErrors).length
  const dirty = isInitDirty()

  for (const errorEl of initContentEl.querySelectorAll<HTMLElement>('[data-init-error-for]')) {
    const key = errorEl.dataset.initErrorFor ?? ''
    const message = initErrors[key] ?? ''
    errorEl.textContent = message
    errorEl.hidden = !message
    const card = errorEl.closest('.init-param-card')
    card?.classList.toggle('has-error', Boolean(message))
    const control = card?.querySelector<HTMLElement>('[data-init-input]')
    if (control) control.setAttribute('aria-invalid', String(Boolean(message)))
  }

  for (const button of initContentEl.querySelectorAll<HTMLButtonElement>('[data-init-preset]')) {
    const active = button.dataset.initPreset === activeInitPresetId
    button.classList.toggle('is-active', active)
    button.setAttribute('aria-pressed', String(active))
  }

  initDraftStateEl.className = `init-draft-state ${running ? 'is-pending' : errorCount > 0 ? 'is-error' : dirty ? 'is-pending' : 'is-applied'}`
  initDraftStateEl.textContent = running
    ? '正在重新初始化…'
    : errorCount > 0
      ? `${errorCount} 项参数待修正`
      : dirty
        ? '有未应用修改'
        : '配置已生效'
  const appliedPreset = INIT_PRESETS.find((preset) => initValuesEqual(preset.values, initApplied))
  initAppliedLabelEl.textContent = `已应用：${appliedPreset?.title ?? '自定义配置'}`
  updateRunControls()

  if (isInitMethodActive() && !running) {
    if (errorCount > 0) {
      const first = initErrors[Object.keys(initErrors)[0]!] ?? '参数有误'
      setRunStatus('error', first)
      statusTextEl.textContent = `初始化配置有 ${errorCount} 项待修正`
      statusTextEl.classList.add('error')
    } else if (dirty) {
      setRunStatus('idle', '配置待应用')
      statusTextEl.textContent = '初始化配置有未应用修改'
      statusTextEl.classList.remove('error')
    } else {
      setRunStatus('ok', '配置已生效')
      statusTextEl.textContent = '初始化配置已生效'
      statusTextEl.classList.remove('error')
    }
  }
}

function setInitDraft(next: InitValues, presetId?: InitPresetDef['id'] | null): void {
  initDraft = { ...next }
  activeInitPresetId = presetId === undefined ? findInitPresetId(initDraft) : presetId
  syncInitControls()
  refreshInitDerived()
  if (isInitMethodActive() && editor) {
    const code = generateInitCode(initDraft)
    editor.setValue(code)
    codeCache.set(INIT_METHOD_ID, code)
  }
}

function handleInitControlInput(event: Event): void {
  const target = event.target
  if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return
  const key = target.dataset.initInput
  if (!key) return
  const def = INIT_PARAM_BY_KEY.get(key)
  if (!def) return
  if (target instanceof HTMLInputElement && target.type === 'checkbox') {
    initDraft[key] = target.checked
    const text = target.closest('.init-switch')?.querySelector<HTMLElement>('.init-switch-text')
    if (text) text.textContent = target.checked ? '开启' : '关闭'
  } else if (
    target instanceof HTMLSelectElement &&
    def.options?.every((option) => option.value === 'true' || option.value === 'false')
  ) {
    initDraft[key] = target.value === 'true'
  } else {
    initDraft[key] = target.value
  }
  activeInitPresetId = findInitPresetId(initDraft)
  refreshInitDerived()
  if (isInitMethodActive() && editor) {
    const code = generateInitCode(initDraft)
    editor.setValue(code)
    codeCache.set(INIT_METHOD_ID, code)
  }
}

function handleInitClick(event: MouseEvent): void {
  const target = event.target as Element | null
  const button = target?.closest<HTMLButtonElement>('[data-init-preset]')
  if (!button) return
  const preset = INIT_PRESETS.find((item) => item.id === button.dataset.initPreset)
  if (!preset) return
  setInitDraft(getPresetValues(preset.id), preset.id)
  clearRunLog()
  if (isInitDirty()) {
    addRunLine(`已套用预设「${preset.title}」。配置尚未生效，确认后点击「应用并重新初始化」。`, 'muted')
    setRunStatus('idle', `已套用预设：${preset.title}`)
    statusTextEl.textContent = `已套用预设：${preset.title}，等待应用`
  } else {
    addRunLine(`预设「${preset.title}」与当前已生效配置一致。`, 'muted')
    setRunStatus('ok', '配置已生效')
    statusTextEl.textContent = '初始化配置已生效'
  }
  statusTextEl.classList.remove('error')
}

function setActiveMethodUi(method: DemoMethod): void {
  const category = DEMO_CATEGORIES.find((item) => item.id === method.categoryId)
  const initActive = method.id === INIT_METHOD_ID
  const inputJson = exampleInputJson(method)
  activePathEl.textContent = method.id
  activeTitleEl.textContent = method.title
  activeSummaryEl.textContent = method.summary
  activeCategoryEl.textContent = `${category?.index ?? ''} · ${method.categoryTitle}`
  activeCategoryEl.dataset.tone = method.categoryTone
  centerPathEl.textContent = method.id
  formPathEl.textContent = method.id
  formTitleEl.textContent = method.title
  methodSignatureEl.textContent = method.signature
  methodDescriptionEl.textContent = method.description
  methodDescriptionEl.title = method.description
  methodReturnsEl.textContent = method.returns
  formScenarioCountEl.textContent = `${method.scenarios.length} 个使用场景`
  activeExampleInputJson = inputJson
  renderJsonViewer(inputJson)
  const lineCount = inputJson.split('\n').length
  const byteCount = new TextEncoder().encode(inputJson).length
  payloadStatsEl.textContent = `${lineCount} 行 · ${byteCount} B · 只读`
  renderParams(method.params)
  methodMetaEl.replaceChildren(
    createElement('span', 'method-tag', moduleMenuName({ access: method.moduleAccess, label: method.moduleLabel })),
    createElement('span', 'method-tag', method.groupAccess ?? method.moduleClassName),
  )
  codeFileEl.textContent = `${method.id}.js`
  document.title = `${method.id} · ${method.title} · 星枢 Cesium SDK Method Atlas`
  initViewButton.hidden = !initActive
  formViewButton.hidden = initActive
  animateElementIn(document.querySelector<HTMLElement>('.center-context-line'), { distance: 4, duration: 220 })
  animateElementIn(activePathEl.closest<HTMLElement>('.stage-title'), { distance: 7, duration: 280 })
  animateElementIn(document.querySelector<HTMLElement>('.form-overview-main'), { distance: 6, duration: 260 })
  updateRunControls()
  updateStats()
}

function setViewMode(mode: ViewMode): void {
  if (isInitMethodActive() && mode === 'form') mode = 'config'
  if (!isInitMethodActive() && mode === 'config') mode = 'form'
  const previousMode = viewMode
  viewMode = mode
  centerShellEl.dataset.view = mode
  // 配置视图下让地图保持挂载与布局尺寸：重新初始化需要在一个有宽高的容器里创建 Viewer。
  mapViewEl.hidden = mode !== 'map' && mode !== 'config'
  initViewEl.hidden = mode !== 'config'
  formViewEl.hidden = mode !== 'form'
  mapViewButton.classList.toggle('is-active', mode === 'map')
  formViewButton.classList.toggle('is-active', mode === 'form')
  initViewButton.classList.toggle('is-active', mode === 'config')
  mapViewButton.setAttribute('aria-selected', String(mode === 'map'))
  formViewButton.setAttribute('aria-selected', String(mode === 'form'))
  initViewButton.setAttribute('aria-selected', String(mode === 'config'))
  centerModeTitleEl.textContent = mode === 'map' ? '地图舞台' : mode === 'config' ? '初始化配置' : '入参表单'
  syncViewerRenderLoop()
  if (previousMode !== mode) {
    const activePane = mode === 'map' ? mapViewEl : mode === 'config' ? initViewEl : formViewEl
    animateElementIn(activePane, { distance: 8, duration: 280 })
  }
  if (mode === 'map') {
    requestAnimationFrame(() => {
      try {
        if (map.isDestroyed()) return
        const viewer = map.getViewer()
        viewer.resize()
        viewer.scene.requestRender()
      } catch {
        // 地图尚未创建完成时忽略
      }
    })
  }
}

/* ------------------------------------------------------------------ */
/* 场景重置与执行                                                      */
/* ------------------------------------------------------------------ */

function runCleanups(): void {
  while (cleanups.length > 0) {
    const cleanup = cleanups.pop()
    if (!cleanup) continue
    try {
      const result = cleanup() as unknown
      if (result instanceof Promise) void result.catch((error) => console.warn('[xingshu-atlas] 异步 cleanup 失败', error))
    } catch (error) {
      console.warn('[xingshu-atlas] cleanup 执行失败', error)
    }
  }
}

function resetScene(): void {
  runCleanups()

  const layers = map.layer.list()
  const objectIds = layers.flatMap((layer) => map.layer.getEntities(layer.id).map((info) => info.id))
  if (objectIds.length > 0) {
    map.batch(() => {
      for (const id of objectIds) {
        try {
          map.entity.remove(id)
        } catch {
          // 某些对象可能已被 cleanup 提前移除
        }
      }
    })
  }

  if (!map.layer.get(baseLayerId)) {
    map.layer.add({ id: baseLayerId, name: '示例主图层', description: '示例代码创建的对象默认进入这里' })
  }
  map.layer.setMain(baseLayerId)
  for (const layer of map.layer.list()) {
    if (layer.id !== baseLayerId) map.layer.remove(layer.id)
  }
  map.layer.rename(baseLayerId, '示例主图层', '示例代码创建的对象默认进入这里')
  map.layer.setVisible(baseLayerId, true)
  map.layer.setClustering(baseLayerId, { enabled: false })

  for (const stage of map.postProcess.list()) {
    try {
      map.postProcess.remove(stage.id)
    } catch {
      // 已被 cleanup 移除
    }
  }

  map.clock.set({
    startTime: '2026-01-01T00:00:00Z',
    stopTime: '2026-01-02T00:00:00Z',
    currentTime: '2026-01-01T00:00:00Z',
    multiplier: 1,
    shouldAnimate: false,
    clockRange: 'LOOP_STOP',
    clockStep: 'SYSTEM_CLOCK_MULTIPLIER',
  })
  map.camera.setView(DEFAULT_VIEW)
  pickChipEl.textContent = '点击地图查看拾取结果'
}

function registerCleanup(cleanup: unknown): void {
  if (typeof cleanup !== 'function') throw new TypeError('onCleanup 需要一个函数')
  cleanups.push(cleanup as () => void)
}

/**
 * 注入到代码作用域的订阅辅助：等待一个事件满足 predicate 后 resolve。
 * 事件、计时器会用 onCleanup 自动释放，避免示例切换时泄漏。
 */
function waitEvent(
  event: string,
  predicate: (payload: Record<string, unknown>) => boolean = () => true,
  timeout = 15000,
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let settled = false
    let token = ''
    let timer = 0
    const release = (): void => {
      if (timer) window.clearTimeout(timer)
      timer = 0
      if (token) {
        map.off(token)
        token = ''
      }
    }
    token = map.on(event, (payload) => {
      if (settled) return
      try {
        if (!predicate(payload)) return
      } catch (error) {
        settled = true
        release()
        reject(error)
        return
      }
      settled = true
      release()
      resolve(payload)
    })
    timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      release()
      reject(new Error(`等待事件 ${event} 超时（${timeout}ms）`))
    }, timeout)
    registerCleanup(release)
  })
}

function createRunner(code: string): (...args: unknown[]) => Promise<unknown> {
  // 演示环境仅在本地运行受控参数作用域的代码，不要直接暴露给不可信用户输入。
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
    ...args: string[]
  ) => (...values: unknown[]) => Promise<unknown>
  return new AsyncFunction(
    'map',
    'ORIGIN',
    'at',
    'COLORS',
    'ICON_IMAGE',
    'SPARK_IMAGE',
    'MODEL_URI',
    'sleep',
    'log',
    'targetView',
    'onCleanup',
    'waitEvent',
    code,
  )
}

/**
 * 按当前已生效的初始化配置收尾：舞台氛围、示例主图层、初始相机与拾取反馈。
 * mode='globe' 用于刚初始化 / 重建完成：保持 0 个业务对象的纯地球全景。
 */
function setupMapSurface(mode: 'demo' | 'globe' = 'demo'): void {
  configureAtmosphere(mode === 'globe')
  const initialLayers = map.layer.list()
  if (initialLayers.length > 0) {
    baseLayerId = initialLayers[0]!.id
    map.layer.rename(baseLayerId, '示例主图层', '示例代码创建的对象默认进入这里')
  } else {
    baseLayerId = 'atlas-base'
    map.layer.add({ id: baseLayerId, name: '示例主图层', description: '示例代码创建的对象默认进入这里' })
    map.layer.setMain(baseLayerId)
  }
  map.camera.setView(mode === 'globe' ? INIT_GLOBE_VIEW : DEFAULT_VIEW)
  map.mouseEvent.leftClick((event) => showPicks(map.mouseEvent.pick(event.screen)))
  pickChipEl.textContent = '点击地图查看拾取结果'
  syncViewerRenderLoop()
}

/**
 * 用新配置重建地图。先校验再销毁；若新 Viewer 创建失败，会用上一次生效的配置恢复，
 * 确保「傻瓜式」试错不会把 Demo 留在没有地图的状态。
 */
async function rebuildMap(nextValues: InitValues): Promise<void> {
  const previousValues: InitValues = { ...initApplied }
  const previousOptions = initValuesToCreateMapOptions(previousValues)
  const nextOptions = initValuesToCreateMapOptions(nextValues)

  runCleanups()
  try {
    map.destroy()
  } catch (error) {
    console.warn('[xingshu-atlas] 销毁旧地图时出现异常，仍会尝试创建新地图', error)
  }

  try {
    map = await createDemoMap(nextOptions)
    initApplied = { ...nextValues }
    setupMapSurface('globe')
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    console.warn('[xingshu-atlas] 新配置初始化失败，准备恢复上一次可用配置', error)
    try {
      if (!map.isDestroyed()) map.destroy()
    } catch {
      // 新地图可能只创建了一半，尽量销毁后继续恢复
    }
    try {
      map = await createDemoMap(previousOptions)
      initApplied = previousValues
      setupMapSurface('globe')
    } catch (restoreError) {
      const restoreReason = restoreError instanceof Error ? restoreError.message : String(restoreError)
      throw new Error(`初始化失败：${reason}；恢复上一次配置也失败：${restoreReason}`)
    }
    throw new Error(`初始化失败：${reason}，已恢复上一次可用配置`)
  }
}

async function applyInitConfig(): Promise<void> {
  if (running) return
  const validation = validateInitValues(initDraft)
  const errorCount = Object.keys(validation.errors).length
  if (errorCount > 0) {
    refreshInitDerived()
    addRunLine(`✕ 尚有 ${errorCount} 项参数需要修正，未销毁当前地图。`, 'error')
    return
  }

  const target: InitValues = { ...validation.normalized }
  setBusy(true)
  setRunStatus('running', '正在按新配置重新初始化…')
  clearRunLog()
  addRunLine('▶ 初始化地图 · 校验通过，正在销毁旧 Viewer 并按新配置创建…', 'muted')

  const start = performance.now()
  let failure = ''
  try {
    await rebuildMap(target)
    initDraft = { ...target }
    activeInitPresetId = findInitPresetId(initDraft)
    syncInitControls()
    if (editor) {
      const code = generateInitCode(initDraft)
      editor.setValue(code)
      codeCache.set(INIT_METHOD_ID, code)
    }
    // 初始化完成直接回到地图页：新 Viewer 只有默认图层与纯地球，没有残留的示例对象。
    setViewMode('map')
    const duration = Math.max(0, performance.now() - start)
    const appliedPreset = INIT_PRESETS.find((preset) => preset.id === activeInitPresetId)
    addRunLine(`✓ 初始化成功 · ${duration.toFixed(0)} ms · 新 Viewer 已就绪`, 'ok')
    addRunLine(
      `  预设=${appliedPreset?.title ?? '自定义'} · clientId=${String(initDraft.clientId)} · maxLayers=${String(initDraft['config.maxLayers'])} · maxEntitiesPerLayer=${String(initDraft['config.maxEntitiesPerLayer'])}`,
      'info',
    )
    addRunLine('  已切换为纯地球视图（0 个业务对象）；现在可以切换到地图内容、场景与渲染等任意示例继续操作。', 'muted')
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error)
    console.warn('[xingshu-atlas] 初始化配置应用失败', error)
  } finally {
    setBusy(false)
    refreshInitDerived()
    updateStats()
    if (failure) {
      addRunLine(`✕ ${failure}`, 'error')
      setRunStatus('error', failure)
      statusTextEl.textContent = `初始化失败：${failure}`
      statusTextEl.classList.add('error')
    }
  }
}

async function executeCurrent(): Promise<void> {
  if (running) return
  if (isInitMethodActive()) {
    await applyInitConfig()
    return
  }
  if (!editor) return
  const method = getMethod(activeMethodId) ?? DEMO_METHODS[0]!
  const code = editor.getValue()
  codeCache.set(activeMethodId, code)
  setBusy(true)
  setRunStatus('running', '正在执行…')
  clearRunLog()
  addRunLine(`▶ 运行方法示例：${method.index} ${method.id} · ${method.title}`, 'muted')

  const start = performance.now()
  try {
    resetScene()
    const runner = createRunner(code)
    await runner(
      map,
      ORIGIN,
      at,
      COLORS,
      ICON_IMAGE,
      SPARK_IMAGE,
      MODEL_URI,
      sleep,
      demoLog,
      targetView,
      registerCleanup,
      waitEvent,
    )
    const duration = Math.max(0, performance.now() - start)
    const message = `执行成功 · ${duration.toFixed(0)} ms · ${countObjects()} 个对象`
    addRunLine(`✓ ${message}`, 'ok')
    setRunStatus('ok', message)
    statusTextEl.textContent = `执行成功 · ${method.id}`
    statusTextEl.classList.remove('error')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    addRunLine(`✕ 执行失败：${message}`, 'error')
    setRunStatus('error', message)
    statusTextEl.textContent = `执行失败：${message}`
    statusTextEl.classList.add('error')
    console.warn('[xingshu-atlas] 示例执行失败', error)
  } finally {
    setBusy(false)
    updateStats()
  }
}

/* ------------------------------------------------------------------ */
/* 四级方法目录                                                        */
/* ------------------------------------------------------------------ */

function methodMatches(method: DemoMethod, query: string): boolean {
  if (!query) return true
  const haystack = [
    method.id,
    method.title,
    method.summary,
    method.signature,
    method.returns,
    ...method.scenarios,
    ...method.params.map((item) => `${item.name} ${item.type} ${item.description}`),
    method.code,
  ]
    .join(' ')
    .toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term))
}

function getModuleMethods(module: DemoModule): DemoMethod[] {
  return module.groups.length > 0 ? module.groups.flatMap((group) => group.methods) : module.methods
}

function getVisibleMethodIds(category: DemoCategory): Set<string> {
  const result = new Set<string>()
  for (const module of category.modules) {
    for (const method of getModuleMethods(module)) {
      if (methodMatches(method, searchQuery)) result.add(method.id)
    }
  }
  return result
}

type TreeLevel = 'category' | 'module' | 'group'

const TREE_LEVEL_SELECTORS: Record<TreeLevel, { wrapper: string; dataset: 'categoryId' | 'moduleId' | 'groupId' }> = {
  category: { wrapper: '.tree-category', dataset: 'categoryId' },
  module: { wrapper: '.tree-module', dataset: 'moduleId' },
  group: { wrapper: '.tree-group', dataset: 'groupId' },
}

/** 记录每个目录分支正在播放的展开 / 收起动画，便于连续点击时从当前高度平滑衔接。 */
const treeDisclosureAnimations = new WeakMap<HTMLElement, Animation>()

function resetTreeDisclosureStyles(body: HTMLElement): void {
  body.style.removeProperty('height')
  body.style.removeProperty('opacity')
  body.style.removeProperty('overflow')
  body.style.removeProperty('transform')
}

function animateTreeDisclosure(body: HTMLElement, expanded: boolean, animate: boolean): void {
  const running = treeDisclosureAnimations.get(body)
  const currentHeight = body.hidden ? 0 : body.getBoundingClientRect().height
  if (running) {
    treeDisclosureAnimations.delete(body)
    running.cancel()
  }
  resetTreeDisclosureStyles(body)

  if (!expanded) {
    if (body.hidden) return
    if (!animate || !canUseMotion() || currentHeight <= 0) {
      body.hidden = true
      return
    }
    body.style.overflow = 'hidden'
    const animation = body.animate(
      [
        { height: `${currentHeight}px`, opacity: 1, transform: 'translateY(0)' },
        { height: '0px', opacity: 0, transform: 'translateY(-4px)' },
      ],
      { duration: 190, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
    )
    treeDisclosureAnimations.set(body, animation)
    animation.onfinish = () => {
      if (treeDisclosureAnimations.get(body) !== animation) return
      treeDisclosureAnimations.delete(body)
      resetTreeDisclosureStyles(body)
      body.hidden = true
    }
    return
  }

  body.hidden = false
  if (!animate || !canUseMotion()) return
  const targetHeight = body.scrollHeight
  if (targetHeight <= 0) return
  body.style.overflow = 'hidden'
  const animation = body.animate(
    [
      { height: `${currentHeight}px`, opacity: currentHeight > 0 ? 1 : 0, transform: 'translateY(-4px)' },
      { height: `${targetHeight}px`, opacity: 1, transform: 'translateY(0)' },
    ],
    { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
  treeDisclosureAnimations.set(body, animation)
  animation.onfinish = () => {
    if (treeDisclosureAnimations.get(body) !== animation) return
    treeDisclosureAnimations.delete(body)
    resetTreeDisclosureStyles(body)
  }
}

function findTreeWrapper(level: TreeLevel, id: string): HTMLElement | undefined {
  const { wrapper, dataset } = TREE_LEVEL_SELECTORS[level]
  return Array.from(methodTreeEl.querySelectorAll<HTMLElement>(wrapper)).find((node) => node.dataset[dataset] === id)
}

function setTreeNodeExpanded(level: TreeLevel, id: string, expanded: boolean, animate: boolean): void {
  const wrapper = findTreeWrapper(level, id)
  if (!wrapper) return
  const visible = expanded || Boolean(searchQuery)
  wrapper.classList.toggle('is-open', visible)
  const toggle = wrapper.children[0]
  const body = wrapper.children[1]
  if (toggle instanceof HTMLButtonElement) toggle.setAttribute('aria-expanded', String(visible))
  if (body instanceof HTMLElement) animateTreeDisclosure(body, visible, animate)
}

function toggleCategory(category: DemoCategory): void {
  const next = !expandedCategories.has(category.id)
  if (next) expandedCategories.add(category.id)
  else expandedCategories.delete(category.id)
  if (!searchQuery) setTreeNodeExpanded('category', category.id, next, true)
}

function toggleModule(module: DemoModule): void {
  const next = !expandedModules.has(module.id)
  if (next) expandedModules.add(module.id)
  else expandedModules.delete(module.id)
  if (!searchQuery) setTreeNodeExpanded('module', module.id, next, true)
}

function toggleGroup(group: DemoGroup): void {
  const next = !expandedGroups.has(group.id)
  if (next) expandedGroups.add(group.id)
  else expandedGroups.delete(group.id)
  if (!searchQuery) setTreeNodeExpanded('group', group.id, next, true)
}

function scrollActiveTreeItem(): void {
  requestAnimationFrame(() => {
    const activeItem = methodTreeEl.querySelector<HTMLElement>('.method-item.active')
    activeItem?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: canUseMotion() ? 'smooth' : 'auto' })
  })
}

function activateTreeItem(methodId: string): void {
  for (const item of methodTreeEl.querySelectorAll<HTMLButtonElement>('.method-item')) {
    const active = item.dataset.methodId === methodId
    item.classList.toggle('active', active)
    item.setAttribute('aria-current', active ? 'true' : 'false')
  }
  scrollActiveTreeItem()
}

/** 选中方法时只更新高亮与必要的展开状态，不重建整棵树，避免打断展开过渡。 */
function revealTreeSelection(method: DemoMethod): void {
  setTreeNodeExpanded('category', method.categoryId, expandedCategories.has(method.categoryId), false)
  setTreeNodeExpanded('module', method.moduleId, expandedModules.has(method.moduleId), false)
  if (method.groupId) setTreeNodeExpanded('group', method.groupId, expandedGroups.has(method.groupId), false)
  activateTreeItem(method.id)
}

function renderTreeChevron(): HTMLSpanElement {
  const chevron = createElement('span', 'tree-chevron')
  chevron.setAttribute('aria-hidden', 'true')
  return chevron
}

function renderMethodItem(method: DemoMethod): HTMLButtonElement {
  const active = method.id === activeMethodId
  const item = createElement('button', `method-item${active ? ' active' : ''}`)
  item.type = 'button'
  item.dataset.methodId = method.id
  item.setAttribute('role', 'treeitem')
  item.setAttribute('aria-current', active ? 'true' : 'false')
  item.title = `${method.id} — ${method.summary}`
  item.append(
    createElement('span', 'method-dot'),
    createElement('span', 'method-title', method.title),
    createElement('span', 'method-id', method.id),
  )
  item.addEventListener('click', () => {
    void selectMethod(method.id)
  })
  return item
}

function renderGroup(group: DemoGroup, query: string): HTMLElement | null {
  const methods = group.methods.filter((method) => methodMatches(method, query))
  if (methods.length === 0) return null
  const expanded = query ? true : expandedGroups.has(group.id)
  const wrapper = createElement('div', `tree-group${expanded ? ' is-open' : ''}`)
  wrapper.dataset.groupId = group.id
  const toggle = createElement('button', 'group-toggle')
  toggle.type = 'button'
  toggle.dataset.groupId = group.id
  toggle.setAttribute('aria-expanded', String(expanded))
  toggle.title = `${group.label} ${group.access} — ${group.summary}`
  toggle.append(
    createElement('span', 'group-label', group.label),
    createElement('span', 'group-access', group.access),
    createElement('span', 'group-count', `${methods.length}`),
    renderTreeChevron(),
  )
  toggle.addEventListener('click', () => toggleGroup(group))
  wrapper.append(toggle)
  const items = createElement('div', 'group-items')
  items.hidden = !expanded
  items.setAttribute('role', 'group')
  for (const method of methods) items.append(renderMethodItem(method))
  wrapper.append(items)
  return wrapper
}

function renderModule(module: DemoModule, query: string): HTMLElement | null {
  if (module.groups.length > 0) {
    const visibleGroups = module.groups.filter((group) => group.methods.some((method) => methodMatches(method, query)))
    if (visibleGroups.length === 0) return null
    const expanded = query ? true : expandedModules.has(module.id)
    const wrapper = createElement('div', `tree-module${expanded ? ' is-open' : ''}`)
    wrapper.dataset.moduleId = module.id
    const toggle = createElement('button', 'module-toggle')
    toggle.type = 'button'
    toggle.dataset.moduleId = module.id
    toggle.setAttribute('aria-expanded', String(expanded))
    toggle.title = `${module.label} ${module.access} — ${module.summary}`
    toggle.append(
      createElement('span', 'module-label', module.label),
      createElement('span', 'module-access', module.access),
      createElement('span', 'module-count', `${visibleGroups.length} 类`),
      renderTreeChevron(),
    )
    toggle.addEventListener('click', () => toggleModule(module))
    wrapper.append(toggle)
    const body = createElement('div', 'module-body')
    body.hidden = !expanded
    body.setAttribute('role', 'group')
    for (const group of visibleGroups) {
      const node = renderGroup(group, query)
      if (node) body.append(node)
    }
    wrapper.append(body)
    return wrapper
  }

  const methods = module.methods.filter((method) => methodMatches(method, query))
  if (methods.length === 0) return null
  const expanded = query ? true : expandedModules.has(module.id)
  const wrapper = createElement('div', `tree-module${expanded ? ' is-open' : ''}`)
  wrapper.dataset.moduleId = module.id
  const toggle = createElement('button', 'module-toggle')
  toggle.type = 'button'
  toggle.dataset.moduleId = module.id
  toggle.setAttribute('aria-expanded', String(expanded))
  toggle.title = `${module.label} ${module.access} — ${module.summary}`
  toggle.append(
    createElement('span', 'module-label', module.label),
    createElement('span', 'module-access', module.access),
    createElement('span', 'module-count', `${methods.length} 方法`),
    renderTreeChevron(),
  )
  toggle.addEventListener('click', () => toggleModule(module))
  wrapper.append(toggle)
  const items = createElement('div', 'module-body')
  items.hidden = !expanded
  items.setAttribute('role', 'group')
  for (const method of methods) items.append(renderMethodItem(method))
  wrapper.append(items)
  return wrapper
}

function renderMethodTree(animate = false): void {
  methodTreeEl.replaceChildren()
  let matched = 0
  let categoryOrder = 0
  for (const category of DEMO_CATEGORIES) {
    const visibleIds = getVisibleMethodIds(category)
    if (visibleIds.size === 0) continue
    matched += visibleIds.size
    const expanded = searchQuery ? true : expandedCategories.has(category.id)
    const section = createElement('section', `tree-category tone-${category.tone}${expanded ? ' is-open' : ''}`)
    section.dataset.categoryId = category.id
    section.style.setProperty('--tree-order', String(Math.min(categoryOrder, 5)))
    categoryOrder += 1
    const toggle = createElement('button', 'category-toggle')
    toggle.type = 'button'
    toggle.dataset.categoryId = category.id
    toggle.setAttribute('aria-expanded', String(expanded))
    toggle.title = category.subtitle
    const icon = createElement('span', 'category-icon')
    icon.setAttribute('aria-hidden', 'true')
    icon.innerHTML = CATEGORY_ICONS[category.id] ?? ''
    const copy = createElement('span', 'category-copy')
    copy.append(
      createElement('span', 'category-kicker', `L${category.index} · ${category.kicker}`),
      createElement('span', 'category-title', category.title),
    )
    const count = createElement('span', 'category-count', searchQuery ? `${visibleIds.size}/${visibleMethodCount(category)}` : String(visibleMethodCount(category)))
    toggle.append(icon, copy, count, renderTreeChevron())
    toggle.addEventListener('click', () => toggleCategory(category))
    section.append(toggle)
    const body = createElement('div', 'category-body')
    body.hidden = !expanded
    for (const module of category.modules) {
      const node = renderModule(module, searchQuery)
      if (node) body.append(node)
    }
    section.append(body)
    methodTreeEl.append(section)
  }

  if (matched === 0) {
    methodTreeEl.append(createElement('div', 'tree-empty', `没有匹配“${searchQuery}”的方法。试试 map.layer.add、pixelSize 或 point。`))
  }
  catalogSummaryEl.textContent = searchQuery
    ? `搜索到 ${matched} 个方法 · 回车跳转首个结果`
    : `${DEMO_CATEGORIES.length} 大分类 · ${DEMO_MODULE_COUNT} 个模块 · ${DEMO_GROUP_COUNT} 个类型 · ${DEMO_METHOD_COUNT} 个方法`

  if (animate) {
    methodTreeEl.classList.remove('is-filtering')
    // 强制一次样式计算，让连续输入搜索词时每一轮结果都能重新播放入场过渡。
    void methodTreeEl.offsetWidth
    methodTreeEl.classList.add('is-filtering')
  }
  scrollActiveTreeItem()
}

function setSearchQuery(value: string): void {
  const next = value.trim()
  if (next === searchQuery) return
  searchQuery = next
  renderMethodTree(true)
}

/* ------------------------------------------------------------------ */
/* 方法选择、编辑器与输出                                              */
/* ------------------------------------------------------------------ */

/**
 * 从其它方法（如点示例）切回初始化地图时，不复用旧场景：
 * 销毁当前 Viewer，按「已生效」的初始化配置重新创建一张只有纯地球的新地图。
 */
async function switchToInitDemo(previousMethodTitle: string): Promise<void> {
  setBusy(true)
  setRunStatus('running', '正在销毁旧地图并重建初始化地图…')
  clearRunLog()
  addRunLine(`▶ 切换到初始化地图 · 正在销毁「${previousMethodTitle}」的地图并按已生效配置重建纯地球…`, 'muted')
  const start = performance.now()
  let failure = ''
  try {
    await rebuildMap({ ...initApplied })
    const duration = Math.max(0, performance.now() - start)
    addRunLine(`✓ 旧地图已销毁 · ${duration.toFixed(0)} ms · 新 Viewer 已就绪（纯地球，0 个业务对象）`, 'ok')
    addRunLine('  重建使用当前已生效配置；之前未应用的草稿修改仍保留，可在配置页继续编辑。', 'muted')
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error)
    console.warn('[xingshu-atlas] 切换到初始化地图时重建失败', error)
  } finally {
    setBusy(false)
    refreshInitDerived()
    updateStats()
    if (failure) {
      addRunLine(`✕ 切换到初始化地图失败：${failure}`, 'error')
      setRunStatus('error', failure)
      statusTextEl.textContent = `切换到初始化地图失败：${failure}`
      statusTextEl.classList.add('error')
    }
  }
}

async function selectMethod(id: string, options: { run?: boolean; skipInitRebuild?: boolean } = {}): Promise<void> {
  if (running) return
  const method = getMethod(id)
  if (!method) return
  const previousMethodId = activeMethodId
  const previousMethodTitle = getMethod(previousMethodId)?.title ?? previousMethodId
  if (editor) codeCache.set(activeMethodId, editor.getValue())
  activeMethodId = method.id
  expandedCategories.add(method.categoryId)
  expandedModules.add(method.moduleId)
  if (method.groupId) expandedGroups.add(method.groupId)
  setActiveMethodUi(method)
  if (searchQuery) renderMethodTree()
  else revealTreeSelection(method)

  if (method.id === INIT_METHOD_ID) {
    const switchingToInit = previousMethodId !== INIT_METHOD_ID && options.skipInitRebuild !== true
    const code = generateInitCode(initDraft)
    editor?.setReadOnly(true)
    editor?.setValue(code)
    codeCache.set(INIT_METHOD_ID, code)
    setViewMode('config')
    if (switchingToInit) {
      await switchToInitDemo(previousMethodTitle)
    } else {
      refreshInitDerived()
      clearRunLog()
      addRunLine('已打开「初始化地图」向导。选预设或微调参数后，点击「应用并重新初始化」生效。', 'muted')
    }
    return
  }

  editor?.setReadOnly(false)
  if (viewMode === 'config') setViewMode('form')
  editor?.setValue(codeCache.get(method.id) ?? method.code)
  if (options.run !== false) await executeCurrent()
}

function resetCurrentMethod(): void {
  if (running || !editor) return
  if (isInitMethodActive()) {
    setInitDraft(createDefaultInitValues(), 'atlas')
    clearRunLog()
    addRunLine('已还原为推荐预设「当前演示」。配置尚未生效，点击「应用并重新初始化」后生效。', 'muted')
    setRunStatus('idle', '已还原为推荐预设')
    statusTextEl.textContent = '已还原推荐预设，等待应用'
    statusTextEl.classList.remove('error')
    return
  }
  const method = getMethod(activeMethodId)
  if (!method) return
  codeCache.set(activeMethodId, method.code)
  editor.setValue(method.code)
  setRunStatus('idle', '已还原')
  statusTextEl.textContent = `已还原示例：${method.id}`
  statusTextEl.classList.remove('error')
  clearRunLog()
  addRunLine('已还原示例代码，点击执行查看效果。', 'muted')
}

async function copyCurrentCode(): Promise<void> {
  if (!editor) return
  try {
    await navigator.clipboard.writeText(editor.getValue())
    statusTextEl.textContent = '当前代码已复制到剪贴板'
    statusTextEl.classList.remove('error')
  } catch {
    statusTextEl.textContent = '复制失败：浏览器禁止访问剪贴板'
    statusTextEl.classList.add('error')
  }
}

async function copyExampleInput(): Promise<void> {
  try {
    await navigator.clipboard.writeText(activeExampleInputJson)
    statusTextEl.textContent = '示例入参 JSON 已复制到剪贴板'
    statusTextEl.classList.remove('error')
  } catch {
    statusTextEl.textContent = '复制失败：浏览器禁止访问剪贴板'
    statusTextEl.classList.add('error')
  }
}

/* ------------------------------------------------------------------ */
/* 地图与拾取                                                          */
/* ------------------------------------------------------------------ */

function showPicks(picks: PickResult[]): void {
  if (cancelCoordinatePick) return
  if (picks.length === 0) {
    pickChipEl.textContent = '当前点击位置没有可拾取对象'
    return
  }
  const first = picks[0]!
  pickChipEl.textContent = `已拾取：${first.type} · ${first.id}${picks.length > 1 ? ` 等 ${picks.length} 个对象` : ''}`
}

function setCoordinatePickHint(message: string): void {
  coordinatePickHintTextEl.textContent = message
}

function pickEllipsoidCoordinate(screen: { x: number; y: number }): PickedCoordinate | null {
  try {
    const viewer = map.getViewer()
    const ellipsoid = viewer.scene.globe.ellipsoid
    const camera = viewer.scene.camera
    const cartesian = camera.pickEllipsoid(
      screen as unknown as Parameters<typeof camera.pickEllipsoid>[0],
      ellipsoid,
    )
    if (!cartesian) return null
    const cartographic = ellipsoid.cartesianToCartographic(cartesian)
    if (!cartographic) return null
    const result = {
      lng: (cartographic.longitude * 180) / Math.PI,
      lat: (cartographic.latitude * 180) / Math.PI,
      height: 0,
    }
    if (!Number.isFinite(result.lng) || !Number.isFinite(result.lat)) return null
    return result
  } catch {
    return null
  }
}

function resolvePickCoordinate(event: MouseEventPayload): PickedCoordinate | null {
  const ground = pickEllipsoidCoordinate(event.screen)
  if (ground) return ground
  const lngLat = event.lngLat
  if (!lngLat || !Number.isFinite(lngLat.lng) || !Number.isFinite(lngLat.lat)) return null
  return {
    lng: lngLat.lng,
    lat: lngLat.lat,
    height: typeof lngLat.height === 'number' && Number.isFinite(lngLat.height) ? lngLat.height : 0,
  }
}

function pickCoordinateOnMap(signal: AbortSignal): Promise<PickedCoordinate | null> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(null)
      return
    }
    cancelCoordinatePick?.()
    let settled = false
    let clickToken = ''
    let moveToken = ''

    const finish = (picked: PickedCoordinate | null): void => {
      if (settled) return
      settled = true
      if (clickToken) map.mouseEvent.off(clickToken)
      if (moveToken) map.mouseEvent.off(moveToken)
      window.removeEventListener('keydown', handleKeyDown, true)
      signal.removeEventListener('abort', handleAbort)
      mapEl.classList.remove('is-picking-coordinate')
      coordinatePickHintEl.classList.remove('is-visible')
      if (cancelCoordinatePick === cancel) cancelCoordinatePick = null
      resolve(picked)
    }
    const cancel = (): void => finish(null)
    const handleAbort = (): void => finish(null)
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      finish(null)
    }
    cancelCoordinatePick = cancel
    signal.addEventListener('abort', handleAbort, { once: true })
    window.addEventListener('keydown', handleKeyDown, true)
    mapEl.classList.add('is-picking-coordinate')
    coordinatePickHintEl.classList.add('is-visible')
    setCoordinatePickHint('在地图上点击选择经纬高 · Esc 取消')

    moveToken = map.mouseEvent.move((event) => {
      if (settled) return
      const picked = resolvePickCoordinate(event)
      if (!picked) {
        setCoordinatePickHint('请将鼠标移到地球表面后点击选点 · Esc 取消')
        return
      }
      setCoordinatePickHint(`点击选点 ${picked.lng.toFixed(6)}, ${picked.lat.toFixed(6)} · Esc 取消`)
    })
    clickToken = map.mouseEvent.leftClick((event) => {
      if (settled) return
      const picked = resolvePickCoordinate(event)
      if (!picked) {
        setCoordinatePickHint('此处无法获取经纬度，请点击地球表面 · Esc 取消')
        return
      }
      finish(picked)
    })
  })
}

function configureAtmosphere(pureGlobe = false): void {
  const viewer = map.getViewer()
  // 示例舞台用暗化底图衬托发光对象；纯地球初始化视图则保留 config.js 底图的真实亮度。
  const layers = viewer.imageryLayers
  for (let i = 0; i < layers.length; i += 1) {
    const layer = layers.get(i)
    layer.brightness = pureGlobe ? 1 : 0.42
    layer.saturation = pureGlobe ? 1 : 0.55
    layer.contrast = pureGlobe ? 1 : 1.14
    layer.gamma = pureGlobe ? 1 : 0.9
  }
  viewer.scene.fog.enabled = false
  // 底图瓦片加载需要时间：纯地球初始化视图先用清晰的海蓝色球体兜底，避免新 Viewer 刚出现时看起来是一团黑。
  if (pureGlobe && viewer.scene.globe) viewer.scene.globe.baseColor = Color.fromCssColorString('#1c5f91')
  // 「关闭大气层」是「当前演示」预设的显式选择；用户切换为保持默认时不再强行隐藏。
  if (viewer.scene.skyAtmosphere) viewer.scene.skyAtmosphere.show = initApplied['viewerOptions.skyAtmosphere'] !== false
}

function bindUi(): void {
  runButton.addEventListener('click', () => void executeCurrent())
  resetButton.addEventListener('click', resetCurrentMethod)
  copyButton.addEventListener('click', () => void copyCurrentCode())
  copyInputButton.addEventListener('click', () => void copyExampleInput())
  mapViewButton.addEventListener('click', () => setViewMode('map'))
  formViewButton.addEventListener('click', () => setViewMode('form'))
  initViewButton.addEventListener('click', () => setViewMode('config'))
  initApplyButton.addEventListener('click', () => void executeCurrent())
  initContentEl.addEventListener('input', handleInitControlInput)
  initContentEl.addEventListener('change', handleInitControlInput)
  initContentEl.addEventListener('click', handleInitClick)
  searchInput.addEventListener('input', () => setSearchQuery(searchInput.value))
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      searchInput.value = ''
      setSearchQuery('')
      searchInput.blur()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      methodTreeEl.querySelector<HTMLButtonElement>('.method-item')?.click()
      searchInput.blur()
    }
  })
  window.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement | null
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (event.key === '/' && !typing) {
      event.preventDefault()
      searchInput.focus()
    }
  })
}

async function boot(): Promise<void> {
  try {
    const initialMethod = getMethod(DEFAULT_METHOD_ID) ?? DEMO_METHODS[0]!
    const initialIsInit = initialMethod.id === INIT_METHOD_ID
    map = await createDemoMap(initValuesToCreateMapOptions(initApplied))
    setupMapSurface(initialIsInit ? 'globe' : 'demo')

    methodCountEl.textContent = String(DEMO_METHOD_COUNT)
    headerMethodCountEl.textContent = `${DEMO_METHOD_COUNT} METHODS`
    statMethodCountEl.textContent = String(DEMO_METHOD_COUNT)

    // 默认方法所在的地图核心分类排在第一项：启动时展开其分类、模块与分组。
    expandedCategories.add(initialMethod.categoryId)
    expandedModules.add(initialMethod.moduleId)
    if (initialMethod.groupId) expandedGroups.add(initialMethod.groupId)

    editor = createCodeEditor({
      parent: byId<HTMLDivElement>('editor'),
      initialValue: initialMethod.code,
      onChange: (value) => {
        if (activeMethodId) codeCache.set(activeMethodId, value)
      },
      onExecute: () => void executeCurrent(),
      pickOnMap: pickCoordinateOnMap,
    })

    bindUi()
    renderInitWizard()
    setActiveMethodUi(initialMethod)
    setViewMode(initialIsInit ? 'config' : 'map')
    renderMethodTree()
    await selectMethod(initialMethod.id, { run: true, skipInitRebuild: true })

    window.demo = {
      get map() {
        return map
      },
      getState: () => {
        const method = getMethod(activeMethodId) ?? DEMO_METHODS[0]!
        return {
          activeMethodId,
          activePath: method.id,
          activeTitle: method.title,
          activeCategoryId: method.categoryId,
          activeCategoryTitle: method.categoryTitle,
          activeModuleId: method.moduleId,
          activeModuleAccess: method.moduleAccess,
          activeModuleClassName: method.moduleClassName,
          activeGroupId: method.groupId ?? null,
          activeGroupAccess: method.groupAccess ?? null,
          activeSignature: method.signature,
          activeIndex: method.index,
          // 重建窗口内旧 map 已销毁、新 map 尚未赋值；getState 必须保持可读，供自动化与调试轮询。
          objectCount: map.isDestroyed() ? 0 : countObjects(),
          layerCount: map.isDestroyed() ? 0 : map.layer.list().length,
          mapAlive: !map.isDestroyed(),
          moduleCount: DEMO_MODULE_COUNT,
          groupCount: DEMO_GROUP_COUNT,
          categoryCount: DEMO_CATEGORIES.length,
          methodCount: DEMO_METHOD_COUNT,
          running,
          lastRunStatus,
          lastRunMessage,
          code: editor?.getValue() ?? '',
          viewMode,
          exampleInput: activeExampleInputJson,
          methodIds: DEMO_METHODS.map((item) => item.id),
          exampleIds: DEMO_METHODS.map((item) => item.id),
          initDraft: { ...initDraft },
          initApplied: { ...initApplied },
          initPresetId: activeInitPresetId,
          initDirty: isInitDirty(),
          initParamCount: INIT_PARAMS.length,
          initViewerParamCount: INIT_VIEWER_PARAM_COUNT,
        }
      },
      selectMethod: (id: string) => selectMethod(id),
      selectExample: (id: string) => selectMethod(id),
      setCode: (code: string) => {
        editor?.setValue(code)
        codeCache.set(activeMethodId, code)
      },
      execute: () => executeCurrent(),
      setViewMode: (mode: ViewMode) => setViewMode(mode),
      applyInitConfig: () => applyInitConfig(),
    }

    loadingEl.classList.add('hidden')
    window.__demoReady = true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    window.__demoError = message
    statusTextEl.textContent = `初始化失败：${message}`
    statusTextEl.classList.add('error')
    const loadingText = loadingEl.querySelector('.loading-copy strong')
    if (loadingText) loadingText.textContent = `初始化失败：${message}`
    loadingEl.querySelector<HTMLElement>('.loader-ring')?.remove()
    console.error('[xingshu-atlas] 初始化失败', error)
  }
}

void boot()
