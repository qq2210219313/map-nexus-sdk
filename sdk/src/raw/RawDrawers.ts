import * as Cesium from 'cesium'
import { normalizeEntityStyle, validateDescriptorPosition } from '../entity/entityDefinitions'
import type { EntityRegistry } from '../entity/EntityRegistry'
import type {
  BillboardCreateOptions,
  BoxCreateOptions,
  CorridorCreateOptions,
  CylinderCreateOptions,
  EllipseCreateOptions,
  EllipsoidCreateOptions,
  EntityDescriptor,
  LabelCreateOptions,
  ModelCreateOptions,
  PlaneCreateOptions,
  PointCreateOptions,
  PolygonCreateOptions,
  PolylineCreateOptions,
  PolylineVolumeCreateOptions,
  RectangleCreateOptions,
  WallCreateOptions,
} from '../types/public'
import { normalizePosition, normalizePositions } from '../utils/coord'
import type { IdGenerator } from '../common/id'

export interface RawDrawResult {
  readonly id: string
  readonly type: string
  readonly entity: Cesium.Entity
  readonly raw: Cesium.Entity
  readonly layerId?: undefined
}

export type RawPointOptions = Omit<PointCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawPolylineOptions = Omit<PolylineCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawPolygonOptions = Omit<PolygonCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawModelOptions = Omit<ModelCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawLabelOptions = Omit<LabelCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawBillboardOptions = Omit<BillboardCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawBoxOptions = Omit<BoxCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawCylinderOptions = Omit<CylinderCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawEllipseOptions = Omit<EllipseCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawEllipsoidOptions = Omit<EllipsoidCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawCorridorOptions = Omit<CorridorCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawRectangleOptions = Omit<RectangleCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawWallOptions = Omit<WallCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawPolylineVolumeOptions = Omit<PolylineVolumeCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>
export type RawPlaneOptions = Omit<PlaneCreateOptions, 'id' | 'layerId' | 'selfVisible' | 'meta'>

/**
 * 一级 Drawer：直接包装 Cesium Entity 创建，不绑定图层、不进管理类/事件/同步。
 * 返回结果含原生 Cesium Entity，仅面向二三级封装或高级用法。
 */
export class RawDrawers {
  constructor(
    private readonly viewer: Cesium.Viewer,
    private readonly registry: EntityRegistry,
    private readonly ids: IdGenerator,
    private readonly assertAlive: () => void,
  ) {}

  point(options: RawPointOptions): RawDrawResult {
    return this.draw('entity:point', options as unknown as Record<string, unknown>, 'position')
  }

  line(options: RawPolylineOptions): RawDrawResult {
    return this.polyline(options)
  }

  polyline(options: RawPolylineOptions): RawDrawResult {
    return this.draw('entity:polyline', options as unknown as Record<string, unknown>, 'positions')
  }

  polygon(options: RawPolygonOptions): RawDrawResult {
    return this.draw('entity:polygon', options as unknown as Record<string, unknown>, 'positions')
  }

  model(options: RawModelOptions): RawDrawResult {
    return this.draw('entity:model', options as unknown as Record<string, unknown>, 'position')
  }

  label(options: RawLabelOptions): RawDrawResult {
    return this.draw('entity:label', options as unknown as Record<string, unknown>, 'position')
  }

  billboard(options: RawBillboardOptions): RawDrawResult {
    return this.draw('entity:billboard', options as unknown as Record<string, unknown>, 'position')
  }

  box(options: RawBoxOptions): RawDrawResult {
    return this.draw('entity:box', options as unknown as Record<string, unknown>, 'position')
  }

  cylinder(options: RawCylinderOptions): RawDrawResult {
    return this.draw('entity:cylinder', options as unknown as Record<string, unknown>, 'position')
  }

  ellipse(options: RawEllipseOptions): RawDrawResult {
    return this.draw('entity:ellipse', options as unknown as Record<string, unknown>, 'position')
  }

  ellipsoid(options: RawEllipsoidOptions): RawDrawResult {
    return this.draw('entity:ellipsoid', options as unknown as Record<string, unknown>, 'position')
  }

  corridor(options: RawCorridorOptions): RawDrawResult {
    return this.draw('entity:corridor', options as unknown as Record<string, unknown>, 'positions')
  }

  rectangle(options: RawRectangleOptions): RawDrawResult {
    return this.draw('entity:rectangle', options as unknown as Record<string, unknown>, 'none')
  }

  wall(options: RawWallOptions): RawDrawResult {
    return this.draw('entity:wall', options as unknown as Record<string, unknown>, 'positions')
  }

  polylineVolume(options: RawPolylineVolumeOptions): RawDrawResult {
    return this.draw('entity:polylineVolume', options as unknown as Record<string, unknown>, 'positions')
  }

  plane(options: RawPlaneOptions): RawDrawResult {
    return this.draw('entity:plane', options as unknown as Record<string, unknown>, 'position')
  }

  private draw(
    type: string,
    options: Record<string, unknown>,
    positionKind: 'position' | 'positions' | 'none',
  ): RawDrawResult {
    this.assertAlive()
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError(`${type} raw 参数必须是对象`)
    }
    const allowed = new Set(['position', 'positions', 'style'])
    for (const key of Object.keys(options)) {
      if (!allowed.has(key)) throw new TypeError(`${type} raw 参数不支持字段 "${key}"`)
    }
    const definition = this.registry.getTypeDefinition(type)
    if (!definition || !definition.applyToEntity) throw new Error(`未支持的 raw 类型: ${type}`)
    if (positionKind === 'position' && options.position === undefined) throw new TypeError(`${type} 缺少 position`)
    if (positionKind === 'positions' && options.positions === undefined) throw new TypeError(`${type} 缺少 positions`)

    const style = normalizeEntityStyle(definition, options.style)
    const position = positionKind === 'position'
      ? normalizePosition(options.position as Parameters<typeof normalizePosition>[0], 'position')
      : undefined
    const positions = positionKind === 'positions'
      ? normalizePositions(options.positions as Parameters<typeof normalizePositions>[0], 'positions')
      : undefined
    const id = this.ids.next('raw')
    const descriptor: EntityDescriptor = {
      id,
      type,
      layerId: '',
      selfVisible: true,
      style,
      ...(position ? { position } : {}),
      ...(positions ? { positions } : {}),
    }
    validateDescriptorPosition(definition, descriptor)
    const entity = new Cesium.Entity({ id, show: true })
    definition.applyToEntity(entity, descriptor)
    this.viewer.entities.add(entity)
    return { id, type, entity, raw: entity, layerId: undefined }
  }
}
