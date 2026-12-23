import * as Cesium from 'cesium'
import { createViewerInstance } from '../bootstrap/viewer'
import { IdGenerator, normalizeClientId } from '../common/id'
import { toJsonValue } from '../common/json'
import { EntityRegistry } from '../entity/EntityRegistry'
import { TILESET_TYPE_DEFINITIONS } from '../entity/asyncTypeDefinitions'
import { DATA_SOURCE_TYPE_DEFINITIONS } from '../entity/dataSourceDefinitions'
import { PRIMITIVE_TYPE_DEFINITIONS } from '../entity/primitiveDefinitions'
import { PrimitiveManager } from '../entity/PrimitiveManager'
import { LayerManager } from '../layer/LayerManager'
import { MouseEventManager } from '../mouse/MouseEventManager'
import { RawDrawers } from '../raw/RawDrawers'
import { AtmosphereManager } from '../scene/AtmosphereManager'
import { CameraManager } from '../scene/CameraManager'
import { ClockManager } from '../scene/ClockManager'
import { DataSourceManager } from '../scene/DataSourceManager'
import { FogManager } from '../scene/FogManager'
import { ImageryManager } from '../scene/ImageryManager'
import { LightingManager } from '../scene/LightingManager'
import { PostProcessManager } from '../scene/PostProcessManager'
import { SceneEventManager } from '../scene/SceneEventManager'
import { ShadowManager } from '../scene/ShadowManager'
import { SkyboxManager } from '../scene/SkyboxManager'
import { TerrainManager } from '../scene/TerrainManager'
import { TilesetManager } from '../scene/TilesetManager'
import type { SceneContext } from '../scene/context'
import type {
  ChangeMessage,
  ClusterInfo,
  ClusterOptions,
  ContentModule,
  CreateMapOptions,
  DataSourceFeatureInfo,
  DataSourceFeatureUpdateOptions,
  EntityDescriptor,
  EntityUpdatePatch,
  EventHandler,
  EventPayload,
  ExportState,
  LayerRecord,
  MapConfig,
} from '../types/public'
import { SDK_SCHEMA_VERSION } from '../types/public'
import { MapUtils } from '../utils/MapUtils'
import { Config } from './Config'
import { EventBus } from './EventBus'

const CONTENT_MODULES: readonly ContentModule[] = ['layer', 'entity', 'primitive', 'tileset', 'dataSource']

const SYNC_ACTIONS: Record<ContentModule, ReadonlySet<string>> = {
  layer: new Set([
    'add',
    'remove',
    'rename',
    'visibilityChange',
    'mainChange',
    'clear',
    'moveUp',
    'moveDown',
    'metaChange',
    'clusteringChange',
    'batchAdd',
    'batchRemove',
  ]),
  entity: new Set(['add', 'remove', 'update', 'layerChange', 'selfVisibleChange', 'batchAdd', 'batchRemove']),
  primitive: new Set(['add', 'remove', 'update', 'layerChange', 'selfVisibleChange', 'batchAdd', 'batchRemove']),
  tileset: new Set(['add', 'remove', 'update', 'layerChange', 'selfVisibleChange', 'batchAdd', 'batchRemove']),
  dataSource: new Set([
    'add',
    'remove',
    'update',
    'layerChange',
    'selfVisibleChange',
    'featureUpdate',
    'featureRemove',
    'batchAdd',
    'batchRemove',
  ]),
}

interface AliveState {
  alive: boolean
}

/**
 * 星枢 Cesium SDK 唯一门面。
 * 通过 createMap() 异步创建（Viewer 就绪后返回），之后所有内容操作均为同步。
 */
export class CesiumMap {
  readonly layer: LayerManager
  readonly entity: EntityRegistry
  readonly primitive: PrimitiveManager
  readonly tileset: TilesetManager
  readonly dataSource: DataSourceManager
  readonly mouseEvent: MouseEventManager
  readonly raw: RawDrawers
  readonly imagery: ImageryManager
  readonly terrain: TerrainManager
  readonly skybox: SkyboxManager
  readonly lighting: LightingManager
  readonly atmosphere: AtmosphereManager
  readonly fog: FogManager
  readonly shadow: ShadowManager
  readonly postProcess: PostProcessManager
  readonly camera: CameraManager
  readonly clock: ClockManager
  readonly sceneEvent: SceneEventManager
  readonly utils: MapUtils

  private readonly viewer: Cesium.Viewer
  private readonly bus: EventBus
  private readonly config: Config
  private readonly clientId: string
  private readonly alive: AliveState
  private readonly disposers: Array<() => void>
  private readonly assertAlive: () => void
  private readonly changeListeners = new Map<string, (message: ChangeMessage) => void>()
  private changeSeq = 0
  private suppressChangeDepth = 0

  private constructor(init: {
    viewer: Cesium.Viewer
    bus: EventBus
    config: Config
    clientId: string
    alive: AliveState
    layer: LayerManager
    entity: EntityRegistry
    dataSource: DataSourceManager
    sceneContext: SceneContext
    mouseEvent: MouseEventManager
    raw: RawDrawers
    disposers: Array<() => void>
  }) {
    this.viewer = init.viewer
    this.bus = init.bus
    this.config = init.config
    this.clientId = init.clientId
    this.alive = init.alive
    this.disposers = init.disposers
    this.assertAlive = () => {
      if (!this.alive.alive) throw new Error('地图实例已销毁，无法继续操作')
    }
    this.layer = init.layer
    this.entity = init.entity
    this.primitive = new PrimitiveManager(init.entity, init.bus, this.assertAlive)
    this.tileset = new TilesetManager(init.entity, init.bus, init.viewer, this.assertAlive)
    this.dataSource = init.dataSource
    this.mouseEvent = init.mouseEvent
    this.raw = init.raw
    this.imagery = new ImageryManager(init.sceneContext)
    this.terrain = new TerrainManager(init.sceneContext)
    this.skybox = new SkyboxManager(init.sceneContext)
    this.lighting = new LightingManager(init.sceneContext)
    this.atmosphere = new AtmosphereManager(init.sceneContext)
    this.fog = new FogManager(init.sceneContext)
    this.shadow = new ShadowManager(init.sceneContext)
    this.postProcess = new PostProcessManager(init.sceneContext)
    this.camera = new CameraManager(init.sceneContext)
    this.clock = new ClockManager(init.sceneContext)
    this.sceneEvent = new SceneEventManager(init.sceneContext)
    this.utils = new MapUtils(init.viewer, this.assertAlive)

    for (const module of CONTENT_MODULES) {
      this.bus.on(`${module}:*`, (payload) => this.handleChangeEvent(payload))
    }
  }

  /** @internal */
  static async create(options: CreateMapOptions): Promise<CesiumMap> {
    if (!options || typeof options !== 'object') throw new TypeError('createMap 参数必须是对象')
    if (options.container === undefined || options.container === null) throw new Error('createMap 缺少 container')
    const clientId = normalizeClientId(options.clientId)
    const config = new Config(options.config)
    const ids = new IdGenerator(clientId)
    const bus = new EventBus()
    const viewer = createViewerInstance(options.container, {
      cesiumBaseUrl: options.cesiumBaseUrl,
      viewerOptions: options.viewerOptions,
    })
    const alive: AliveState = { alive: true }
    const assertAlive = (): void => {
      if (!alive.alive) throw new Error('地图实例已销毁，无法继续操作')
    }
    const disposers: Array<() => void> = []
    const sceneContext: SceneContext = {
      viewer,
      bus,
      config,
      ids,
      assertAlive,
      onDestroy: (dispose) => {
        disposers.push(dispose)
      },
    }

    let entity!: EntityRegistry
    const layer = new LayerManager({
      viewer,
      bus,
      config,
      ids,
      assertAlive,
      getRegistry: () => entity,
    })
    entity = new EntityRegistry({
      viewer,
      bus,
      config,
      ids,
      layer,
      assertAlive,
    })
    for (const definition of TILESET_TYPE_DEFINITIONS) entity.registerDefinition(definition)
    for (const definition of DATA_SOURCE_TYPE_DEFINITIONS) entity.registerDefinition(definition)
    for (const definition of PRIMITIVE_TYPE_DEFINITIONS) entity.registerDefinition(definition)

    const dataSourceManager = new DataSourceManager(entity, viewer, bus, assertAlive)
    const mouseEvent = new MouseEventManager(viewer, entity, layer, assertAlive, (pickedEntity) =>
      dataSourceManager.resolvePickedEntity(pickedEntity),
    )
    const raw = new RawDrawers(viewer, entity, ids, assertAlive)
    disposers.push(() => mouseEvent.destroy())

    const map = new CesiumMap({
      viewer,
      bus,
      config,
      clientId,
      alive,
      layer,
      entity,
      dataSource: dataSourceManager,
      sceneContext,
      mouseEvent,
      raw,
      disposers,
    })
    // Cesium DataSourceCollection.add 是异步加入；等待默认图层数据源就绪后再返回，
    // 保证 createMap resolve 后拿到的地图立即可渲染/拾取。
    await layer.whenReady()
    return map
  }

  /* ------------------------------------------------------------------ */
  /* 生命周期与逃生通道                                                  */
  /* ------------------------------------------------------------------ */

  getViewer(): Cesium.Viewer {
    this.assertAlive()
    return this.viewer
  }

  ready(): Promise<void> {
    this.assertAlive()
    return Promise.resolve()
  }

  setConfig(config: Partial<MapConfig>): void {
    this.assertAlive()
    this.config.set(config)
  }

  getConfig(): MapConfig {
    this.assertAlive()
    return this.config.snapshot()
  }

  isDestroyed(): boolean {
    return !this.alive.alive
  }

  destroy(): void {
    if (!this.alive.alive) {
      console.error('[xingshu-sdk] 地图实例已销毁，忽略重复 destroy()')
      return
    }
    for (const dispose of this.disposers.reverse()) {
      try {
        dispose()
      } catch (error) {
        console.error('[xingshu-sdk] 清理资源失败', error)
      }
    }
    this.changeListeners.clear()
    this.bus.clear()
    try {
      this.entity.clearAllSilent()
    } catch (error) {
      console.error('[xingshu-sdk] 清理对象失败', error)
    }
    try {
      this.layer.dispose()
    } catch (error) {
      console.error('[xingshu-sdk] 清理图层失败', error)
    }
    try {
      if (!this.viewer.isDestroyed()) this.viewer.destroy()
    } catch (error) {
      console.error('[xingshu-sdk] 销毁 Viewer 失败', error)
    }
    this.alive.alive = false
  }

  /* ------------------------------------------------------------------ */
  /* 事件                                                                */
  /* ------------------------------------------------------------------ */

  on(event: string, handler: EventHandler): string {
    this.assertAlive()
    return this.bus.on(event, handler)
  }

  off(token: string): void {
    this.assertAlive()
    this.bus.off(token)
    this.changeListeners.delete(token)
  }

  onAny(handler: EventHandler): string {
    this.assertAlive()
    return this.bus.onAny(handler)
  }

  offAny(token: string): void {
    this.assertAlive()
    this.bus.off(token)
  }

  batch<T>(fn: () => T): T {
    this.assertAlive()
    return this.bus.batch(fn)
  }

  /** 订阅本端地图内容变更（可序列化消息，用于业务自行网络传输） */
  onChange(handler: (message: ChangeMessage) => void): string {
    this.assertAlive()
    if (typeof handler !== 'function') throw new TypeError('onChange 回调必须是函数')
    this.changeSeq += 1
    const token = `change-${this.changeSeq}`
    this.changeListeners.set(token, handler)
    return token
  }

  offChange(token: string): void {
    this.assertAlive()
    this.changeListeners.delete(token)
  }

  /* ------------------------------------------------------------------ */
  /* 同步：导出/导入变更                                                  */
  /* ------------------------------------------------------------------ */

  /**
   * 应用来自其他端的内容变更。
   * 默认不会再次进入 onChange（避免回环），可通过 { echo: true } 允许转发。
   */
  applyChange(message: ChangeMessage, options: { echo?: boolean } = {}): void {
    this.assertAlive()
    validateChangeMessage(message)
    const suppress = options.echo !== true
    if (suppress) this.suppressChangeDepth += 1
    try {
      if (message.action === 'batchAdd' || message.action === 'batchRemove') {
        if (!Array.isArray(message.items)) throw new TypeError(`${message.action} 缺少 items 数组`)
        this.batch(() => {
          for (const item of message.items!) this.dispatchRemoteItem(item)
        })
      } else {
        this.dispatchRemoteItem(message)
      }
    } finally {
      if (suppress) this.suppressChangeDepth -= 1
    }
  }

  applyChanges(messages: ChangeMessage[], options: { echo?: boolean } = {}): void {
    this.assertAlive()
    if (!Array.isArray(messages)) throw new TypeError('applyChanges 参数必须是数组')
    for (const message of messages) this.applyChange(message, options)
  }

  /** 导出当前地图内容全量快照（仅包含可同步对象） */
  exportState(): ExportState {
    this.assertAlive()
    const layers = this.layer.list().map((record) => ({
      record: toJsonValue<LayerRecord>(record, 'layer record'),
      clustering: this.layer.getClustering(record.id),
      objects: this.entity
        .listByLayer(record.id)
        .filter((info) => this.entity.isTypeSyncable(info.type)),
    }))
    return {
      schemaVersion: SDK_SCHEMA_VERSION,
      clientId: this.clientId,
      mainLayerId: this.layer.getMain(),
      layers,
      dataSourceFeatures: this.dataSource.exportFeatureStates(),
      exportedAt: new Date().toISOString(),
    }
  }

  /** 用全量快照替换当前地图内容（不进入 onChange，触发 map:importState） */
  importState(state: ExportState): void {
    this.assertAlive()
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new TypeError('importState 参数必须是快照对象')
    if (state.schemaVersion !== SDK_SCHEMA_VERSION) {
      throw new Error(`不支持的快照版本 ${String(state.schemaVersion)}，当前版本 ${SDK_SCHEMA_VERSION}`)
    }
    if (!Array.isArray(state.layers)) throw new TypeError('快照缺少 layers 数组')
    const layerRecords = this.layer.validateImportRecords(
      state.layers.map((item) => item?.record),
      state.mainLayerId,
    )
    if (layerRecords.length > this.config.get('maxLayers')) {
      throw new Error(`快照图层数 ${layerRecords.length} 超过上限 ${this.config.get('maxLayers')}`)
    }
    const layerIds = new Set(layerRecords.map((record) => record.id))
    const inputs: unknown[] = []
    const clusteringByLayer = new Map<string, ClusterInfo>()
    for (const layerState of state.layers) {
      if (!layerState || typeof layerState !== 'object' || !Array.isArray(layerState.objects)) {
        throw new TypeError('快照图层项必须包含 record 与 objects 数组')
      }
      const recordId = (layerState.record as LayerRecord | undefined)?.id
      if (typeof recordId !== 'string' || !layerIds.has(recordId)) {
        throw new TypeError('快照图层项缺少有效的 record.id')
      }
      clusteringByLayer.set(recordId, this.layer.validateClustering(layerState.clustering))
      inputs.push(...layerState.objects)
    }
    const descriptors: EntityDescriptor[] = this.entity.validateImportDescriptors(inputs, layerIds)
    const counts = new Map<string, number>()
    for (const descriptor of descriptors) {
      const next = (counts.get(descriptor.layerId) ?? 0) + 1
      counts.set(descriptor.layerId, next)
      if (next > this.config.get('maxEntitiesPerLayer')) {
        throw new Error(`图层 ${descriptor.layerId} 对象数超过上限 ${this.config.get('maxEntitiesPerLayer')}`)
      }
    }
    const dataSourceIds = new Set(
      descriptors.filter((descriptor) => descriptor.type.startsWith('dataSource:')).map((descriptor) => descriptor.id),
    )
    const featureStates = this.dataSource.validateFeatureStates(state.dataSourceFeatures, dataSourceIds)

    this.suppressChangeDepth += 1
    try {
      this.entity.clearAllSilent()
      this.layer.clearAllSilent()
      this.dataSource.resetAllFeatureState()
      this.layer.replaceAllSilent(layerRecords, state.mainLayerId)
      for (const [layerId, clustering] of clusteringByLayer) {
        this.layer.setClusteringSilent(layerId, clustering)
      }
      for (const descriptor of descriptors) this.entity.importDescriptorSilent(descriptor)
      this.dataSource.importFeatureStates(featureStates)
      this.bus.emit('map', 'importState', {
        id: state.mainLayerId,
        snapshot: {
          layers: layerRecords.length,
          objects: descriptors.length,
          mainLayerId: state.mainLayerId,
        },
      })
    } finally {
      this.suppressChangeDepth -= 1
    }
  }

  /* ------------------------------------------------------------------ */
  /* onChange 与 applyChange 内部实现                                    */
  /* ------------------------------------------------------------------ */

  private handleChangeEvent(payload: EventPayload): void {
    if (this.suppressChangeDepth > 0) return
    const message = this.toChangeMessage(payload)
    if (!message) return
    for (const handler of [...this.changeListeners.values()]) {
      try {
        handler(message)
      } catch (error) {
        console.error('[xingshu-sdk] onChange 回调执行失败', error)
      }
    }
  }

  private toChangeMessage(payload: EventPayload): ChangeMessage | null {
    if (!this.isSyncablePayload(payload)) return null
    let body = payload
    if (payload.items) {
      const items = payload.items.filter((item) => this.isSyncablePayload(item))
      if (items.length === 0) return null
      if (items.length !== payload.items.length) body = { ...payload, items }
    }
    const message: ChangeMessage = {
      schemaVersion: SDK_SCHEMA_VERSION,
      source: this.clientId,
      ...body,
    }
    try {
      return toJsonValue<ChangeMessage>(message, 'change message')
    } catch (error) {
      console.error('[xingshu-sdk] 变更消息不可序列化，已跳过', error)
      return null
    }
  }

  private isSyncablePayload(payload: EventPayload): boolean {
    const module = payload.module as ContentModule
    const actions = SYNC_ACTIONS[module]
    if (!actions || !actions.has(payload.action)) return false
    if (payload.items) {
      return payload.items.some((item) => this.isSyncablePayload(item))
    }
    if (payload.type && !this.entity.isTypeSyncable(payload.type)) return false
    return true
  }

  private dispatchRemoteItem(payload: EventPayload): void {
    if (!payload || typeof payload !== 'object') throw new TypeError('变更项必须是对象')
    const module = payload.module
    if (!CONTENT_MODULES.includes(module as ContentModule)) {
      throw new Error(`applyChange 不支持模块 "${String(module)}"（相机/时钟请使用对应 Manager 单独同步）`)
    }
    if (module === 'layer') {
      this.applyRemoteLayer(payload)
    } else if (
      module === 'dataSource' &&
      (payload.action === 'featureUpdate' || payload.action === 'featureRemove')
    ) {
      this.applyRemoteDataSourceFeature(payload)
    } else {
      this.applyRemoteObject(payload)
    }
  }

  private applyRemoteDataSourceFeature(payload: EventPayload): void {
    const snapshot = payload.snapshot as DataSourceFeatureInfo | undefined
    const sourceId =
      typeof payload.sourceId === 'string'
        ? payload.sourceId
        : typeof payload.dataSourceId === 'string'
          ? payload.dataSourceId
          : snapshot?.dataSourceId
    const featureIndex =
      typeof payload.featureIndex === 'number' ? payload.featureIndex : snapshot?.featureIndex
    if (typeof sourceId !== 'string' || typeof featureIndex !== 'number') {
      throw new TypeError(`dataSource:${payload.action} 缺少 sourceId/featureIndex`)
    }
    if (payload.action === 'featureUpdate') {
      const patch: DataSourceFeatureUpdateOptions = {}
      if (typeof payload.selfVisible === 'boolean') patch.selfVisible = payload.selfVisible
      if (typeof payload.name === 'string') patch.name = payload.name
      if (patch.selfVisible === undefined && patch.name === undefined && snapshot) {
        if (typeof snapshot.selfVisible === 'boolean') patch.selfVisible = snapshot.selfVisible
        if (typeof snapshot.name === 'string') patch.name = snapshot.name
      }
      this.dataSource.applyRemoteFeatureUpdateByIndex(sourceId, featureIndex, patch)
      return
    }
    this.dataSource.applyRemoteFeatureRemoveByIndex(sourceId, featureIndex)
  }

  private applyRemoteLayer(payload: EventPayload): void {
    const snapshot = payload.snapshot as LayerRecord | undefined
    const id = payload.id ?? snapshot?.id
    if (payload.action === 'add') {
      if (!snapshot) throw new TypeError('layer:add 缺少 snapshot')
      if (this.layer.get(snapshot.id)) {
        console.warn(`[xingshu-sdk] 远端 layer:add 目标已存在，已跳过: ${snapshot.id}`)
        return
      }
      this.layer.addFromSnapshot(snapshot, payload.clustering)
      return
    }
    if (!id) throw new TypeError(`layer:${payload.action} 缺少 id`)
    switch (payload.action) {
      case 'remove': {
        if (!this.layer.get(id)) {
          console.warn(`[xingshu-sdk] 远端 layer:remove 目标不存在，已跳过: ${id}`)
          return
        }
        this.layer.remove(id)
        return
      }
      case 'clear':
        this.layer.clear(id)
        return
      case 'visibilityChange': {
        const visible = typeof payload.visible === 'boolean' ? payload.visible : snapshot?.visible
        if (typeof visible !== 'boolean') throw new TypeError('layer:visibilityChange 缺少 visible')
        this.layer.setVisible(id, visible)
        return
      }
      case 'rename': {
        if (!snapshot) throw new TypeError('layer:rename 缺少 snapshot')
        this.layer.rename(id, snapshot.name, snapshot.description)
        return
      }
      case 'metaChange': {
        if (!snapshot) throw new TypeError('layer:metaChange 缺少 snapshot')
        this.layer.setMeta(id, snapshot.meta)
        return
      }
      case 'clusteringChange': {
        const clustering = payload.clustering ?? payload.snapshot
        if (!clustering || typeof clustering !== 'object' || Array.isArray(clustering)) {
          throw new TypeError('layer:clusteringChange 缺少 clustering')
        }
        this.layer.setClustering(id, clustering as ClusterOptions)
        return
      }
      case 'mainChange':
        this.layer.setMain(id)
        return
      case 'moveUp':
        this.layer.moveUp(id)
        return
      case 'moveDown':
        this.layer.moveDown(id)
        return
      default:
        console.warn(`[xingshu-sdk] 忽略不支持的 layer 动作: ${payload.action}`)
    }
  }

  private applyRemoteObject(payload: EventPayload): void {
    const module = payload.module
    switch (payload.action) {
      case 'add': {
        const snapshot = payload.snapshot as EntityDescriptor | undefined
        if (!snapshot) throw new TypeError(`${module}:add 缺少 snapshot`)
        if (payload.type && !snapshot.type) snapshot.type = payload.type
        if (this.entity.has(snapshot.id)) {
          console.warn(`[xingshu-sdk] 远端 ${module}:add 目标已存在，已跳过: ${snapshot.id}`)
          return
        }
        this.entity.fromDescriptorWithLayer(snapshot)
        return
      }
      case 'remove': {
        const id = payload.id
        if (!id) throw new TypeError(`${module}:remove 缺少 id`)
        if (!this.entity.has(id)) {
          console.warn(`[xingshu-sdk] 远端 ${module}:remove 目标不存在，已跳过: ${id}`)
          return
        }
        this.entity.remove(id)
        return
      }
      case 'update': {
        const snapshot = payload.snapshot as EntityDescriptor | undefined
        const id = payload.id ?? snapshot?.id
        if (!id || !snapshot) throw new TypeError(`${module}:update 缺少 id/snapshot`)
        const existing = this.entity.get(id)
        if (!existing) {
          console.warn(`[xingshu-sdk] 远端 ${module}:update 目标不存在，已跳过: ${id}`)
          return
        }
        if (existing.type !== snapshot.type) {
          throw new Error(`远端 update 类型不匹配: ${id} (${existing.type} ↔ ${snapshot.type})`)
        }
        const patch: EntityUpdatePatch = { style: snapshot.style }
        if (snapshot.position !== undefined) patch.position = snapshot.position
        if (snapshot.positions !== undefined) patch.positions = snapshot.positions
        patch.meta = snapshot.meta
        this.entity.update(id, patch)
        return
      }
      case 'layerChange': {
        const id = payload.id
        const target = (payload.layerId as string | undefined) ?? (payload.snapshot as EntityDescriptor | undefined)?.layerId
        if (!id || !target) throw new TypeError(`${module}:layerChange 缺少 id/layerId`)
        if (!this.entity.has(id)) {
          console.warn(`[xingshu-sdk] 远端 layerChange 目标不存在，已跳过: ${id}`)
          return
        }
        this.entity.changeLayer(id, target)
        return
      }
      case 'selfVisibleChange': {
        const id = payload.id
        const snapshot = payload.snapshot as EntityDescriptor | undefined
        const visible = typeof payload.selfVisible === 'boolean' ? payload.selfVisible : snapshot?.selfVisible
        if (!id || typeof visible !== 'boolean') throw new TypeError(`${module}:selfVisibleChange 缺少 id/visible`)
        if (!this.entity.has(id)) {
          console.warn(`[xingshu-sdk] 远端 selfVisibleChange 目标不存在，已跳过: ${id}`)
          return
        }
        this.entity.setSelfVisible(id, visible)
        return
      }
      default:
        throw new Error(`applyChange 不支持的动作: ${module}:${payload.action}`)
    }
  }
}

function validateChangeMessage(message: unknown): asserts message is ChangeMessage {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new TypeError('变更消息必须是对象')
  }
  const source = message as Record<string, unknown>
  if (source.schemaVersion !== SDK_SCHEMA_VERSION) {
    throw new Error(`不支持的变更消息版本 ${String(source.schemaVersion)}，当前版本 ${SDK_SCHEMA_VERSION}`)
  }
  if (typeof source.module !== 'string' || typeof source.action !== 'string') {
    throw new TypeError('变更消息缺少 module/action')
  }
}

/** 创建地图实例：异步等待 Viewer 就绪，返回后所有内容操作同步可用 */
export async function createMap(options: CreateMapOptions): Promise<CesiumMap> {
  return CesiumMap.create(options)
}
