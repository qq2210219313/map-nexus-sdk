import type { EventBus } from '../map/EventBus'
import type { EntityRegistry } from './EntityRegistry'
import type {
  BillboardCreateOptions,
  BoxCreateOptions,
  CorridorCreateOptions,
  CylinderCreateOptions,
  EllipseCreateOptions,
  EllipsoidCreateOptions,
  EntityInfo,
  EntityStyleMap,
  EntityType,
  EntityUpdatePatch,
  EventHandler,
  LabelCreateOptions,
  ModelCreateOptions,
  ParticleSystemCreateOptions,
  ParticleUpdateCallback,
  PathCreateOptions,
  PlaneCreateOptions,
  PointCreateOptions,
  PolygonCreateOptions,
  PolylineCreateOptions,
  PolylineVolumeCreateOptions,
  PrimitiveType,
  RectangleCreateOptions,
  WallCreateOptions,
  TypedEntityInfo,
} from '../types/public'

/** Primitive 入口：与 entity 共享 id 空间、图层与事件体系 */
export class PrimitiveManager {
  constructor(
    private readonly registry: EntityRegistry,
    private readonly bus: EventBus,
    private readonly assertAlive: () => void,
  ) {}

  point(options: PointCreateOptions): string {
    return this.create('primitive:point', options)
  }

  polyline(options: PolylineCreateOptions): string {
    return this.create('primitive:polyline', options)
  }

  billboard(options: BillboardCreateOptions): string {
    return this.create('primitive:billboard', options)
  }

  label(options: LabelCreateOptions): string {
    return this.create('primitive:label', options)
  }

  model(options: ModelCreateOptions): string {
    return this.create('primitive:model', options)
  }

  polygon(options: PolygonCreateOptions): string {
    return this.create('primitive:polygon', options)
  }

  box(options: BoxCreateOptions): string {
    return this.create('primitive:box', options)
  }

  cylinder(options: CylinderCreateOptions): string {
    return this.create('primitive:cylinder', options)
  }

  ellipse(options: EllipseCreateOptions): string {
    return this.create('primitive:ellipse', options)
  }

  ellipsoid(options: EllipsoidCreateOptions): string {
    return this.create('primitive:ellipsoid', options)
  }

  corridor(options: CorridorCreateOptions): string {
    return this.create('primitive:corridor', options)
  }

  rectangle(options: RectangleCreateOptions): string {
    return this.create('primitive:rectangle', options)
  }

  wall(options: WallCreateOptions): string {
    return this.create('primitive:wall', options)
  }

  polylineVolume(options: PolylineVolumeCreateOptions): string {
    return this.create('primitive:polylineVolume', options)
  }

  plane(options: PlaneCreateOptions): string {
    return this.create('primitive:plane', options)
  }

  path(options: PathCreateOptions): string {
    return this.create('primitive:path', options)
  }

  particleSystem(options: ParticleSystemCreateOptions): string {
    this.assertAlive()
    return this.registry.createPrimitiveParticleSystem(options)
  }

  particle(options: ParticleSystemCreateOptions): string {
    return this.particleSystem(options)
  }

  setParticleUpdateCallback(id: string, callback: ParticleUpdateCallback | undefined): void {
    this.assertAlive()
    this.requirePrimitive(id)
    this.registry.setParticleUpdateCallback(id, callback)
  }

  get(id: string): EntityInfo | null
  get<T extends PrimitiveType>(id: string, type: T): TypedEntityInfo<T> | null
  get(id: string, type?: PrimitiveType): EntityInfo | null {
    this.assertAlive()
    const info = this.registry.get(id)
    if (!info || !info.type.startsWith('primitive:')) return null
    if (type !== undefined && info.type !== type) return null
    return info
  }

  update(id: string, patch: EntityUpdatePatch): void
  update<T extends PrimitiveType>(
    id: string,
    type: T,
    patch: EntityUpdatePatch<EntityStyleMap[T]>,
  ): void
  update(id: string, second: EntityUpdatePatch | EntityType, third?: EntityUpdatePatch): void {
    this.assertAlive()
    this.requirePrimitive(id)
    if (typeof second === 'string') {
      const info = this.requirePrimitive(id)
      if (info.type !== second) {
        throw new TypeError(`对象 "${id}" 的类型是 ${info.type}，不是 ${second}`)
      }
      if (!third || typeof third !== 'object' || Array.isArray(third)) {
        throw new TypeError('update 缺少补丁参数')
      }
      this.registry.update(id, third)
      return
    }
    const patch = second
    this.registry.update(id, patch)
  }

  remove(id: string): void {
    this.assertAlive()
    this.requirePrimitive(id)
    this.registry.remove(id)
  }

  changeLayer(id: string, targetLayerId: string): void {
    this.assertAlive()
    this.requirePrimitive(id)
    this.registry.changeLayer(id, targetLayerId)
  }

  setSelfVisible(id: string, visible: boolean): void {
    this.assertAlive()
    this.requirePrimitive(id)
    this.registry.setSelfVisible(id, visible)
  }

  /** 仅检查 primitive 对象是否存在（entity 类型即使 id 相同也返回 false）。 */
  has(id: string): boolean {
    this.assertAlive()
    const info = this.registry.get(id)
    return Boolean(info && info.type.startsWith('primitive:'))
  }

  listByLayer(layerId: string): EntityInfo[] {
    this.assertAlive()
    return this.registry.listByLayer(layerId).filter((info) => info.type.startsWith('primitive:'))
  }

  on(action: string, handler: EventHandler): string {
    this.assertAlive()
    return this.bus.on(action.includes(':') ? action : `primitive:${action}`, handler)
  }

  off(token: string): void {
    this.bus.off(token)
  }

  private create(type: string, options: object): string {
    this.assertAlive()
    return this.registry.createObject(type, options as Record<string, unknown>)
  }

  private requirePrimitive(id: string): EntityInfo {
    const info = this.registry.get(id)
    if (!info) throw new Error(`对象 "${id}" 不存在`)
    if (!info.type.startsWith('primitive:')) throw new Error(`对象 "${id}" 不是 primitive 类型`)
    return info
  }
}
