import * as Cesium from 'cesium'
import { normalizeMeta, toJsonValue } from '../common/json'
import type { IdGenerator } from '../common/id'
import type { EventBus } from '../map/EventBus'
import type { Config } from '../map/Config'
import type {
  ClusterInfo,
  ClusterOptions,
  EventHandler,
  JsonValue,
  LayerAddOptions,
  LayerInfo,
  LayerRecord,
} from '../types/public'
import type { EntityRegistry } from '../entity/EntityRegistry'

export interface LayerManagerContext {
  viewer: Cesium.Viewer
  bus: EventBus
  config: Config
  ids: IdGenerator
  assertAlive: () => void
  getRegistry: () => EntityRegistry
}

interface LayerState {
  record: LayerRecord
  dataSource: Cesium.CustomDataSource
  clustering: ClusterInfo
  objectIds: Set<string>
  addPromise: Promise<unknown>
  removed: boolean
}

const DEFAULT_CLUSTERING: ClusterInfo = Object.freeze({
  enabled: false,
  pixelRange: 20,
  minimumClusterSize: 2,
  clusterBillboards: true,
  clusterLabels: true,
  clusterPoints: true,
  show: true,
})

/** 图层管理：平铺逻辑图层，显隐通过各图层 CustomDataSource.show 实现 */
export class LayerManager {
  private readonly layers = new Map<string, LayerState>()
  private mainLayerId: string | null = null
  private readonly ctx: LayerManagerContext

  constructor(ctx: LayerManagerContext) {
    this.ctx = ctx
    // 初始化默认图层并设为主图层（同步创建，不依赖异步步骤）
    const record: LayerRecord = {
      id: ctx.ids.next('layer'),
      name: '默认图层',
      description: '',
      visible: true,
      meta: {},
      order: 0,
    }
    const state = this.createState(record)
    this.layers.set(record.id, state)
    this.mainLayerId = record.id
  }

  /* ----------------------------- 查询 ----------------------------- */

  getMain(): string {
    this.ctx.assertAlive()
    return this.mainLayerId as string
  }

  get(layerId: string): LayerInfo | null {
    this.ctx.assertAlive()
    const state = this.layers.get(layerId)
    return state ? cloneRecord(state.record) : null
  }

  list(): LayerInfo[] {
    this.ctx.assertAlive()
    return this.sortedStates().map((state) => cloneRecord(state.record))
  }

  getEntities(layerId: string): ReturnType<EntityRegistry['listByLayer']> {
    this.ctx.assertAlive()
    this.requireState(layerId)
    return this.ctx.getRegistry().listByLayer(layerId)
  }

  getMeta(layerId: string): JsonValue {
    this.ctx.assertAlive()
    return cloneMeta(this.requireState(layerId).record.meta)
  }

  getClustering(layerId: string): ClusterInfo {
    this.ctx.assertAlive()
    return cloneClustering(this.requireState(layerId).clustering)
  }

  /* ----------------------------- 增删改 --------------------------- */

  add(options: LayerAddOptions = {}): string {
    this.ctx.assertAlive()
    if (this.layers.size >= this.ctx.config.get('maxLayers')) {
      throw new Error(`图层数量已达上限 ${this.ctx.config.get('maxLayers')}`)
    }
    const id = options.id ?? this.ctx.ids.next('layer')
    if (typeof id !== 'string' || id.length === 0) throw new TypeError('图层 id 必须是非空字符串')
    if (this.layers.has(id)) throw new Error(`图层 id "${id}" 已存在`)

    const order = this.nextOrder()
    const meta = options.meta === undefined ? ({} as JsonValue) : normalizeMeta(options.meta, 'layer.meta')
    if (options.visible !== undefined && typeof options.visible !== 'boolean') {
      throw new TypeError('layer.visible 必须是布尔值')
    }
    const record: LayerRecord = {
      id,
      name: options.name === undefined ? `图层 ${order + 1}` : validateName(options.name, 'name'),
      description: options.description === undefined ? '' : validateText(options.description, 'description'),
      visible: options.visible === undefined ? true : options.visible,
      meta: meta as JsonValue,
      order,
    }
    const state = this.createState(record)
    this.layers.set(record.id, state)
    this.ctx.bus.emit('layer', 'add', {
      id: record.id,
      snapshot: cloneRecord(record),
      clustering: cloneClustering(state.clustering),
    })
    return id
  }

  remove(layerId: string): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    if (layerId === this.mainLayerId) {
      throw new Error('主图层不可直接删除，请先通过 setMain 切换主图层')
    }
    if (this.layers.size <= 1) {
      throw new Error('至少需要保留一个图层，无法删除最后一个图层')
    }
    const snapshot = cloneRecord(state.record)
    const ids = [...state.objectIds]
    const registry = this.ctx.getRegistry()
    for (const id of ids) {
      if (registry.has(id)) registry.remove(id)
    }
    this.removeStateSilent(state)
    this.layers.delete(layerId)
    this.ctx.bus.emit('layer', 'remove', { id: layerId, snapshot })
  }

  clear(layerId: string): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    const snapshot = cloneRecord(state.record)
    const ids = [...state.objectIds]
    const registry = this.ctx.getRegistry()
    for (const id of ids) {
      if (registry.has(id)) registry.remove(id)
    }
    this.ctx.bus.emit('layer', 'clear', { id: layerId, snapshot })
  }

  setMain(layerId: string): void {
    this.ctx.assertAlive()
    this.requireState(layerId)
    if (this.mainLayerId === layerId) return
    const previous = this.mainLayerId as string
    this.mainLayerId = layerId
    this.ctx.bus.emit('layer', 'mainChange', {
      id: layerId,
      snapshot: cloneRecord(this.layers.get(layerId)!.record),
      previousMainLayerId: previous,
    })
  }

  setVisible(layerId: string, visible: boolean): void {
    this.ctx.assertAlive()
    if (typeof visible !== 'boolean') throw new TypeError('visible 必须是布尔值')
    const state = this.requireState(layerId)
    if (state.record.visible === visible) return
    const start = now()
    state.record.visible = visible
    state.dataSource.show = visible
    this.ctx.getRegistry().applyLayerVisibility(layerId, visible)
    const threshold = this.ctx.config.get('visibilitySwitchThresholdMs')
    const elapsed = now() - start
    if (threshold > 0 && elapsed > threshold) {
      console.warn(`[xingshu-sdk] 图层 ${layerId} 显隐切换耗时 ${elapsed.toFixed(1)}ms，超过阈值 ${threshold}ms`)
    }
    this.ctx.bus.emit('layer', 'visibilityChange', {
      id: layerId,
      layerId,
      visible,
      snapshot: cloneRecord(state.record),
    })
  }

  hide(layerId: string): void {
    this.setVisible(layerId, false)
  }

  show(layerId: string): void {
    this.setVisible(layerId, true)
  }

  rename(layerId: string, name: string, description?: string): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    state.record.name = validateName(name, 'name')
    if (description !== undefined) state.record.description = validateText(description, 'description')
    this.ctx.bus.emit('layer', 'rename', { id: layerId, snapshot: cloneRecord(state.record) })
  }

  setClustering(layerId: string, options: ClusterOptions): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    const next = normalizeClustering(options, state.clustering)
    this.applyClusteringState(state, next)
    state.clustering = next
    this.ctx.bus.emit('layer', 'clusteringChange', {
      id: layerId,
      layerId,
      snapshot: cloneClustering(next),
      clustering: cloneClustering(next),
    })
  }

  moveUp(layerId: string): void {
    this.moveByOffset(layerId, -1, 'moveUp')
  }

  moveDown(layerId: string): void {
    this.moveByOffset(layerId, 1, 'moveDown')
  }

  private moveByOffset(layerId: string, offset: -1 | 1, action: 'moveUp' | 'moveDown'): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    const sorted = this.sortedStates()
    const index = sorted.indexOf(state)
    const target = sorted[index + offset]
    if (!target) return
    const temp = state.record.order
    state.record.order = target.record.order
    target.record.order = temp
    this.ctx.bus.emit('layer', action, { id: layerId, snapshot: cloneRecord(state.record) })
  }

  setMeta(layerId: string, meta: unknown): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    if (meta === undefined) throw new TypeError('meta 不能是 undefined')
    state.record.meta = toJsonValue<JsonValue>(meta, 'layer.meta')
    this.emitMeta(layerId, state)
  }

  setMetaKey(layerId: string, key: string, value: unknown): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    if (typeof key !== 'string' || key.length === 0) throw new TypeError('meta key 必须是非空字符串')
    const base = state.record.meta
    if (typeof base !== 'object' || base === null || Array.isArray(base)) {
      throw new Error('当前 meta 不是对象，无法按 key 更新')
    }
    const next = { ...(base as Record<string, JsonValue>) }
    next[key] = toJsonValue<JsonValue>(value, `layer.meta.${key}`)
    state.record.meta = next
    this.emitMeta(layerId, state)
  }

  deleteMetaKey(layerId: string, key: string): void {
    this.ctx.assertAlive()
    const state = this.requireState(layerId)
    const base = state.record.meta
    if (typeof base !== 'object' || base === null || Array.isArray(base)) return
    if (!(key in base)) return
    const next = { ...(base as Record<string, JsonValue>) }
    delete next[key]
    state.record.meta = next
    this.emitMeta(layerId, state)
  }

  private emitMeta(layerId: string, state: LayerState): void {
    this.ctx.bus.emit('layer', 'metaChange', { id: layerId, snapshot: cloneRecord(state.record) })
  }

  moveEntity(entityId: string, targetLayerId: string): void {
    this.ctx.assertAlive()
    this.ctx.getRegistry().changeLayer(entityId, targetLayerId)
  }

  /* ----------------------------- 内部使用 ------------------------- */

  /** @internal 供 Registry 解析实体绑定图层 */
  resolveForBind(layerId: string | null | undefined, entityId: string): string {
    if (layerId === undefined || layerId === null || layerId === '') return this.mainLayerId as string
    if (!this.layers.has(layerId)) {
      console.warn(`id为${entityId}的实体绑定的图层不存在,默认绑定为主图层${this.mainLayerId}`)
      return this.mainLayerId as string
    }
    return layerId
  }

  /** @internal */
  requireState(layerId: string): LayerState {
    const state = this.layers.get(layerId)
    if (!state) throw new Error(`图层 "${layerId}" 不存在`)
    return state
  }

  /** @internal */
  getDataSource(layerId: string): Cesium.CustomDataSource | undefined {
    return this.layers.get(layerId)?.dataSource
  }

  /** @internal */
  addObjectRef(layerId: string, objectId: string): void {
    const state = this.requireState(layerId)
    state.objectIds.add(objectId)
  }

  /** @internal */
  removeObjectRef(layerId: string, objectId: string): void {
    this.layers.get(layerId)?.objectIds.delete(objectId)
  }

  /** @internal */
  getObjectIds(layerId: string): string[] {
    const state = this.layers.get(layerId)
    return state ? [...state.objectIds] : []
  }

  /** @internal */
  getObjectCount(layerId: string): number {
    return this.layers.get(layerId)?.objectIds.size ?? 0
  }

  /** @internal */
  isVisible(layerId: string): boolean {
    return this.layers.get(layerId)?.record.visible ?? false
  }

  /** @internal 校验待导入的图层记录（不产生副作用） */
  validateImportRecords(records: unknown, mainLayerId: unknown): LayerRecord[] {
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('导入状态至少需要一个图层')
    }
    if (typeof mainLayerId !== 'string' || mainLayerId.length === 0) {
      throw new Error('导入状态缺少 mainLayerId')
    }
    const seen = new Set<string>()
    const normalized = records.map((item) => {
      const record = normalizeLayerRecord(item as LayerRecord)
      if (seen.has(record.id)) throw new Error(`导入状态存在重复图层 id "${record.id}"`)
      seen.add(record.id)
      return record
    })
    if (!seen.has(mainLayerId)) throw new Error(`导入状态的主图层 "${mainLayerId}" 不存在`)
    return normalized
  }

  /** @internal 校验并解析聚合配置（未提供的字段使用默认值） */
  validateClustering(input: unknown): ClusterInfo {
    return normalizeClustering(input, DEFAULT_CLUSTERING)
  }

  /** @internal 清空全部图层与数据源（不触发事件，供 importState / destroy 使用） */
  clearAllSilent(): void {
    for (const state of this.layers.values()) {
      state.objectIds.clear()
      this.removeStateSilent(state)
    }
    this.layers.clear()
    this.mainLayerId = ''
  }

  /** @internal 用给定记录重建图层（不触发事件） */
  replaceAllSilent(records: LayerRecord[], mainLayerId: string): void {
    for (const state of this.layers.values()) {
      this.removeStateSilent(state)
    }
    this.layers.clear()
    const sorted = [...records].sort((a, b) => a.order - b.order)
    if (sorted.length === 0) throw new Error('导入状态至少需要一个图层')
    let foundMain = false
    for (const input of sorted) {
      const record = normalizeLayerRecord(input)
      if (this.layers.has(record.id)) throw new Error(`导入状态存在重复图层 id "${record.id}"`)
      if (record.id === mainLayerId) foundMain = true
      const state = this.createState(record)
      this.layers.set(record.id, state)
    }
    if (!foundMain) throw new Error(`导入状态的主图层 "${mainLayerId}" 不存在`)
    this.mainLayerId = mainLayerId
  }

  /** @internal 创建导入图层 */
  addImportedSilent(recordInput: LayerRecord): void {
    const record = normalizeLayerRecord(recordInput)
    if (this.layers.has(record.id)) throw new Error(`图层 id "${record.id}" 已存在`)
    this.layers.set(record.id, this.createState(record))
  }

  /** @internal 应用远端图层新增（保留原始 order/id，并触发 layer:add） */
  addFromSnapshot(recordInput: LayerRecord, clusteringInput?: unknown): void {
    this.ctx.assertAlive()
    if (this.layers.size >= this.ctx.config.get('maxLayers')) {
      throw new Error(`图层数量已达上限 ${this.ctx.config.get('maxLayers')}`)
    }
    const record = normalizeLayerRecord(recordInput)
    if (this.layers.has(record.id)) throw new Error(`图层 id "${record.id}" 已存在`)
    const state = this.createState(record)
    if (clusteringInput !== undefined) {
      const cluster = normalizeClustering(clusteringInput, state.clustering)
      this.applyClusteringState(state, cluster)
      state.clustering = cluster
    }
    this.layers.set(record.id, state)
    this.ctx.bus.emit('layer', 'add', {
      id: record.id,
      snapshot: cloneRecord(record),
      clustering: cloneClustering(state.clustering),
    })
  }

  /** @internal */
  setMainSilent(layerId: string): void {
    if (!this.layers.has(layerId)) throw new Error(`图层 "${layerId}" 不存在`)
    this.mainLayerId = layerId
  }

  /** @internal */
  setVisibleSilent(layerId: string, visible: boolean): void {
    const state = this.requireState(layerId)
    state.record.visible = visible
    state.dataSource.show = visible
  }

  /** @internal 应用聚合配置（不触发事件，供 importState 使用） */
  setClusteringSilent(layerId: string, options: unknown): void {
    const state = this.requireState(layerId)
    const next = normalizeClustering(options, state.clustering)
    this.applyClusteringState(state, next)
    state.clustering = next
  }

  /** @internal */
  dispose(): void {
    this.clearAllSilent()
    this.mainLayerId = ''
  }

  /** @internal 等待已创建的图层数据源注册到 Viewer（Cesium DataSourceCollection.add 是异步的） */
  async whenReady(): Promise<void> {
    const pending = [...this.layers.values()].map((state) => state.addPromise)
    await Promise.allSettled(pending)
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(normalizeEventName('layer', action), handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  private createState(record: LayerRecord): LayerState {
    const dataSource = new Cesium.CustomDataSource(record.id)
    // 数据源 name 固定使用图层 id，便于与图层记录稳定关联（图层重命名不影响）
    dataSource.name = record.id
    dataSource.show = record.visible
    const addPromise = this.ctx.viewer.dataSources.add(dataSource)
    const state: LayerState = {
      record,
      dataSource,
      clustering: { ...DEFAULT_CLUSTERING },
      objectIds: new Set(),
      addPromise,
      removed: false,
    }
    this.applyClusteringState(state, state.clustering)
    // DataSourceCollection.add 通过 Promise.resolve().then 加入集合：
    // 若同一同步 tick 内图层被删除，需在加入后立即撤销，避免残留数据源。
    addPromise
      .then(() => {
        if (state.removed && !this.ctx.viewer.isDestroyed()) {
          this.ctx.viewer.dataSources.remove(dataSource, true)
        }
      })
      .catch((error: unknown) => {
        console.error('[xingshu-sdk] 添加图层数据源失败', error)
      })
    return state
  }

  private applyClusteringState(state: LayerState, clustering: ClusterInfo): void {
    const target = state.dataSource.clustering
    target.enabled = clustering.enabled
    target.pixelRange = clustering.pixelRange
    target.minimumClusterSize = clustering.minimumClusterSize
    target.clusterBillboards = clustering.clusterBillboards
    target.clusterLabels = clustering.clusterLabels
    target.clusterPoints = clustering.clusterPoints
    target.show = clustering.show
  }

  private removeStateSilent(state: LayerState): void {
    state.removed = true
    if (this.ctx.viewer.isDestroyed()) return
    try {
      this.ctx.viewer.dataSources.remove(state.dataSource, true)
    } catch {
      // 数据源尚未加入（等待微任务）时由 addPromise 回调兜底移除
    }
  }

  private sortedStates(): LayerState[] {
    return [...this.layers.values()].sort((a, b) => a.record.order - b.record.order)
  }

  private nextOrder(): number {
    let max = -1
    for (const state of this.layers.values()) max = Math.max(max, state.record.order)
    return max + 1
  }

}

function normalizeEventName(module: string, action: string): string {
  return action.includes(':') ? action : `${module}:${action}`
}

function cloneRecord(record: LayerRecord): LayerInfo {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    visible: record.visible,
    meta: cloneMeta(record.meta),
    order: record.order,
  }
}

function cloneMeta(meta: JsonValue): JsonValue {
  return meta === undefined ? meta : toJsonValue<JsonValue>(meta, 'layer.meta')
}

function validateName(name: unknown, label: string): string {
  if (typeof name !== 'string' || name.trim().length === 0) throw new TypeError(`图层 ${label} 必须是非空字符串`)
  return name
}

function validateText(text: unknown, label: string): string {
  if (typeof text !== 'string') throw new TypeError(`图层 ${label} 必须是字符串`)
  return text
}

function cloneClustering(clustering: ClusterInfo): ClusterInfo {
  return { ...clustering }
}

const CLUSTER_KEYS = new Set([
  'enabled',
  'pixelRange',
  'minimumClusterSize',
  'clusterBillboards',
  'clusterLabels',
  'clusterPoints',
  'show',
])

function normalizeClustering(input: unknown, base: ClusterInfo): ClusterInfo {
  if (input === undefined || input === null) return { ...base }
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('聚合配置必须是对象')
  }
  const source = input as Record<string, unknown>
  for (const key of Object.keys(source)) {
    if (!CLUSTER_KEYS.has(key)) throw new TypeError(`聚合配置不支持字段 "${key}"`)
  }
  const result: ClusterInfo = { ...base }
  for (const key of ['enabled', 'clusterBillboards', 'clusterLabels', 'clusterPoints', 'show'] as const) {
    const value = source[key]
    if (value === undefined) continue
    if (typeof value !== 'boolean') throw new TypeError(`聚合配置 ${key} 必须是布尔值`)
    result[key] = value
  }
  if (source.pixelRange !== undefined) {
    const value = source.pixelRange
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new TypeError('聚合配置 pixelRange 必须是非负有限数字')
    }
    result.pixelRange = value
  }
  if (source.minimumClusterSize !== undefined) {
    const value = source.minimumClusterSize
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 2) {
      throw new TypeError('聚合配置 minimumClusterSize 必须是 >= 2 的整数')
    }
    result.minimumClusterSize = value
  }
  return result
}

function normalizeLayerRecord(input: LayerRecord): LayerRecord {
  if (!input || typeof input !== 'object') throw new TypeError('图层记录必须是对象')
  if (typeof input.id !== 'string' || input.id.length === 0) throw new TypeError('图层记录缺少 id')
  if (typeof input.order !== 'number' || !Number.isFinite(input.order)) {
    throw new TypeError(`图层 ${input.id} 的 order 必须是有限数字`)
  }
  return {
    id: input.id,
    name: validateName(input.name, 'name'),
    description: validateText(input.description ?? '', 'description'),
    visible: input.visible !== false,
    meta: (normalizeMeta(input.meta, 'layer.meta') ?? {}) as JsonValue,
    order: input.order,
  }
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}
