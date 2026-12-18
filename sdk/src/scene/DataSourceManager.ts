import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type {
  DataSourceAddOptions,
  DataSourceFeatureState,
  DataSourceFeatureUpdateOptions,
  DataSourceFeatureInfo,
  DataSourceUpdateOptions,
  EntityInfo,
  EntityUpdatePatch,
  EventHandler,
  EventPayload,
  JsonValue,
  LngLatHeight,
} from '../types/public'
import type { EntityRegistry } from '../entity/EntityRegistry'
import type { EventBus } from '../map/EventBus'
import { cartesianToLngLat } from '../utils/coord'

const SUPPORTED_TYPES = new Set(['geojson', 'czml', 'kml'])
const OBJECT_ID_MARKER = '__xingshuObjectId'

type TaggedDataSource = Cesium.DataSource & {
  __xingshuObjectId?: string
  entities?: Cesium.EntityCollection
}

interface ResolvedFeature {
  loaded: TaggedDataSource
  sourceInfo: EntityInfo
  entity: Cesium.Entity
  index: number
}

interface FeatureOverride {
  selfVisible?: boolean
  name?: string
}

interface PendingRemoteFeatureOp {
  action: 'featureUpdate' | 'featureRemove'
  sourceId: string
  featureIndex: number
  patch?: DataSourceFeatureUpdateOptions
}

/**
 * 数据源管理：geojson/czml/kml。
 * 数据源对象本身进入注册表并参与同步；加载出的要素不进入注册表，
 * 但可通过 getFeature/listFeatures 查询，并可被 mouseEvent.pick 识别。
 * 单要素的显隐/重命名/移除以墓碑方式记录，可随增量同步与全量快照同步。
 */
export class DataSourceManager {
  private readonly featureOverrides = new Map<string, Map<number, FeatureOverride>>()
  private readonly removedFeatureIndexes = new Map<string, Set<number>>()
  private pendingSnapshotStates: DataSourceFeatureState[] = []
  private pendingRemoteOps: PendingRemoteFeatureOp[] = []

  constructor(
    private readonly registry: EntityRegistry,
    private readonly viewer: Cesium.Viewer,
    private readonly bus: EventBus,
    private readonly assertAlive: () => void,
  ) {
    this.bus.on('dataSource:ready', (payload) => {
      if (typeof payload.id === 'string') this.handleSourceReady(payload.id)
    })
    this.bus.on('dataSource:update', (payload) => {
      if (typeof payload.id === 'string') this.resetFeatureState(payload.id)
    })
    this.bus.on('dataSource:remove', (payload) => {
      if (typeof payload.id === 'string') this.resetFeatureState(payload.id)
    })
  }

  add(options: DataSourceAddOptions): string {
    this.assertAlive()
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('dataSource.add 参数必须是对象')
    }
    const source = options as unknown as Record<string, unknown>
    const allowed = new Set(['type', 'url', 'data', 'layerId', 'id', 'selfVisible', 'meta', 'options'])
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) throw new TypeError(`dataSource.add 不支持字段 "${key}"`)
    }
    if (!SUPPORTED_TYPES.has(options.type)) {
      throw new TypeError('dataSource.type 必须是 geojson/czml/kml')
    }
    if (options.url === undefined && options.data === undefined) {
      throw new TypeError('dataSource.add 必须提供 url 或 data')
    }
    if (options.url !== undefined && options.data !== undefined) {
      throw new TypeError('dataSource.add 的 url 与 data 不能同时提供')
    }
    const style: Record<string, unknown> = {}
    if (options.url !== undefined) {
      if (typeof options.url !== 'string' || options.url.length === 0) throw new TypeError('url 必须是非空字符串')
      style.url = options.url
    }
    if (options.data !== undefined) style.data = toJsonValue(options.data, 'dataSource.data')
    if (options.options !== undefined) style.options = toJsonValue(options.options, 'dataSource.options')
    const createOptions: Record<string, unknown> = { style }
    if (options.id !== undefined) createOptions.id = options.id
    if (options.layerId !== undefined) createOptions.layerId = options.layerId
    if (options.selfVisible !== undefined) createOptions.selfVisible = options.selfVisible
    if (options.meta !== undefined) createOptions.meta = options.meta
    return this.registry.createObject(`dataSource:${options.type}`, createOptions)
  }

  get(id: string): EntityInfo | null {
    this.assertAlive()
    const info = this.registry.get(id)
    if (!info || !info.type.startsWith('dataSource:')) return null
    return info
  }

  list(): EntityInfo[] {
    this.assertAlive()
    return this.registry.listByModule('dataSource')
  }

  remove(id: string): void {
    this.assertAlive()
    this.requireDataSource(id)
    this.registry.remove(id)
  }

  /** 更新数据源配置；url/data/options 变化时后台重新加载，不阻塞当前调用 */
  update(id: string, patch: DataSourceUpdateOptions): void {
    this.assertAlive()
    const info = this.requireDataSource(id)
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new TypeError('dataSource.update 参数必须是对象')
    }
    const source = patch as unknown as Record<string, unknown>
    const allowed = new Set(['url', 'data', 'options', 'meta'])
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) throw new TypeError(`dataSource.update 不支持字段 "${key}"`)
    }
    if ('url' in patch && 'data' in patch) {
      throw new TypeError('dataSource.update 的 url 与 data 不能同时提供')
    }
    let nextUrl = info.style.url as string | undefined
    let nextData: JsonValue | undefined = info.style.data
    if ('url' in patch) {
      if (typeof patch.url !== 'string' || patch.url.length === 0) {
        throw new TypeError('dataSource.update.url 必须是非空字符串')
      }
      nextUrl = patch.url
      nextData = undefined
    } else if ('data' in patch) {
      nextData = toJsonValue(patch.data, 'dataSource.data')
      nextUrl = undefined
    }
    let nextOptions: JsonValue | undefined = info.style.options
    if ('options' in patch) {
      nextOptions = patch.options === undefined ? undefined : toJsonValue(patch.options, 'dataSource.options')
    }
    const style: Record<string, unknown> = {}
    if (nextUrl !== undefined) style.url = nextUrl
    if (nextData !== undefined) style.data = nextData
    if (nextOptions !== undefined) style.options = nextOptions
    const update: EntityUpdatePatch = { style: style as EntityUpdatePatch['style'] }
    if ('meta' in patch) update.meta = patch.meta
    this.registry.update(id, update)
  }

  setSelfVisible(id: string, visible: boolean): void {
    this.assertAlive()
    this.requireDataSource(id)
    this.registry.setSelfVisible(id, visible)
  }

  changeLayer(id: string, targetLayerId: string): void {
    this.assertAlive()
    this.requireDataSource(id)
    this.registry.changeLayer(id, targetLayerId)
  }

  /**
   * 查询数据源中加载出的单个要素（只读视图）。
   * 数据源尚未加载完成、要素不存在或已被移除时返回 null。
   */
  getFeature(sourceId: string, featureId: string): DataSourceFeatureInfo | null {
    this.assertAlive()
    const resolved = this.resolveFeature(sourceId, featureId)
    if (!resolved) return null
    return this.buildFeatureInfo(sourceId, resolved.sourceInfo.layerId, resolved.entity, resolved.index)
  }

  /** 列出数据源中加载出的可见要素（只读视图）；数据源尚未加载完成时返回空数组 */
  listFeatures(sourceId: string): DataSourceFeatureInfo[] {
    this.assertAlive()
    const loaded = this.findLoadedSource(sourceId)
    if (!loaded) return []
    const sourceInfo = this.registry.get(sourceId)
    if (!sourceInfo || !sourceInfo.type.startsWith('dataSource:')) return []
    const entities = loaded.entities?.values ?? []
    const result: DataSourceFeatureInfo[] = []
    for (let index = 0; index < entities.length; index += 1) {
      if (this.isRemoved(sourceId, index)) continue
      result.push(this.buildFeatureInfo(sourceId, sourceInfo.layerId, entities[index]!, index))
    }
    return result
  }

  /**
   * 更新单个数据源要素（本端操作，支持增量同步）。
   * 只支持 selfVisible（对应 Cesium Entity.show）与 name；返回是否找到并更新成功。
   */
  updateFeature(sourceId: string, featureId: string, patch: DataSourceFeatureUpdateOptions): boolean {
    this.assertAlive()
    this.validateFeatureUpdatePatch(patch)
    const resolved = this.resolveFeature(sourceId, featureId)
    if (!resolved) return false
    if ('selfVisible' in patch) resolved.entity.show = patch.selfVisible as boolean
    if ('name' in patch) resolved.entity.name = patch.name
    const override = this.getOrCreateOverride(sourceId, resolved.index)
    if ('selfVisible' in patch) override.selfVisible = patch.selfVisible as boolean
    if ('name' in patch) override.name = patch.name as string
    this.emitFeatureUpdate(sourceId, resolved, patch)
    return true
  }

  /** 只读查询后的便捷显隐更新 */
  setFeatureVisible(sourceId: string, featureId: string, visible: boolean): boolean {
    this.assertAlive()
    if (typeof visible !== 'boolean') throw new TypeError('visible 必须是布尔值')
    return this.updateFeature(sourceId, featureId, { selfVisible: visible })
  }

  /**
   * 从数据源业务视图中移除单个要素（底层实体保留为隐藏墓碑，索引保持稳定）。
   * 数据源重新加载（update/importState 重建）后要素会重新生成，移除状态恢复。
   */
  removeFeature(sourceId: string, featureId: string): boolean {
    this.assertAlive()
    const resolved = this.resolveFeature(sourceId, featureId)
    if (!resolved) return false
    const snapshot = this.buildFeatureInfo(sourceId, resolved.sourceInfo.layerId, resolved.entity, resolved.index)
    resolved.entity.show = false
    this.markRemoved(sourceId, resolved.index)
    this.featureOverrides.get(sourceId)?.delete(resolved.index)
    this.bus.emit('dataSource', 'featureRemove', {
      id: featureId,
      sourceId,
      dataSourceId: sourceId,
      featureIndex: resolved.index,
      snapshot,
    })
    return true
  }

  /** @internal 供 MouseEventManager 在拾取时识别数据源生成要素 */
  resolvePickedEntity(entity: Cesium.Entity): DataSourceFeatureInfo | null {
    if (this.viewer.isDestroyed()) return null
    const sources = this.viewer.dataSources
    for (let i = 0; i < sources.length; i += 1) {
      const source = sources.get(i) as TaggedDataSource
      const marker = source[OBJECT_ID_MARKER]
      if (!marker || !source.entities?.contains(entity)) continue
      const sourceInfo = this.registry.get(marker)
      if (!sourceInfo || !sourceInfo.type.startsWith('dataSource:')) continue
      const index = source.entities.values.indexOf(entity)
      if (index < 0 || this.isRemoved(marker, index)) return null
      return this.buildFeatureInfo(marker, sourceInfo.layerId, entity, index)
    }
    return null
  }

  /* ------------------------------------------------------------------ */
  /* 可同步要素状态：导出/导入与远端应用                                  */
  /* ------------------------------------------------------------------ */

  /** @internal 导出当前所有 DataSource 要素的覆盖状态（供 exportState 使用） */
  exportFeatureStates(): DataSourceFeatureState[] {
    const activeSourceIds = new Set(this.registry.listByModule('dataSource').map((info) => info.id))
    const result: DataSourceFeatureState[] = []
    for (const sourceId of activeSourceIds) {
      const overrides = this.featureOverrides.get(sourceId)
      const removed = this.removedFeatureIndexes.get(sourceId)
      if (overrides) {
        for (const [featureIndex, override] of overrides) {
          if (removed?.has(featureIndex)) continue
          const state: DataSourceFeatureState = { sourceId, featureIndex }
          if (override.selfVisible !== undefined) state.selfVisible = override.selfVisible
          if (override.name !== undefined) state.name = override.name
          result.push(state)
        }
      }
      if (removed) {
        for (const featureIndex of removed) {
          result.push({ sourceId, featureIndex, removed: true })
        }
      }
    }
    result.sort((a, b) => (a.sourceId === b.sourceId ? a.featureIndex - b.featureIndex : a.sourceId.localeCompare(b.sourceId)))
    return result
  }

  /** @internal 校验快照中的要素状态，不产生副作用 */
  validateFeatureStates(input: unknown, dataSourceIds: Set<string>): DataSourceFeatureState[] {
    if (input === undefined) return []
    if (!Array.isArray(input)) throw new TypeError('快照 dataSourceFeatures 必须是数组')
    const seen = new Set<string>()
    const result: DataSourceFeatureState[] = []
    for (const raw of input) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new TypeError('快照 dataSourceFeatures 项必须是对象')
      }
      const item = raw as Record<string, unknown>
      for (const key of Object.keys(item)) {
        if (key !== 'sourceId' && key !== 'featureIndex' && key !== 'selfVisible' && key !== 'name' && key !== 'removed') {
          throw new TypeError(`快照 dataSourceFeatures 项不支持字段 "${key}"`)
        }
      }
      if (typeof item.sourceId !== 'string' || !dataSourceIds.has(item.sourceId)) {
        throw new TypeError('快照 dataSourceFeatures 项引用了不存在的 dataSource')
      }
      if (typeof item.featureIndex !== 'number' || !Number.isInteger(item.featureIndex) || item.featureIndex < 0) {
        throw new TypeError('快照 dataSourceFeatures 项缺少非负整数 featureIndex')
      }
      if (item.selfVisible !== undefined && typeof item.selfVisible !== 'boolean') {
        throw new TypeError('快照 dataSourceFeatures.selfVisible 必须是布尔值')
      }
      if (item.name !== undefined && typeof item.name !== 'string') {
        throw new TypeError('快照 dataSourceFeatures.name 必须是字符串')
      }
      if (item.removed !== undefined && typeof item.removed !== 'boolean') {
        throw new TypeError('快照 dataSourceFeatures.removed 必须是布尔值')
      }
      if (item.selfVisible === undefined && item.name === undefined && item.removed !== true) {
        throw new TypeError('快照 dataSourceFeatures 项至少需要 selfVisible/name/removed 之一')
      }
      const key = `${item.sourceId}\u0000${item.featureIndex}`
      if (seen.has(key)) throw new TypeError('快照 dataSourceFeatures 存在重复的 sourceId/featureIndex')
      seen.add(key)
      const state: DataSourceFeatureState = { sourceId: item.sourceId, featureIndex: item.featureIndex }
      if (item.selfVisible !== undefined) state.selfVisible = item.selfVisible
      if (item.name !== undefined) state.name = item.name
      if (item.removed !== undefined) state.removed = item.removed
      result.push(state)
    }
    return result
  }

  /** @internal 导入快照中的要素状态；数据源异步加载完成后应用 */
  importFeatureStates(states: DataSourceFeatureState[]): void {
    if (states.length === 0) return
    this.pendingSnapshotStates.push(...states)
    const sourceIds = new Set(states.map((state) => state.sourceId))
    for (const sourceId of sourceIds) {
      if (this.findLoadedSource(sourceId)) this.flushSnapshotStates(sourceId)
    }
  }

  /** @internal 清空所有要素覆盖/移除状态与待处理队列 */
  resetAllFeatureState(): void {
    this.featureOverrides.clear()
    this.removedFeatureIndexes.clear()
    this.pendingSnapshotStates = []
    this.pendingRemoteOps = []
  }

  /** @internal 应用远端 featureUpdate；数据源未加载时排队 */
  applyRemoteFeatureUpdateByIndex(
    sourceId: string,
    featureIndex: number,
    patch: DataSourceFeatureUpdateOptions,
  ): boolean {
    this.validateFeatureUpdatePatch(patch)
    if (!this.hasRegisteredSource(sourceId)) return false
    const resolved = this.findLoadedEntityByIndex(sourceId, featureIndex)
    if (!resolved) {
      if (!this.findLoadedSource(sourceId)) {
        this.pendingRemoteOps.push({ action: 'featureUpdate', sourceId, featureIndex, patch })
        return true
      }
      return false
    }
    if (this.isRemoved(sourceId, featureIndex)) return false
    return this.updateFeature(sourceId, resolved.entity.id, patch)
  }

  /** @internal 应用远端 featureRemove；数据源未加载时排队 */
  applyRemoteFeatureRemoveByIndex(sourceId: string, featureIndex: number): boolean {
    if (!this.hasRegisteredSource(sourceId)) return false
    const resolved = this.findLoadedEntityByIndex(sourceId, featureIndex)
    if (!resolved) {
      if (!this.findLoadedSource(sourceId)) {
        this.pendingRemoteOps.push({ action: 'featureRemove', sourceId, featureIndex })
        return true
      }
      return false
    }
    if (this.isRemoved(sourceId, featureIndex)) return false
    return this.removeFeature(sourceId, resolved.entity.id)
  }

  on(action: string, handler: EventHandler): string {
    this.assertAlive()
    return this.bus.on(action.includes(':') ? action : `dataSource:${action}`, handler)
  }

  off(token: string): void {
    this.bus.off(token)
  }

  /* ------------------------------------------------------------------ */
  /* 内部实现                                                            */
  /* ------------------------------------------------------------------ */

  private handleSourceReady(sourceId: string): void {
    this.flushSnapshotStates(sourceId)
    this.flushRemoteOps(sourceId)
  }

  private flushSnapshotStates(sourceId: string): void {
    if (this.pendingSnapshotStates.length === 0) return
    const remaining: DataSourceFeatureState[] = []
    for (const state of this.pendingSnapshotStates) {
      if (state.sourceId === sourceId) this.applyFeatureStateSilently(state)
      else remaining.push(state)
    }
    this.pendingSnapshotStates = remaining
  }

  private flushRemoteOps(sourceId: string): void {
    if (this.pendingRemoteOps.length === 0) return
    const remaining: PendingRemoteFeatureOp[] = []
    for (const op of this.pendingRemoteOps) {
      if (op.sourceId !== sourceId) {
        remaining.push(op)
        continue
      }
      if (op.action === 'featureRemove') {
        this.applyFeatureStateSilently({ sourceId, featureIndex: op.featureIndex, removed: true })
      } else if (op.patch) {
        this.applyFeatureStateSilently({
          sourceId,
          featureIndex: op.featureIndex,
          ...(op.patch.selfVisible !== undefined ? { selfVisible: op.patch.selfVisible } : {}),
          ...(op.patch.name !== undefined ? { name: op.patch.name } : {}),
        })
      }
    }
    this.pendingRemoteOps = remaining
  }

  private applyFeatureStateSilently(state: DataSourceFeatureState): void {
    if (this.viewer.isDestroyed()) return
    const resolved = this.findLoadedEntityByIndex(state.sourceId, state.featureIndex)
    if (!resolved) return
    if (state.removed === true) {
      resolved.entity.show = false
      this.markRemoved(state.sourceId, state.featureIndex)
      this.featureOverrides.get(state.sourceId)?.delete(state.featureIndex)
      return
    }
    if (state.selfVisible !== undefined) {
      resolved.entity.show = state.selfVisible
      this.getOrCreateOverride(state.sourceId, state.featureIndex).selfVisible = state.selfVisible
    }
    if (state.name !== undefined) {
      resolved.entity.name = state.name
      this.getOrCreateOverride(state.sourceId, state.featureIndex).name = state.name
    }
  }

  private validateFeatureUpdatePatch(patch: DataSourceFeatureUpdateOptions): void {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new TypeError('dataSource.updateFeature 参数必须是对象')
    }
    const source = patch as unknown as Record<string, unknown>
    const allowed = new Set(['selfVisible', 'name'])
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) throw new TypeError(`dataSource.updateFeature 不支持字段 "${key}"`)
    }
    if ('selfVisible' in patch && typeof patch.selfVisible !== 'boolean') {
      throw new TypeError('dataSource.updateFeature.selfVisible 必须是布尔值')
    }
    if ('name' in patch && typeof patch.name !== 'string') {
      throw new TypeError('dataSource.updateFeature.name 必须是字符串')
    }
    if (!('selfVisible' in patch) && !('name' in patch)) {
      throw new TypeError('dataSource.updateFeature 至少需要 selfVisible/name 之一')
    }
  }

  private emitFeatureUpdate(
    sourceId: string,
    resolved: ResolvedFeature,
    patch: DataSourceFeatureUpdateOptions,
  ): void {
    const data: Omit<EventPayload, 'module' | 'action' | 'timestamp'> = {
      id: resolved.entity.id,
      sourceId,
      dataSourceId: sourceId,
      featureIndex: resolved.index,
      snapshot: this.buildFeatureInfo(sourceId, resolved.sourceInfo.layerId, resolved.entity, resolved.index),
    }
    if ('selfVisible' in patch) data.selfVisible = patch.selfVisible
    if ('name' in patch) data.name = patch.name
    this.bus.emit('dataSource', 'featureUpdate', data)
  }

  private getOrCreateOverride(sourceId: string, index: number): FeatureOverride {
    let overrides = this.featureOverrides.get(sourceId)
    if (!overrides) {
      overrides = new Map()
      this.featureOverrides.set(sourceId, overrides)
    }
    let override = overrides.get(index)
    if (!override) {
      override = {}
      overrides.set(index, override)
    }
    return override
  }

  private markRemoved(sourceId: string, index: number): void {
    let removed = this.removedFeatureIndexes.get(sourceId)
    if (!removed) {
      removed = new Set()
      this.removedFeatureIndexes.set(sourceId, removed)
    }
    removed.add(index)
  }

  private isRemoved(sourceId: string, index: number): boolean {
    return this.removedFeatureIndexes.get(sourceId)?.has(index) ?? false
  }

  private resetFeatureState(sourceId: string): void {
    this.featureOverrides.delete(sourceId)
    this.removedFeatureIndexes.delete(sourceId)
    this.pendingSnapshotStates = this.pendingSnapshotStates.filter((state) => state.sourceId !== sourceId)
    this.pendingRemoteOps = this.pendingRemoteOps.filter((op) => op.sourceId !== sourceId)
  }

  private hasRegisteredSource(sourceId: string): boolean {
    const info = this.registry.get(sourceId)
    return !!info && info.type.startsWith('dataSource:')
  }

  private findLoadedSource(sourceId: string): TaggedDataSource | null {
    const sources = this.viewer.dataSources
    for (let i = 0; i < sources.length; i += 1) {
      const source = sources.get(i) as TaggedDataSource
      if (source[OBJECT_ID_MARKER] === sourceId) return source
    }
    return null
  }

  private resolveFeature(sourceId: string, featureId: string): ResolvedFeature | null {
    if (this.viewer.isDestroyed()) return null
    const loaded = this.findLoadedSource(sourceId)
    if (!loaded) return null
    const sourceInfo = this.registry.get(sourceId)
    if (!sourceInfo || !sourceInfo.type.startsWith('dataSource:')) return null
    const entity = loaded.entities?.getById(featureId)
    if (!entity) return null
    const index = loaded.entities?.values.indexOf(entity) ?? -1
    if (index < 0 || this.isRemoved(sourceId, index)) return null
    return { loaded, sourceInfo, entity, index }
  }

  private findLoadedEntityByIndex(
    sourceId: string,
    featureIndex: number,
  ): { loaded: TaggedDataSource; sourceInfo: EntityInfo; entity: Cesium.Entity } | null {
    if (this.viewer.isDestroyed()) return null
    if (!Number.isInteger(featureIndex) || featureIndex < 0) return null
    const loaded = this.findLoadedSource(sourceId)
    if (!loaded) return null
    const sourceInfo = this.registry.get(sourceId)
    if (!sourceInfo || !sourceInfo.type.startsWith('dataSource:')) return null
    const entity = (loaded.entities?.values ?? [])[featureIndex]
    if (!entity) return null
    return { loaded, sourceInfo, entity }
  }

  private buildFeatureInfo(
    sourceId: string,
    layerId: string,
    entity: Cesium.Entity,
    featureIndex: number,
  ): DataSourceFeatureInfo {
    let position: LngLatHeight | undefined
    try {
      const cartesian = entity.position?.getValue(this.viewer.clock.currentTime)
      if (cartesian) position = cartesianToLngLat(cartesian)
    } catch {
      // 动态位置属性在部分时间点无值，保持 position 为空
    }
    const name = typeof entity.name === 'string' && entity.name.length > 0 ? entity.name : undefined
    const style: Record<string, string> = { dataSourceId: sourceId }
    if (name !== undefined) style.name = name
    return {
      id: entity.id,
      type: 'dataSource:feature',
      layerId,
      selfVisible: entity.show !== false,
      ...(position ? { position } : {}),
      style,
      dataSourceId: sourceId,
      ...(name !== undefined ? { name } : {}),
      featureIndex,
    }
  }

  private requireDataSource(id: string): EntityInfo {
    const info = this.registry.get(id)
    if (!info) throw new Error(`对象 "${id}" 不存在`)
    if (!info.type.startsWith('dataSource:')) throw new Error(`对象 "${id}" 不是 dataSource 类型`)
    return info
  }
}
