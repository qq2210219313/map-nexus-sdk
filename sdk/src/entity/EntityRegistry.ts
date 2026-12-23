import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type { IdGenerator } from '../common/id'
import type { EventBus } from '../map/EventBus'
import type { Config } from '../map/Config'
import type { LayerManager } from '../layer/LayerManager'
import type {
  BillboardCreateOptions,
  BoxCreateOptions,
  CorridorCreateOptions,
  CylinderCreateOptions,
  EllipseCreateOptions,
  EllipsoidCreateOptions,
  EntityDescriptor,
  EntityInfo,
  EntityStyleMap,
  EntityType,
  EntityUpdatePatch,
  EventHandler,
  JsonValue,
  LabelCreateOptions,
  ModelCreateOptions,
  ParticleSystemCreateOptions,
  ParticleUpdateCallback,
  PathCreateOptions,
  PointCreateOptions,
  PolygonCreateOptions,
  PolylineCreateOptions,
  PolylineVolumeCreateOptions,
  PlaneCreateOptions,
  RectangleCreateOptions,
  WallCreateOptions,
  TypedEntityInfo,
} from '../types/public'
import { normalizePosition, normalizePositions, normalizeSamples } from '../utils/coord'
import {
  ENTITY_TYPE_DEFINITIONS,
  normalizeEntityStyle,
  validateDescriptorPosition,
  type ObjectTypeDefinition,
  type RuntimeContext,
  type RuntimeHandle,
} from './entityDefinitions'

export interface EntityRegistryContext {
  viewer: RuntimeContext['viewer']
  bus: EventBus
  config: Config
  ids: IdGenerator
  layer: LayerManager
  assertAlive: () => void
}

interface ManagedRecord {
  descriptor: EntityDescriptor
  runtime: RuntimeHandle
}

interface NormalizedDescriptorOptions {
  /** true: 图层不存在时 warn 并回退主图层；false: 仅做结构校验，不检查图层是否存在 */
  resolveLayer: boolean
}

const DESCRIPTOR_KEYS = new Set([
  'id',
  'type',
  'layerId',
  'selfVisible',
  'style',
  'meta',
  'position',
  'positions',
  'samples',
])
const UPDATE_PATCH_KEYS = new Set(['style', 'position', 'positions', 'samples', 'meta'])
const CREATE_KEYS = new Set(['id', 'layerId', 'selfVisible', 'meta', 'style', 'position', 'positions', 'samples'])

/**
 * 实体注册表：跨类型路由、实例内 id 唯一性、描述模型与 Cesium 运行时映射。
 * 后续 Primitive/Tileset/DataSource 也统一进入该注册表（共享 id 空间与事件体系）。
 */
export class EntityRegistry {
  private readonly ctx: EntityRegistryContext
  private readonly definitions = new Map<string, ObjectTypeDefinition>()
  private readonly records = new Map<string, ManagedRecord>()
  /** 各图层中非 Entity 运行时（Primitive/Tileset/DataSource/粒子等）的 id，显隐切换时只需遍历它们 */
  private readonly nonEntityByLayer = new Map<string, Set<string>>()
  /** 粒子更新回调不进入 descriptor，仅按对象 id 保存在本端 */
  private readonly particleCallbacks = new Map<string, ParticleUpdateCallback>()
  private pendingParticleCallback: ParticleUpdateCallback | undefined

  constructor(ctx: EntityRegistryContext) {
    this.ctx = ctx
    for (const definition of ENTITY_TYPE_DEFINITIONS) this.registerDefinition(definition)
  }

  /** @internal 供后续模块注册类型定义 */
  registerDefinition(definition: ObjectTypeDefinition): void {
    if (this.definitions.has(definition.type)) {
      throw new Error(`类型 "${definition.type}" 已注册`)
    }
    this.definitions.set(definition.type, definition)
  }

  /** @internal 供 Tileset/DataSource 等 Manager 统一经注册表创建对象 */
  createObject(type: string, options: Record<string, unknown>): string {
    return this.createByType(type, options)
  }

  /** @internal 按模块列出对象（如 tileset/dataSource） */
  listByModule(module: 'entity' | 'primitive' | 'tileset' | 'dataSource'): EntityInfo[] {
    this.ctx.assertAlive()
    const result: EntityInfo[] = []
    for (const record of this.records.values()) {
      const { definition } = this.requireDefinition(record.descriptor.type)
      if (definition.module === module) result.push(cloneDescriptor(record.descriptor))
    }
    return result
  }

  /** @internal 返回已加载的原生 Cesium3DTileset；尚未就绪时返回 null */
  getTilesetRuntime(id: string): Cesium.Cesium3DTileset | null {
    this.ctx.assertAlive()
    const record = this.records.get(id)
    if (!record || record.runtime.kind !== 'other') return null
    return record.runtime.getTileset?.() ?? null
  }

  /** @internal 根据拾取到的原生 tileset 反查受管对象 id */
  findTilesetIdByRuntime(tileset: Cesium.Cesium3DTileset): string | null {
    this.ctx.assertAlive()
    for (const [id, record] of this.records) {
      if (record.runtime.kind !== 'other') continue
      if (record.runtime.getTileset?.() === tileset) return id
    }
    return null
  }

  /** @internal 类型是否参与 onChange 同步导出 */
  isTypeSyncable(type: string): boolean {
    return this.definitions.get(type)?.sync ?? false
  }

  /** @internal 供 RawDrawers 等复用类型定义 */
  getTypeDefinition(type: string): ObjectTypeDefinition | undefined {
    return this.definitions.get(type)
  }

  /* ------------------------------------------------------------------ */
  /* 创建入口                                                            */
  /* ------------------------------------------------------------------ */

  point(options: PointCreateOptions): string {
    return this.createByType('entity:point', options)
  }

  polyline(options: PolylineCreateOptions): string {
    return this.createByType('entity:polyline', options)
  }

  polygon(options: PolygonCreateOptions): string {
    return this.createByType('entity:polygon', options)
  }

  billboard(options: BillboardCreateOptions): string {
    return this.createByType('entity:billboard', options)
  }

  label(options: LabelCreateOptions): string {
    return this.createByType('entity:label', options)
  }

  model(options: ModelCreateOptions): string {
    return this.createByType('entity:model', options)
  }

  box(options: BoxCreateOptions): string {
    return this.createByType('entity:box', options)
  }

  cylinder(options: CylinderCreateOptions): string {
    return this.createByType('entity:cylinder', options)
  }

  ellipse(options: EllipseCreateOptions): string {
    return this.createByType('entity:ellipse', options)
  }

  ellipsoid(options: EllipsoidCreateOptions): string {
    return this.createByType('entity:ellipsoid', options)
  }

  corridor(options: CorridorCreateOptions): string {
    return this.createByType('entity:corridor', options)
  }

  rectangle(options: RectangleCreateOptions): string {
    return this.createByType('entity:rectangle', options)
  }

  wall(options: WallCreateOptions): string {
    return this.createByType('entity:wall', options)
  }

  polylineVolume(options: PolylineVolumeCreateOptions): string {
    return this.createByType('entity:polylineVolume', options)
  }

  plane(options: PlaneCreateOptions): string {
    return this.createByType('entity:plane', options)
  }

  path(options: PathCreateOptions): string {
    return this.createByType('entity:path', options)
  }

  particleSystem(options: ParticleSystemCreateOptions): string {
    return this.createParticleObject('entity:particleSystem', options)
  }

  particle(options: ParticleSystemCreateOptions): string {
    return this.particleSystem(options)
  }

  /** @internal Primitive 入口的粒子创建（与 entity 版本共享 id 空间与回调能力） */
  createPrimitiveParticleSystem(options: ParticleSystemCreateOptions): string {
    return this.createParticleObject('primitive:particleSystem', options)
  }

  private createParticleObject(type: string, options: ParticleSystemCreateOptions): string {
    this.ctx.assertAlive()
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError(`${type} 创建参数必须是对象`)
    }
    const { updateCallback, ...createOptions } = options
    if (updateCallback !== undefined && typeof updateCallback !== 'function') {
      throw new TypeError(`${type}.updateCallback 必须是函数`)
    }
    if (updateCallback) this.pendingParticleCallback = updateCallback
    try {
      const id = this.createByType(type, createOptions)
      if (updateCallback) this.particleCallbacks.set(id, updateCallback)
      return id
    } finally {
      this.pendingParticleCallback = undefined
    }
  }

  /**
   * 设置/清除本地粒子更新回调（不影响 descriptor，不参与同步与快照）。
   * 传入 undefined 清除回调。
   */
  setParticleUpdateCallback(id: string, callback: ParticleUpdateCallback | undefined): void {
    this.ctx.assertAlive()
    const record = this.requireRecord(id)
    if (
      record.descriptor.type !== 'entity:particleSystem' &&
      record.descriptor.type !== 'primitive:particleSystem'
    ) {
      throw new TypeError(`对象 "${id}" 不是 particleSystem 类型`)
    }
    if (callback !== undefined && typeof callback !== 'function') {
      throw new TypeError('updateCallback 必须是函数或 undefined')
    }
    if (callback) this.particleCallbacks.set(id, callback)
    else this.particleCallbacks.delete(id)
    const { definition } = this.requireDefinition(record.descriptor.type)
    definition.updateRuntime(record.runtime, record.descriptor, this.runtimeContext())
  }

  /* ------------------------------------------------------------------ */
  /* 通用查询与修改                                                      */
  /* ------------------------------------------------------------------ */

  has(id: string): boolean {
    this.ctx.assertAlive()
    return this.records.has(id)
  }

  get(id: string): EntityInfo | null
  get<T extends EntityType>(id: string, type: T): TypedEntityInfo<T> | null
  get(id: string, type?: EntityType): EntityInfo | null {
    this.ctx.assertAlive()
    const record = this.records.get(id)
    if (!record) return null
    if (type !== undefined && record.descriptor.type !== type) return null
    return cloneDescriptor(record.descriptor)
  }

  toDescriptor(id: string): EntityDescriptor | null
  toDescriptor<T extends EntityType>(id: string, type: T): EntityDescriptor<EntityStyleMap[T]> | null
  toDescriptor(id: string, type?: EntityType): EntityDescriptor | null {
    this.ctx.assertAlive()
    const record = this.records.get(id)
    if (!record) return null
    if (type !== undefined && record.descriptor.type !== type) return null
    return cloneDescriptor(record.descriptor)
  }

  update(id: string, patch: EntityUpdatePatch): void
  update<T extends EntityType>(
    id: string,
    type: T,
    patch: EntityUpdatePatch<EntityStyleMap[T]>,
  ): void
  update(id: string, second: EntityUpdatePatch | EntityType, third?: EntityUpdatePatch): void {
    this.ctx.assertAlive()
    const record = this.requireRecord(id)
    const { definition } = this.requireDefinition(record.descriptor.type)
    let patch: EntityUpdatePatch
    if (typeof second === 'string') {
      if (record.descriptor.type !== second) {
        throw new TypeError(`对象 "${id}" 的类型是 ${record.descriptor.type}，不是 ${second}`)
      }
      if (!third || typeof third !== 'object' || Array.isArray(third)) {
        throw new TypeError('update 缺少补丁参数')
      }
      patch = third
    } else {
      patch = second
    }
    validateUpdatePatch(patch)
    const next = cloneDescriptor(record.descriptor)

    if ('style' in patch) {
      next.style = this.normalizeStyleFor(definition, patch.style)
    }
    if ('position' in patch) {
      if (definition.positionKind !== 'position') {
        throw new TypeError(`${definition.type} 不接受 position 更新`)
      }
      next.position = normalizePosition(patch.position as EntityDescriptor['position'] & object, 'position')
    }
    if ('positions' in patch) {
      if (definition.positionKind !== 'positions') {
        throw new TypeError(`${definition.type} 不接受 positions 更新`)
      }
      next.positions = normalizePositions(patch.positions as Parameters<typeof normalizePositions>[0], 'positions')
    }
    if ('samples' in patch) {
      if (definition.positionKind !== 'samples') {
        throw new TypeError(`${definition.type} 不接受 samples 更新`)
      }
      next.samples = normalizeSamples(patch.samples, 'samples')
    }
    if ('meta' in patch) {
      if (patch.meta === undefined) delete next.meta
      else next.meta = toJsonValue<JsonValue>(patch.meta, 'meta')
    }

    definition.updateRuntime(record.runtime, next, this.runtimeContext())
    record.descriptor = next
    this.ctx.bus.emit(definition.module, 'update', {
      id,
      type: definition.type,
      snapshot: cloneDescriptor(next),
    })
  }

  remove(id: string): void {
    this.ctx.assertAlive()
    const record = this.requireRecord(id)
    const { definition } = this.requireDefinition(record.descriptor.type)
    definition.disposeRuntime(record.runtime, record.descriptor, this.runtimeContext())
    this.ctx.layer.removeObjectRef(record.descriptor.layerId, id)
    this.untrackRuntime(record.descriptor.layerId, id, record.runtime)
    this.records.delete(id)
    this.particleCallbacks.delete(id)
    this.ctx.bus.emit(definition.module, 'remove', {
      id,
      type: definition.type,
      snapshot: cloneDescriptor(record.descriptor),
    })
  }

  setSelfVisible(id: string, visible: boolean): void {
    this.ctx.assertAlive()
    if (typeof visible !== 'boolean') throw new TypeError('visible 必须是布尔值')
    const record = this.requireRecord(id)
    if (record.descriptor.selfVisible === visible) return
    const { definition } = this.requireDefinition(record.descriptor.type)
    const layerVisible = this.ctx.layer.isVisible(record.descriptor.layerId)
    definition.setRuntimeVisible(record.runtime, layerVisible, visible, record.descriptor)
    record.descriptor.selfVisible = visible
    this.ctx.bus.emit(definition.module, 'selfVisibleChange', {
      id,
      type: definition.type,
      selfVisible: visible,
      snapshot: cloneDescriptor(record.descriptor),
    })
  }

  changeLayer(id: string, targetLayerId: string): void {
    this.ctx.assertAlive()
    const record = this.requireRecord(id)
    const { definition } = this.requireDefinition(record.descriptor.type)
    const fromLayerId = record.descriptor.layerId
    const targetLayerIdResolved = resolveLayerInput(this.ctx.layer, targetLayerId, id)
    if (targetLayerIdResolved === fromLayerId) return
    if (this.ctx.layer.getObjectCount(targetLayerIdResolved) >= this.ctx.config.get('maxEntitiesPerLayer')) {
      throw new Error(`目标图层 ${targetLayerIdResolved} 对象数量已达上限 ${this.ctx.config.get('maxEntitiesPerLayer')}`)
    }
    definition.moveRuntime(record.runtime, fromLayerId, targetLayerIdResolved, record.descriptor, this.runtimeContext())
    record.descriptor.layerId = targetLayerIdResolved
    this.ctx.layer.removeObjectRef(fromLayerId, id)
    this.ctx.layer.addObjectRef(targetLayerIdResolved, id)
    if (record.runtime.kind !== 'entity') {
      this.untrackRuntime(fromLayerId, id, record.runtime)
      this.trackRuntime(targetLayerIdResolved, id, record.runtime)
    }
    this.ctx.bus.emit(definition.module, 'layerChange', {
      id,
      type: definition.type,
      layerId: targetLayerIdResolved,
      previousLayerId: fromLayerId,
      snapshot: cloneDescriptor(record.descriptor),
    })
  }

  listByLayer(layerId: string): EntityInfo[] {
    this.ctx.assertAlive()
    const result: EntityInfo[] = []
    for (const id of this.ctx.layer.getObjectIds(layerId)) {
      const record = this.records.get(id)
      if (record) result.push(cloneDescriptor(record.descriptor))
    }
    return result
  }

  /* ------------------------------------------------------------------ */
  /* 描述模型接口                                                        */
  /* ------------------------------------------------------------------ */

  fromDescriptor(descriptor: EntityDescriptor): string {
    this.ctx.assertAlive()
    const normalized = this.normalizeDescriptorInput(descriptor, { resolveLayer: true })
    const { definition } = this.requireDefinition(normalized.type)
    return this.createFromNormalized(definition, normalized, true)
  }

  /** @internal 应用远端增量时使用：图层等由调用方保证，直接创建并 emit */
  fromDescriptorWithLayer(descriptor: EntityDescriptor): string {
    this.ctx.assertAlive()
    const normalized = this.normalizeDescriptorInput(descriptor, { resolveLayer: false })
    const { definition } = this.requireDefinition(normalized.type)
    return this.createFromNormalized(definition, normalized, true)
  }

  /* ------------------------------------------------------------------ */
  /* 图层显隐同步                                                        */
  /* ------------------------------------------------------------------ */

  /** @internal 供 LayerManager 调用：更新非 Entity 类型（Primitive/Tileset/DataSource）的显隐 */
  applyLayerVisibility(layerId: string, visible: boolean): void {
    const ids = this.nonEntityByLayer.get(layerId)
    if (!ids || ids.size === 0) return
    for (const id of [...ids]) {
      const record = this.records.get(id)
      if (!record) continue
      const { definition } = this.requireDefinition(record.descriptor.type)
      definition.setRuntimeVisible(record.runtime, visible, record.descriptor.selfVisible, record.descriptor)
    }
  }

  /* ------------------------------------------------------------------ */
  /* 导入/销毁内部接口                                                   */
  /* ------------------------------------------------------------------ */

  /** @internal 校验导入描述符（不产生副作用） */
  validateImportDescriptors(inputs: unknown, layerIds: Set<string>): EntityDescriptor[] {
    if (!Array.isArray(inputs)) throw new TypeError('导入状态的 objects 必须是数组')
    const seen = new Set<string>()
    const result: EntityDescriptor[] = []
    for (const input of inputs) {
      const descriptor = this.normalizeDescriptorInput(input as EntityDescriptor, { resolveLayer: false })
      if (!layerIds.has(descriptor.layerId)) {
        throw new Error(`导入对象 ${descriptor.id} 引用的图层 "${descriptor.layerId}" 不存在`)
      }
      if (seen.has(descriptor.id)) throw new Error(`导入状态存在重复对象 id "${descriptor.id}"`)
      seen.add(descriptor.id)
      const { definition } = this.requireDefinition(descriptor.type)
      if (definition.applyToEntity) {
        const temp = new Cesium.Entity({ id: descriptor.id, show: descriptor.selfVisible })
        try {
          definition.applyToEntity(temp, descriptor)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          throw new Error(`导入对象 ${descriptor.id} 校验失败: ${message}`)
        }
      } else if (definition.validateDescriptor) {
        try {
          definition.validateDescriptor(descriptor)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          throw new Error(`导入对象 ${descriptor.id} 校验失败: ${message}`)
        }
      }
      result.push(descriptor)
    }
    return result
  }

  /** @internal 导入已校验的描述符，不触发事件 */
  importDescriptorSilent(descriptor: EntityDescriptor): void {
    this.ctx.assertAlive()
    const { definition } = this.requireDefinition(descriptor.type)
    this.createFromNormalized(definition, descriptor, false)
  }

  /** @internal 清空所有对象（不触发事件） */
  clearAllSilent(): void {
    for (const [id, record] of this.records) {
      const { definition } = this.requireDefinition(record.descriptor.type)
      definition.disposeRuntime(record.runtime, record.descriptor, this.runtimeContext())
      this.ctx.layer.removeObjectRef(record.descriptor.layerId, id)
    }
    this.records.clear()
    this.nonEntityByLayer.clear()
    this.particleCallbacks.clear()
  }

  /* ------------------------------------------------------------------ */
  /* 事件                                                                */
  /* ------------------------------------------------------------------ */

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `entity:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  /* ------------------------------------------------------------------ */
  /* 内部实现                                                            */
  /* ------------------------------------------------------------------ */

  private createByType(type: string, optionsInput: unknown): string {
    this.ctx.assertAlive()
    if (!optionsInput || typeof optionsInput !== 'object' || Array.isArray(optionsInput)) {
      throw new TypeError(`${type} 创建参数必须是对象`)
    }
    const options = optionsInput as Record<string, unknown>
    assertAllowedKeys(options, CREATE_KEYS, `${type} 创建参数`)
    const { definition } = this.requireDefinition(type)

    let id: string
    if (options.id === undefined) {
      id = this.ctx.ids.next(definition.module)
    } else {
      if (typeof options.id !== 'string' || options.id.length === 0) {
        throw new TypeError('实体 id 必须是非空字符串')
      }
      id = options.id
    }
    if (this.records.has(id)) throw new Error(`对象 id "${id}" 已存在`)

    const layerId = resolveLayerInput(this.ctx.layer, options.layerId, id)

    let selfVisible = true
    if (options.selfVisible !== undefined) {
      if (typeof options.selfVisible !== 'boolean') throw new TypeError('selfVisible 必须是布尔值')
      selfVisible = options.selfVisible
    }

    const style = this.normalizeStyleFor(definition, options.style)

    let position: EntityDescriptor['position']
    let positions: EntityDescriptor['positions']
    let samples: EntityDescriptor['samples']
    validatePositionOptions(definition, options)
    if (definition.positionKind === 'position') {
      position = normalizePosition(options.position as Parameters<typeof normalizePosition>[0], 'position')
    } else if (definition.positionKind === 'positions') {
      positions = normalizePositions(options.positions as Parameters<typeof normalizePositions>[0], 'positions')
    } else if (definition.positionKind === 'samples') {
      samples = normalizeSamples(options.samples, 'samples')
    }

    let meta: JsonValue | undefined
    if (options.meta !== undefined) meta = toJsonValue<JsonValue>(options.meta, 'meta')

    const descriptor: EntityDescriptor = {
      id,
      type: definition.type,
      layerId,
      selfVisible,
      style,
      ...(position ? { position } : {}),
      ...(positions ? { positions } : {}),
      ...(samples ? { samples } : {}),
      ...(meta !== undefined ? { meta } : {}),
    }
    validateDescriptorPosition(definition, descriptor)
    return this.createFromNormalized(definition, descriptor, true)
  }

  private createFromNormalized(
    definition: ObjectTypeDefinition,
    descriptor: EntityDescriptor,
    emit: boolean,
  ): string {
    if (this.records.has(descriptor.id)) throw new Error(`对象 id "${descriptor.id}" 已存在`)
    if (!this.ctx.layer.get(descriptor.layerId)) {
      throw new Error(`图层 "${descriptor.layerId}" 不存在，无法创建对象 ${descriptor.id}`)
    }
    if (this.ctx.layer.getObjectCount(descriptor.layerId) >= this.ctx.config.get('maxEntitiesPerLayer')) {
      throw new Error(
        `图层 ${descriptor.layerId} 对象数量已达上限 ${this.ctx.config.get('maxEntitiesPerLayer')}`,
      )
    }
    const runtime = definition.createRuntime(descriptor, this.runtimeContext())
    this.records.set(descriptor.id, { descriptor, runtime })
    this.ctx.layer.addObjectRef(descriptor.layerId, descriptor.id)
    this.trackRuntime(descriptor.layerId, descriptor.id, runtime)
    if (emit) {
      this.ctx.bus.emit(definition.module, 'add', {
        id: descriptor.id,
        type: definition.type,
        snapshot: cloneDescriptor(descriptor),
      })
    }
    return descriptor.id
  }

  private normalizeDescriptorInput(input: unknown, options: NormalizedDescriptorOptions): EntityDescriptor {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new TypeError('描述符必须是对象')
    }
    const source = input as Record<string, unknown>
    assertAllowedKeys(source, DESCRIPTOR_KEYS, '描述符')
    if (typeof source.type !== 'string') throw new TypeError('描述符缺少 type')
    const { definition } = this.requireDefinition(source.type)
    if (typeof source.id !== 'string' || source.id.length === 0) throw new TypeError('描述符缺少 id')
    if (source.id && this.records.has(source.id) && options.resolveLayer) {
      throw new Error(`对象 id "${source.id}" 已存在`)
    }
    if (typeof source.layerId !== 'string' || source.layerId.length === 0) {
      if (!options.resolveLayer) throw new TypeError(`描述符 ${source.id} 缺少 layerId`)
    }
    const layerId = options.resolveLayer
      ? resolveLayerInput(this.ctx.layer, source.layerId, source.id)
      : (source.layerId as string)

    let selfVisible = true
    if (source.selfVisible !== undefined) {
      if (typeof source.selfVisible !== 'boolean') throw new TypeError('selfVisible 必须是布尔值')
      selfVisible = source.selfVisible
    }

    const style = this.normalizeStyleFor(definition, source.style)
    validatePositionOptions(definition, source)

    let position: EntityDescriptor['position']
    let positions: EntityDescriptor['positions']
    let samples: EntityDescriptor['samples']
    if (definition.positionKind === 'position') {
      position = normalizePosition(source.position as Parameters<typeof normalizePosition>[0], 'position')
    } else if (definition.positionKind === 'positions') {
      positions = normalizePositions(source.positions as Parameters<typeof normalizePositions>[0], 'positions')
    } else if (definition.positionKind === 'samples') {
      samples = normalizeSamples(source.samples, 'samples')
    }

    let meta: JsonValue | undefined
    if (source.meta !== undefined) meta = toJsonValue<JsonValue>(source.meta, 'meta')

    const descriptor: EntityDescriptor = {
      id: source.id,
      type: definition.type,
      layerId,
      selfVisible,
      style,
      ...(position ? { position } : {}),
      ...(positions ? { positions } : {}),
      ...(samples ? { samples } : {}),
      ...(meta !== undefined ? { meta } : {}),
    }
    validateDescriptorPosition(definition, descriptor)
    return descriptor
  }

  private runtimeContext(): RuntimeContext {
    return {
      viewer: this.ctx.viewer,
      layer: this.ctx.layer,
      bus: this.ctx.bus,
      getParticleUpdateCallback: (id) => this.pendingParticleCallback ?? this.particleCallbacks.get(id),
    }
  }

  /** @internal 先做通用 JSON/字段校验，再执行类型自己的语义归一化 */
  private normalizeStyleFor(
    definition: ObjectTypeDefinition,
    input: unknown,
  ): Record<string, JsonValue> {
    const style = normalizeEntityStyle(definition, input)
    return definition.normalizeStyle ? definition.normalizeStyle(style) : style
  }

  private trackRuntime(layerId: string, id: string, runtime: RuntimeHandle): void {
    if (runtime.kind === 'entity') return
    let ids = this.nonEntityByLayer.get(layerId)
    if (!ids) {
      ids = new Set()
      this.nonEntityByLayer.set(layerId, ids)
    }
    ids.add(id)
  }

  private untrackRuntime(layerId: string, id: string, runtime: RuntimeHandle): void {
    if (runtime.kind === 'entity') return
    const ids = this.nonEntityByLayer.get(layerId)
    if (!ids) return
    ids.delete(id)
    if (ids.size === 0) this.nonEntityByLayer.delete(layerId)
  }

  private requireDefinition(type: string): { definition: ObjectTypeDefinition } {
    const definition = this.definitions.get(type)
    if (!definition) throw new Error(`未支持的对象类型: ${type}`)
    return { definition }
  }

  private requireRecord(id: string): ManagedRecord {
    const record = this.records.get(id)
    if (!record) throw new Error(`对象 "${id}" 不存在`)
    return record
  }
}

/* ------------------------------------------------------------------ */
/* 辅助函数                                                            */
/* ------------------------------------------------------------------ */

function cloneDescriptor(descriptor: EntityDescriptor): EntityDescriptor {
  return toJsonValue<EntityDescriptor>(descriptor, 'entity descriptor')
}

function assertAllowedKeys(source: Record<string, unknown>, allowed: Set<string>, label: string): void {
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`${label} 包含不支持的字段 "${key}"`)
  }
}

function validateUpdatePatch(patch: unknown): asserts patch is EntityUpdatePatch {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new TypeError('update patch 必须是对象')
  }
  for (const key of Object.keys(patch as Record<string, unknown>)) {
    if (key === 'id' || key === 'type' || key === 'layerId') {
      throw new TypeError(`update 不允许修改 ${key}，图层变更请使用 changeLayer/moveEntity`)
    }
    if (key === 'selfVisible') {
      throw new TypeError('update 不允许修改 selfVisible，请使用 setSelfVisible')
    }
    if (!UPDATE_PATCH_KEYS.has(key)) throw new TypeError(`update patch 包含不支持的字段 "${key}"`)
  }
}

function validatePositionOptions(definition: ObjectTypeDefinition, options: Record<string, unknown>): void {
  if (definition.positionKind === 'position') {
    if (options.position === undefined || options.position === null) throw new TypeError(`${definition.type} 缺少 position`)
    if (options.positions !== undefined) throw new TypeError(`${definition.type} 不接受 positions`)
    if (options.samples !== undefined) throw new TypeError(`${definition.type} 不接受 samples`)
  } else if (definition.positionKind === 'positions') {
    if (options.positions === undefined || options.positions === null) {
      throw new TypeError(`${definition.type} 缺少 positions`)
    }
    if (options.position !== undefined) throw new TypeError(`${definition.type} 不接受 position`)
    if (options.samples !== undefined) throw new TypeError(`${definition.type} 不接受 samples`)
  } else if (definition.positionKind === 'samples') {
    if (options.samples === undefined || options.samples === null) throw new TypeError(`${definition.type} 缺少 samples`)
    if (options.position !== undefined) throw new TypeError(`${definition.type} 不接受 position`)
    if (options.positions !== undefined) throw new TypeError(`${definition.type} 不接受 positions`)
  } else if (options.position !== undefined || options.positions !== undefined) {
    throw new TypeError(`${definition.type} 不接受 position/positions`)
  } else if (options.samples !== undefined) {
    throw new TypeError(`${definition.type} 不接受 samples`)
  }
}

function resolveLayerInput(layer: LayerManager, layerId: unknown, objectId: string): string {
  if (layerId !== undefined && layerId !== null && typeof layerId !== 'string') {
    throw new TypeError('layerId 必须是字符串')
  }
  return layer.resolveForBind(layerId as string | null | undefined, objectId)
}
