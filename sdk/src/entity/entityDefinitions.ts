import * as Cesium from 'cesium'
import { normalizeObjectStyle } from '../common/json'
import type {
  EntityDescriptor,
  HeightReferenceInput,
  JsonValue,
  ParticleUpdateCallback,
} from '../types/public'
import { toCartesian3 } from '../utils/coord'
import type { LayerManager } from '../layer/LayerManager'
import type { EventBus } from '../map/EventBus'

export interface RuntimeContext {
  viewer: Cesium.Viewer
  layer: LayerManager
  bus: EventBus
  /** @internal 非序列化本地选项：按对象 id 获取粒子更新回调 */
  getParticleUpdateCallback?: (id: string) => ParticleUpdateCallback | undefined
}

export type RuntimeHandle =
  | { kind: 'entity'; entity: Cesium.Entity; layerId: string }
  | {
      kind: 'other'
      dispose: () => void
      setVisible?: (layerVisible: boolean, selfVisible: boolean) => void
      update?: (descriptor: EntityDescriptor) => void
      /** @internal 仅为 tileset 运行时提供，用于原生能力与管理器桥接 */
      getTileset?: () => Cesium.Cesium3DTileset | null
    }

export interface ObjectTypeDefinition {
  readonly type: string
  readonly module: 'entity' | 'primitive' | 'tileset' | 'dataSource'
  readonly positionKind: 'position' | 'positions' | 'samples' | 'none'
  readonly styleKeys: readonly string[]
  readonly styleRequired: boolean
  readonly requiredStyleKeys: readonly string[]
  /** 是否进入场景同步导出（path/particleSystem/cluster 为 false） */
  readonly sync: boolean
  /** 可选：针对该类型做语义归一化（如裁剪平面归一化），返回的 style 才是描述模型最终存储值 */
  normalizeStyle?(style: Record<string, JsonValue>): Record<string, JsonValue>
  /** Entity 类型：把描述写入 Cesium Entity（供 RawDrawers 复用与导入前校验） */
  applyToEntity?(entity: Cesium.Entity, descriptor: EntityDescriptor): void
  /** 非 Entity 类型的描述校验（不访问 Viewer，供导入前校验） */
  validateDescriptor?(descriptor: EntityDescriptor): void
  createRuntime(descriptor: EntityDescriptor, ctx: RuntimeContext): RuntimeHandle
  updateRuntime(runtime: RuntimeHandle, descriptor: EntityDescriptor, ctx: RuntimeContext): void
  disposeRuntime(runtime: RuntimeHandle, descriptor: EntityDescriptor, ctx: RuntimeContext): void
  moveRuntime(
    runtime: RuntimeHandle,
    fromLayerId: string,
    toLayerId: string,
    descriptor: EntityDescriptor,
    ctx: RuntimeContext,
  ): void
  setRuntimeVisible(runtime: RuntimeHandle, layerVisible: boolean, selfVisible: boolean, descriptor: EntityDescriptor): void
}

/* ------------------------------------------------------------------ */
/* 样式读取与校验                                                        */
/* ------------------------------------------------------------------ */

type EnumMap<T extends string> = Record<T, number>

const HEIGHT_REFERENCE: EnumMap<HeightReferenceInput> = {
  none: Cesium.HeightReference.NONE,
  clampToGround: Cesium.HeightReference.CLAMP_TO_GROUND,
  relativeToGround: Cesium.HeightReference.RELATIVE_TO_GROUND,
}

const HORIZONTAL_ORIGIN: Record<'left' | 'center' | 'right', number> = {
  left: Cesium.HorizontalOrigin.LEFT,
  center: Cesium.HorizontalOrigin.CENTER,
  right: Cesium.HorizontalOrigin.RIGHT,
}

const VERTICAL_ORIGIN: Record<'bottom' | 'center' | 'top', number> = {
  bottom: Cesium.VerticalOrigin.BOTTOM,
  center: Cesium.VerticalOrigin.CENTER,
  top: Cesium.VerticalOrigin.TOP,
}

const LABEL_STYLE: Record<'fill' | 'outline' | 'fill_and_outline', number> = {
  fill: Cesium.LabelStyle.FILL,
  outline: Cesium.LabelStyle.OUTLINE,
  fill_and_outline: Cesium.LabelStyle.FILL_AND_OUTLINE,
}

const COLOR_BLEND_MODE: Record<'highlight' | 'replace' | 'mix', number> = {
  highlight: Cesium.ColorBlendMode.HIGHLIGHT,
  replace: Cesium.ColorBlendMode.REPLACE,
  mix: Cesium.ColorBlendMode.MIX,
}

interface NumberRule {
  min?: number
  exclusiveMin?: boolean
}

function checkNumber(value: unknown, label: string, rule?: NumberRule): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${label} 必须是有限数字`)
  }
  if (rule?.min !== undefined) {
    if (rule.exclusiveMin ? value <= rule.min : value < rule.min) {
      throw new RangeError(`${label} 必须${rule.exclusiveMin ? '大于' : '大于等于'} ${rule.min}`)
    }
  }
  return value
}

export class StyleReader {
  constructor(
    private readonly style: Record<string, JsonValue>,
    private readonly typeName: string,
  ) {}

  private fail(key: string, message: string): never {
    throw new TypeError(`${this.typeName}.style.${key} ${message}`)
  }

  private read(key: string): JsonValue | undefined {
    return this.style[key]
  }

  str(key: string): string | undefined {
    const value = this.read(key)
    if (value === undefined) return undefined
    if (typeof value !== 'string') this.fail(key, '必须是字符串')
    return value
  }

  reqStr(key: string, allowEmpty = false): string {
    const value = this.str(key)
    if (value === undefined) this.fail(key, '不能为空')
    if (!allowEmpty && value.length === 0) this.fail(key, '不能为空字符串')
    return value
  }

  num(key: string, rule?: NumberRule): number | undefined {
    const value = this.read(key)
    if (value === undefined) return undefined
    return checkNumber(value, `${this.typeName}.style.${key}`, rule)
  }

  reqNum(key: string, rule?: NumberRule): number {
    const value = this.num(key, rule)
    if (value === undefined) this.fail(key, '不能为空')
    return value
  }

  bool(key: string, fallback: boolean): boolean {
    const value = this.read(key)
    if (value === undefined) return fallback
    if (typeof value !== 'boolean') this.fail(key, '必须是布尔值')
    return value
  }

  color(key: string, fallback: Cesium.Color): Cesium.Color {
    const value = this.str(key)
    if (value === undefined) return fallback
    const color = Cesium.Color.fromCssColorString(value)
    if (!color) this.fail(key, `不是合法颜色值: ${value}`)
    return color
  }

  optionalColor(key: string): Cesium.Color | undefined {
    const value = this.str(key)
    if (value === undefined) return undefined
    const color = Cesium.Color.fromCssColorString(value)
    if (!color) this.fail(key, `不是合法颜色值: ${value}`)
    return color
  }

  heightReference(key = 'heightReference'): Cesium.HeightReference | undefined {
    const value = this.str(key)
    if (value === undefined) return undefined
    if (!(value in HEIGHT_REFERENCE)) this.fail(key, `必须是 none/clampToGround/relativeToGround`)
    return HEIGHT_REFERENCE[value as HeightReferenceInput]
  }

  enumValue<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
    const value = this.str(key)
    if (value === undefined) return fallback
    if (!(allowed as readonly string[]).includes(value)) {
      this.fail(key, `必须是 ${allowed.join('/')} 之一`)
    }
    return value as T
  }

  pixelOffset(key: string): Cesium.Cartesian2 | undefined {
    const value = this.read(key)
    if (value === undefined) return undefined
    if (typeof value !== 'object' || value === null || Array.isArray(value)) this.fail(key, '必须是 { x, y }')
    const source = value as Record<string, JsonValue>
    const x = checkNumber(source.x, `${this.typeName}.style.${key}.x`)
    const y = checkNumber(source.y, `${this.typeName}.style.${key}.y`)
    return new Cesium.Cartesian2(x, y)
  }

  scaleByDistance(key: string): Cesium.NearFarScalar | undefined {
    const value = this.read(key)
    if (value === undefined) return undefined
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      this.fail(key, '必须是 { near, nearValue, far, farValue }')
    }
    const source = value as Record<string, JsonValue>
    return new Cesium.NearFarScalar(
      checkNumber(source.near, `${this.typeName}.style.${key}.near`),
      checkNumber(source.nearValue, `${this.typeName}.style.${key}.nearValue`),
      checkNumber(source.far, `${this.typeName}.style.${key}.far`),
      checkNumber(source.farValue, `${this.typeName}.style.${key}.farValue`),
    )
  }

  distanceDisplayCondition(key: string): Cesium.DistanceDisplayCondition | undefined {
    const value = this.read(key)
    if (value === undefined) return undefined
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      this.fail(key, '必须是 { near, far }')
    }
    const source = value as Record<string, JsonValue>
    const near = checkNumber(source.near, `${this.typeName}.style.${key}.near`)
    const far = checkNumber(source.far, `${this.typeName}.style.${key}.far`)
    if (near > far) this.fail(key, '的 near 不能大于 far')
    return new Cesium.DistanceDisplayCondition(near, far)
  }

  orientation(key: string = 'orientation'): Cesium.HeadingPitchRoll | undefined {
    const value = this.read(key)
    if (value === undefined) return undefined
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      this.fail(key, '必须是 { heading?, pitch?, roll? }')
    }
    const source = value as Record<string, JsonValue>
    const read = (name: string): number =>
      source[name] === undefined
        ? 0
        : checkNumber(source[name], `${this.typeName}.style.${key}.${name}`)
    return new Cesium.HeadingPitchRoll(
      Cesium.Math.toRadians(read('heading')),
      Cesium.Math.toRadians(read('pitch')),
      Cesium.Math.toRadians(read('roll')),
    )
  }

  enumNumber<T extends string>(key: string, map: Record<T, number>, fallback: T): number {
    const value = this.enumValue(key, Object.keys(map) as T[], fallback)
    return map[value]
  }

  horizontalOrigin(key = 'horizontalOrigin'): number | undefined {
    const value = this.str(key)
    if (value === undefined) return undefined
    if (!(value in HORIZONTAL_ORIGIN)) this.fail(key, '必须是 left/center/right')
    return HORIZONTAL_ORIGIN[value as keyof typeof HORIZONTAL_ORIGIN]
  }

  verticalOrigin(key = 'verticalOrigin'): number | undefined {
    const value = this.str(key)
    if (value === undefined) return undefined
    if (!(value in VERTICAL_ORIGIN)) this.fail(key, '必须是 bottom/center/top')
    return VERTICAL_ORIGIN[value as keyof typeof VERTICAL_ORIGIN]
  }

  object(key: string): Record<string, JsonValue> {
    const value = this.read(key)
    if (value === undefined) this.fail(key, '不能为空')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) this.fail(key, '必须是对象')
    return value as Record<string, JsonValue>
  }

  numbers(key: string, rule?: NumberRule): number[] | undefined {
    const value = this.read(key)
    if (value === undefined) return undefined
    if (!Array.isArray(value)) this.fail(key, '必须是数字数组')
    return value.map((item, index) => checkNumber(item, `${this.typeName}.style.${key}[${index}]`, rule))
  }
}

export function readObjectNumber(
  source: Record<string, JsonValue>,
  key: string,
  label: string,
  rule?: NumberRule,
): number {
  return checkNumber(source[key], label, rule)
}

export function requirePosition(descriptor: EntityDescriptor): Cesium.Cartesian3 {
  if (!descriptor.position) throw new Error(`${descriptor.type} 缺少 position`)
  return toCartesian3(descriptor.position)
}

export function requirePositions(descriptor: EntityDescriptor): Cesium.Cartesian3[] {
  if (!descriptor.positions || descriptor.positions.length === 0) throw new Error(`${descriptor.type} 缺少 positions`)
  return descriptor.positions.map(toCartesian3)
}

function applyOrientation(
  entity: Cesium.Entity,
  position: Cesium.Cartesian3,
  hpr: Cesium.HeadingPitchRoll | undefined,
): void {
  entity.orientation = hpr
    ? new Cesium.ConstantProperty(Cesium.Transforms.headingPitchRollQuaternion(position, hpr))
    : undefined
}

/* ------------------------------------------------------------------ */
/* 各类型定义                                                           */
/* ------------------------------------------------------------------ */

interface EntityTypeConfig {
  type: string
  positionKind: ObjectTypeDefinition['positionKind']
  styleKeys: readonly string[]
  styleRequired?: boolean
  requiredStyleKeys?: readonly string[]
  sync?: boolean
  apply: (entity: Cesium.Entity, descriptor: EntityDescriptor) => void
}

function defineEntityType(config: EntityTypeConfig): ObjectTypeDefinition {
  const definition: ObjectTypeDefinition = {
    type: config.type,
    module: 'entity',
    positionKind: config.positionKind,
    styleKeys: config.styleKeys,
    styleRequired: config.styleRequired ?? false,
    requiredStyleKeys: config.requiredStyleKeys ?? [],
    sync: config.sync ?? true,
    applyToEntity(entity, descriptor) {
      config.apply(entity, descriptor)
    },
    createRuntime(descriptor, ctx) {
      const entity = new Cesium.Entity({ id: descriptor.id, show: descriptor.selfVisible })
      definition.applyToEntity!(entity, descriptor)
      const dataSource = ctx.layer.getDataSource(descriptor.layerId)
      if (!dataSource) throw new Error(`图层 ${descriptor.layerId} 不存在，无法创建实体`)
      dataSource.entities.add(entity)
      return { kind: 'entity', entity, layerId: descriptor.layerId }
    },
    updateRuntime(runtime, descriptor) {
      if (runtime.kind !== 'entity') throw new Error('实体类型定义收到非实体运行时')
      definition.applyToEntity!(runtime.entity, descriptor)
      runtime.entity.show = descriptor.selfVisible
    },
    disposeRuntime(runtime, descriptor, ctx) {
      if (runtime.kind !== 'entity') return
      const dataSource = ctx.layer.getDataSource(descriptor.layerId)
      dataSource?.entities.remove(runtime.entity)
    },
    moveRuntime(runtime, fromLayerId, toLayerId, descriptor, ctx) {
      if (runtime.kind !== 'entity') return
      const source = ctx.layer.getDataSource(fromLayerId)
      const target = ctx.layer.getDataSource(toLayerId)
      source?.entities.remove(runtime.entity)
      target?.entities.add(runtime.entity)
      runtime.layerId = toLayerId
      runtime.entity.show = descriptor.selfVisible
    },
    setRuntimeVisible(runtime, _layerVisible, selfVisible) {
      if (runtime.kind === 'entity') runtime.entity.show = selfVisible
    },
  }
  return definition
}

export const POINT_STYLE_KEYS = [
  'pixelSize',
  'color',
  'outlineColor',
  'outlineWidth',
  'heightReference',
  'disableDepthTestDistance',
  'scaleByDistance',
  'distanceDisplayCondition',
] as const

export const POLYLINE_STYLE_KEYS = [
  'width',
  'color',
  'clampToGround',
  'depthFailMaterial',
  'zIndex',
  'distanceDisplayCondition',
] as const

export const POLYGON_STYLE_KEYS = [
  'fill',
  'fillColor',
  'outline',
  'outlineColor',
  'outlineWidth',
  'height',
  'extrudedHeight',
  'heightReference',
  'perPositionHeight',
] as const

export const BILLBOARD_STYLE_KEYS = [
  'image',
  'width',
  'height',
  'scale',
  'color',
  'rotation',
  'horizontalOrigin',
  'verticalOrigin',
  'pixelOffset',
  'heightReference',
  'disableDepthTestDistance',
  'sizeInMeters',
  'scaleByDistance',
  'distanceDisplayCondition',
] as const

export const LABEL_STYLE_KEYS = [
  'text',
  'font',
  'fillColor',
  'outlineColor',
  'outlineWidth',
  'style',
  'horizontalOrigin',
  'verticalOrigin',
  'pixelOffset',
  'scale',
  'showBackground',
  'backgroundColor',
  'backgroundPadding',
  'heightReference',
  'disableDepthTestDistance',
  'scaleByDistance',
  'distanceDisplayCondition',
] as const

export const MODEL_STYLE_KEYS = [
  'uri',
  'scale',
  'minimumPixelSize',
  'maximumScale',
  'color',
  'colorBlendMode',
  'colorBlendAmount',
  'heightReference',
  'silhouetteColor',
  'silhouetteSize',
  'orientation',
  'distanceDisplayCondition',
] as const

export const BOX_STYLE_KEYS = [
  'dimensions',
  'color',
  'outline',
  'outlineColor',
  'outlineWidth',
  'heightReference',
  'orientation',
] as const

export const CYLINDER_STYLE_KEYS = [
  'length',
  'topRadius',
  'bottomRadius',
  'color',
  'outline',
  'outlineColor',
  'outlineWidth',
  'heightReference',
  'orientation',
] as const

export const ELLIPSE_STYLE_KEYS = [
  'semiMajorAxis',
  'semiMinorAxis',
  'height',
  'extrudedHeight',
  'rotation',
  'fill',
  'fillColor',
  'outline',
  'outlineColor',
  'outlineWidth',
  'heightReference',
] as const

export const ELLIPSOID_STYLE_KEYS = [
  'radii',
  'color',
  'outline',
  'outlineColor',
  'outlineWidth',
  'heightReference',
  'orientation',
] as const

export const CORRIDOR_STYLE_KEYS = [
  'width',
  'height',
  'extrudedHeight',
  'fill',
  'fillColor',
  'outline',
  'outlineColor',
  'outlineWidth',
  'heightReference',
] as const

export const RECTANGLE_STYLE_KEYS = [
  'coordinates',
  'height',
  'extrudedHeight',
  'rotation',
  'fill',
  'fillColor',
  'outline',
  'outlineColor',
  'outlineWidth',
  'heightReference',
] as const

export const WALL_STYLE_KEYS = [
  'maximumHeights',
  'minimumHeights',
  'fill',
  'fillColor',
  'outline',
  'outlineColor',
  'outlineWidth',
] as const

export const POLYLINE_VOLUME_STYLE_KEYS = [
  'shape',
  'fill',
  'fillColor',
  'outline',
  'outlineColor',
  'outlineWidth',
] as const

export const PLANE_STYLE_KEYS = [
  'dimensions',
  'normal',
  'color',
  'outline',
  'outlineColor',
  'outlineWidth',
  'orientation',
] as const

const PATH_STYLE_KEYS = [
  'width',
  'color',
  'leadTime',
  'trailTime',
  'resolution',
  'distanceDisplayCondition',
  'interpolation',
] as const

const PARTICLE_SYSTEM_STYLE_KEYS = [
  'image',
  'startColor',
  'endColor',
  'startScale',
  'endScale',
  'minimumParticleLife',
  'maximumParticleLife',
  'minimumSpeed',
  'maximumSpeed',
  'imageSize',
  'minimumImageSize',
  'maximumImageSize',
  'emissionRate',
  'lifetime',
  'loop',
  'bursts',
  'minimumMass',
  'maximumMass',
  'sizeInMeters',
  'emitter',
  'orientation',
] as const

export const ENTITY_TYPE_DEFINITIONS: readonly ObjectTypeDefinition[] = [
  defineEntityType({
    type: 'entity:point',
    positionKind: 'position',
    styleKeys: POINT_STYLE_KEYS,
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:point')
      const options: Cesium.PointGraphics.ConstructorOptions = {
        pixelSize: reader.num('pixelSize', { min: 0 }) ?? 8,
        color: reader.color('color', Cesium.Color.WHITE),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 0,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
        disableDepthTestDistance: reader.num('disableDepthTestDistance'),
        scaleByDistance: reader.scaleByDistance('scaleByDistance'),
        distanceDisplayCondition: reader.distanceDisplayCondition('distanceDisplayCondition'),
      }
      entity.position = new Cesium.ConstantPositionProperty(requirePosition(descriptor))
      entity.point = new Cesium.PointGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:polyline',
    positionKind: 'positions',
    styleKeys: POLYLINE_STYLE_KEYS,
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:polyline')
      const options: Cesium.PolylineGraphics.ConstructorOptions = {
        positions: requirePositions(descriptor),
        width: reader.num('width', { min: 0 }) ?? 2,
        material: reader.color('color', Cesium.Color.WHITE),
        depthFailMaterial: reader.optionalColor('depthFailMaterial'),
        clampToGround: reader.bool('clampToGround', false),
        zIndex: reader.num('zIndex') ?? 0,
        distanceDisplayCondition: reader.distanceDisplayCondition('distanceDisplayCondition'),
      }
      entity.polyline = new Cesium.PolylineGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:polygon',
    positionKind: 'positions',
    styleKeys: POLYGON_STYLE_KEYS,
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:polygon')
      const options: Cesium.PolygonGraphics.ConstructorOptions = {
        hierarchy: new Cesium.PolygonHierarchy(requirePositions(descriptor)),
        fill: reader.bool('fill', true),
        material: reader.color('fillColor', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        height: reader.num('height'),
        extrudedHeight: reader.num('extrudedHeight'),
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
        perPositionHeight: reader.bool('perPositionHeight', false),
      }
      entity.polygon = new Cesium.PolygonGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:billboard',
    positionKind: 'position',
    styleKeys: BILLBOARD_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['image'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:billboard')
      const options: Cesium.BillboardGraphics.ConstructorOptions = {
        image: reader.reqStr('image'),
        width: reader.num('width', { min: 0 }),
        height: reader.num('height', { min: 0 }),
        scale: reader.num('scale', { min: 0 }) ?? 1,
        color: reader.color('color', Cesium.Color.WHITE),
        rotation: Cesium.Math.toRadians(reader.num('rotation') ?? 0),
        horizontalOrigin: reader.horizontalOrigin(),
        verticalOrigin: reader.verticalOrigin(),
        pixelOffset: reader.pixelOffset('pixelOffset'),
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
        disableDepthTestDistance: reader.num('disableDepthTestDistance'),
        sizeInMeters: reader.bool('sizeInMeters', false),
        scaleByDistance: reader.scaleByDistance('scaleByDistance'),
        distanceDisplayCondition: reader.distanceDisplayCondition('distanceDisplayCondition'),
      }
      entity.position = new Cesium.ConstantPositionProperty(requirePosition(descriptor))
      entity.billboard = new Cesium.BillboardGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:label',
    positionKind: 'position',
    styleKeys: LABEL_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['text'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:label')
      const options: Cesium.LabelGraphics.ConstructorOptions = {
        text: reader.reqStr('text', true),
        font: reader.str('font') ?? '14px sans-serif',
        fillColor: reader.color('fillColor', Cesium.Color.WHITE),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        style: reader.enumNumber('style', LABEL_STYLE, 'fill'),
        horizontalOrigin: reader.horizontalOrigin(),
        verticalOrigin: reader.verticalOrigin(),
        pixelOffset: reader.pixelOffset('pixelOffset'),
        scale: reader.num('scale', { min: 0 }) ?? 1,
        showBackground: reader.bool('showBackground', false),
        backgroundColor: reader.color('backgroundColor', Cesium.Color.BLACK),
        backgroundPadding: reader.pixelOffset('backgroundPadding'),
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
        disableDepthTestDistance: reader.num('disableDepthTestDistance'),
        scaleByDistance: reader.scaleByDistance('scaleByDistance'),
        distanceDisplayCondition: reader.distanceDisplayCondition('distanceDisplayCondition'),
      }
      entity.position = new Cesium.ConstantPositionProperty(requirePosition(descriptor))
      entity.label = new Cesium.LabelGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:model',
    positionKind: 'position',
    styleKeys: MODEL_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['uri'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:model')
      const options: Cesium.ModelGraphics.ConstructorOptions = {
        uri: reader.reqStr('uri'),
        scale: reader.num('scale', { min: 0 }) ?? 1,
        minimumPixelSize: reader.num('minimumPixelSize', { min: 0 }) ?? 0,
        maximumScale: reader.num('maximumScale', { min: 0 }),
        color: reader.color('color', Cesium.Color.WHITE),
        colorBlendMode: reader.enumNumber('colorBlendMode', COLOR_BLEND_MODE, 'highlight'),
        colorBlendAmount: reader.num('colorBlendAmount', { min: 0 }) ?? 0,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
        silhouetteColor: reader.optionalColor('silhouetteColor'),
        silhouetteSize: reader.num('silhouetteSize', { min: 0 }) ?? 0,
        distanceDisplayCondition: reader.distanceDisplayCondition('distanceDisplayCondition'),
      }
      const position = requirePosition(descriptor)
      entity.position = new Cesium.ConstantPositionProperty(position)
      entity.model = new Cesium.ModelGraphics(options)
      applyOrientation(entity, position, reader.orientation())
    },
  }),
  defineEntityType({
    type: 'entity:box',
    positionKind: 'position',
    styleKeys: BOX_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['dimensions'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:box')
      const dimensions = reader.object('dimensions')
      const length = readObjectNumber(dimensions, 'length', 'entity:box.style.dimensions.length', { min: 0, exclusiveMin: true })
      const width = readObjectNumber(dimensions, 'width', 'entity:box.style.dimensions.width', { min: 0, exclusiveMin: true })
      const height = readObjectNumber(dimensions, 'height', 'entity:box.style.dimensions.height', { min: 0, exclusiveMin: true })
      const options: Cesium.BoxGraphics.ConstructorOptions = {
        dimensions: new Cesium.Cartesian3(length, width, height),
        material: reader.color('color', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
      }
      const position = requirePosition(descriptor)
      entity.position = new Cesium.ConstantPositionProperty(position)
      entity.box = new Cesium.BoxGraphics(options)
      applyOrientation(entity, position, reader.orientation())
    },
  }),
  defineEntityType({
    type: 'entity:cylinder',
    positionKind: 'position',
    styleKeys: CYLINDER_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['length', 'topRadius', 'bottomRadius'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:cylinder')
      const options: Cesium.CylinderGraphics.ConstructorOptions = {
        length: reader.reqNum('length', { min: 0, exclusiveMin: true }),
        topRadius: reader.reqNum('topRadius', { min: 0 }),
        bottomRadius: reader.reqNum('bottomRadius', { min: 0 }),
        material: reader.color('color', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
      }
      const position = requirePosition(descriptor)
      entity.position = new Cesium.ConstantPositionProperty(position)
      entity.cylinder = new Cesium.CylinderGraphics(options)
      applyOrientation(entity, position, reader.orientation())
    },
  }),
  defineEntityType({
    type: 'entity:ellipse',
    positionKind: 'position',
    styleKeys: ELLIPSE_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['semiMajorAxis', 'semiMinorAxis'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:ellipse')
      const options: Cesium.EllipseGraphics.ConstructorOptions = {
        semiMajorAxis: reader.reqNum('semiMajorAxis', { min: 0, exclusiveMin: true }),
        semiMinorAxis: reader.reqNum('semiMinorAxis', { min: 0, exclusiveMin: true }),
        height: reader.num('height'),
        extrudedHeight: reader.num('extrudedHeight'),
        rotation: Cesium.Math.toRadians(reader.num('rotation') ?? 0),
        fill: reader.bool('fill', true),
        material: reader.color('fillColor', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
      }
      entity.position = new Cesium.ConstantPositionProperty(requirePosition(descriptor))
      entity.ellipse = new Cesium.EllipseGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:ellipsoid',
    positionKind: 'position',
    styleKeys: ELLIPSOID_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['radii'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:ellipsoid')
      const radii = reader.object('radii')
      const x = readObjectNumber(radii, 'x', 'entity:ellipsoid.style.radii.x', { min: 0, exclusiveMin: true })
      const y = readObjectNumber(radii, 'y', 'entity:ellipsoid.style.radii.y', { min: 0, exclusiveMin: true })
      const z = readObjectNumber(radii, 'z', 'entity:ellipsoid.style.radii.z', { min: 0, exclusiveMin: true })
      const options: Cesium.EllipsoidGraphics.ConstructorOptions = {
        radii: new Cesium.Cartesian3(x, y, z),
        material: reader.color('color', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
      }
      const position = requirePosition(descriptor)
      entity.position = new Cesium.ConstantPositionProperty(position)
      entity.ellipsoid = new Cesium.EllipsoidGraphics(options)
      applyOrientation(entity, position, reader.orientation())
    },
  }),
  defineEntityType({
    type: 'entity:corridor',
    positionKind: 'positions',
    styleKeys: CORRIDOR_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['width'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:corridor')
      const options: Cesium.CorridorGraphics.ConstructorOptions = {
        positions: requirePositions(descriptor),
        width: reader.reqNum('width', { min: 0, exclusiveMin: true }),
        height: reader.num('height'),
        extrudedHeight: reader.num('extrudedHeight'),
        fill: reader.bool('fill', true),
        material: reader.color('fillColor', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
      }
      entity.corridor = new Cesium.CorridorGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:rectangle',
    positionKind: 'none',
    styleKeys: RECTANGLE_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['coordinates'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:rectangle')
      const coordinates = reader.object('coordinates')
      const west = readObjectNumber(coordinates, 'west', 'entity:rectangle.style.coordinates.west')
      const south = readObjectNumber(coordinates, 'south', 'entity:rectangle.style.coordinates.south')
      const east = readObjectNumber(coordinates, 'east', 'entity:rectangle.style.coordinates.east')
      const north = readObjectNumber(coordinates, 'north', 'entity:rectangle.style.coordinates.north')
      const options: Cesium.RectangleGraphics.ConstructorOptions = {
        coordinates: Cesium.Rectangle.fromDegrees(west, south, east, north),
        height: reader.num('height'),
        extrudedHeight: reader.num('extrudedHeight'),
        rotation: Cesium.Math.toRadians(reader.num('rotation') ?? 0),
        fill: reader.bool('fill', true),
        material: reader.color('fillColor', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
        heightReference: reader.heightReference() ?? Cesium.HeightReference.NONE,
      }
      entity.rectangle = new Cesium.RectangleGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:wall',
    positionKind: 'positions',
    styleKeys: WALL_STYLE_KEYS,
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:wall')
      const options: Cesium.WallGraphics.ConstructorOptions = {
        positions: requirePositions(descriptor),
        maximumHeights: reader.numbers('maximumHeights'),
        minimumHeights: reader.numbers('minimumHeights'),
        fill: reader.bool('fill', true),
        material: reader.color('fillColor', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
      }
      entity.wall = new Cesium.WallGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:polylineVolume',
    positionKind: 'positions',
    styleKeys: POLYLINE_VOLUME_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['shape'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:polylineVolume')
      const shape = reader.object('shape')
      const shapeType = shape.type
      let points: Cesium.Cartesian2[]
      if (shapeType === 'circle') {
        const radius = readObjectNumber(shape, 'radius', 'entity:polylineVolume.style.shape.radius', { min: 0, exclusiveMin: true })
        points = buildPolygonShape(32, (index) => {
          const angle = (index / 32) * Math.PI * 2
          return new Cesium.Cartesian2(Math.cos(angle) * radius, Math.sin(angle) * radius)
        })
      } else if (shapeType === 'rectangle') {
        const length = readObjectNumber(shape, 'length', 'entity:polylineVolume.style.shape.length', { min: 0, exclusiveMin: true })
        const width = readObjectNumber(shape, 'width', 'entity:polylineVolume.style.shape.width', { min: 0, exclusiveMin: true })
        points = [
          new Cesium.Cartesian2(-length / 2, -width / 2),
          new Cesium.Cartesian2(length / 2, -width / 2),
          new Cesium.Cartesian2(length / 2, width / 2),
          new Cesium.Cartesian2(-length / 2, width / 2),
        ]
      } else if (shapeType === 'polygon') {
        if (!Array.isArray(shape.points) || shape.points.length < 3) {
          throw new TypeError('entity:polylineVolume.style.shape.points 至少需要 3 个点')
        }
        points = shape.points.map((item, index) => {
          if (typeof item !== 'object' || item === null || Array.isArray(item)) {
            throw new TypeError(`entity:polylineVolume.style.shape.points[${index}] 必须是 { x, y }`)
          }
          const point = item as Record<string, JsonValue>
          return new Cesium.Cartesian2(
            readObjectNumber(point, 'x', `entity:polylineVolume.style.shape.points[${index}].x`),
            readObjectNumber(point, 'y', `entity:polylineVolume.style.shape.points[${index}].y`),
          )
        })
      } else {
        throw new TypeError('entity:polylineVolume.style.shape.type 必须是 circle/rectangle/polygon')
      }
      const options: Cesium.PolylineVolumeGraphics.ConstructorOptions = {
        positions: requirePositions(descriptor),
        shape: points,
        fill: reader.bool('fill', true),
        material: reader.color('fillColor', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
      }
      entity.polylineVolume = new Cesium.PolylineVolumeGraphics(options)
    },
  }),
  defineEntityType({
    type: 'entity:plane',
    positionKind: 'position',
    styleKeys: PLANE_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['dimensions', 'normal'],
    apply(entity, descriptor) {
      const reader = new StyleReader(descriptor.style, 'entity:plane')
      const dimensions = reader.object('dimensions')
      const x = readObjectNumber(dimensions, 'x', 'entity:plane.style.dimensions.x', { min: 0, exclusiveMin: true })
      const y = readObjectNumber(dimensions, 'y', 'entity:plane.style.dimensions.y', { min: 0, exclusiveMin: true })
      const normalSource = reader.object('normal')
      const nx = readObjectNumber(normalSource, 'x', 'entity:plane.style.normal.x')
      const ny = readObjectNumber(normalSource, 'y', 'entity:plane.style.normal.y')
      const nz = readObjectNumber(normalSource, 'z', 'entity:plane.style.normal.z')
      const normal = Cesium.Cartesian3.normalize(new Cesium.Cartesian3(nx, ny, nz), new Cesium.Cartesian3())
      if (!Number.isFinite(normal.x) || !Number.isFinite(normal.y) || !Number.isFinite(normal.z)) {
        throw new RangeError('entity:plane.style.normal 不能为零向量')
      }
      const options: Cesium.PlaneGraphics.ConstructorOptions = {
        plane: new Cesium.Plane(normal, 0),
        dimensions: new Cesium.Cartesian2(x, y),
        fill: true,
        material: reader.color('color', Cesium.Color.WHITE),
        outline: reader.bool('outline', false),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 1,
      }
      const position = requirePosition(descriptor)
      entity.position = new Cesium.ConstantPositionProperty(position)
      entity.plane = new Cesium.PlaneGraphics(options)
      applyOrientation(entity, position, reader.orientation())
    },
  }),
  defineEntityType({
    type: 'entity:path',
    positionKind: 'samples',
    styleKeys: PATH_STYLE_KEYS,
    sync: false,
    apply(entity, descriptor) {
      if (!descriptor.samples || descriptor.samples.length === 0) {
        throw new Error('entity:path 缺少 samples')
      }
      const reader = new StyleReader(descriptor.style, 'entity:path')
      const property = new Cesium.SampledPositionProperty()
      let start: Cesium.JulianDate | undefined
      let stop: Cesium.JulianDate | undefined
      for (const sample of descriptor.samples) {
        const time = Cesium.JulianDate.fromIso8601(sample.time)
        property.addSample(time, toCartesian3(sample.position))
        if (!start) start = time
        stop = time
      }
      const interpolation = parsePathInterpolation(descriptor.style)
      if (interpolation) {
        property.setInterpolationOptions({
          interpolationDegree: interpolation.degree,
          interpolationAlgorithm: interpolation.algorithm,
        })
      }
      entity.position = property
      if (start && stop) {
        entity.availability = new Cesium.TimeIntervalCollection([
          new Cesium.TimeInterval({ start, stop }),
        ])
      }
      entity.path = new Cesium.PathGraphics({
        width: reader.num('width', { min: 0 }) ?? 2,
        material: reader.color('color', Cesium.Color.WHITE),
        leadTime: reader.num('leadTime'),
        trailTime: reader.num('trailTime'),
        resolution: reader.num('resolution', { min: 0 }) ?? 60,
        distanceDisplayCondition: reader.distanceDisplayCondition('distanceDisplayCondition'),
      })
    },
  }),
  {
    type: 'entity:particleSystem',
    module: 'entity',
    positionKind: 'position',
    styleKeys: PARTICLE_SYSTEM_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['image'],
    sync: false,
    validateDescriptor(descriptor) {
      const system = buildParticleSystem(descriptor)
      try {
        system.destroy()
      } catch {
        // 忽略未进入场景时的销毁异常
      }
    },
    createRuntime(descriptor, ctx) {
      return createParticleRuntime(descriptor, ctx)
    },
    updateRuntime(runtime, descriptor) {
      if (runtime.kind !== 'other' || !runtime.update) throw new Error('particleSystem 运行时无法更新')
      runtime.update(descriptor)
    },
    disposeRuntime(runtime) {
      if (runtime.kind === 'other') runtime.dispose()
    },
    moveRuntime(runtime, _fromLayerId, toLayerId, descriptor, ctx) {
      if (runtime.kind === 'other') {
        runtime.setVisible?.(ctx.layer.isVisible(toLayerId), descriptor.selfVisible)
      }
    },
    setRuntimeVisible(runtime, layerVisible, selfVisible) {
      if (runtime.kind === 'other') runtime.setVisible?.(layerVisible, selfVisible)
    },
  },
]

function buildPolygonShape(count: number, create: (index: number) => Cesium.Cartesian2): Cesium.Cartesian2[] {
  const points: Cesium.Cartesian2[] = []
  for (let i = 0; i < count; i += 1) points.push(create(i))
  return points
}

function parseParticleEmitter(style: Record<string, JsonValue>): Cesium.ParticleEmitter {
  const emitter = style.emitter
  if (emitter === undefined) return new Cesium.CircleEmitter(1.0)
  if (typeof emitter !== 'object' || emitter === null || Array.isArray(emitter)) {
    throw new TypeError('entity:particleSystem.style.emitter 必须是对象')
  }
  const source = emitter as Record<string, JsonValue>
  const type = source.type
  if (type === 'circle') {
    const radius = source.radius === undefined ? 1 : readObjectNumber(source, 'radius', 'entity:particleSystem.style.emitter.radius', { min: 0 })
    return new Cesium.CircleEmitter(radius)
  }
  if (type === 'sphere') {
    const radius = source.radius === undefined ? 1 : readObjectNumber(source, 'radius', 'entity:particleSystem.style.emitter.radius', { min: 0 })
    return new Cesium.SphereEmitter(radius)
  }
  if (type === 'cone') {
    const angle = source.angle === undefined ? 30 : readObjectNumber(source, 'angle', 'entity:particleSystem.style.emitter.angle')
    return new Cesium.ConeEmitter(Cesium.Math.toRadians(angle))
  }
  if (type === 'box') {
    const length = source.length === undefined ? 1 : readObjectNumber(source, 'length', 'entity:particleSystem.style.emitter.length', { min: 0 })
    const width = source.width === undefined ? 1 : readObjectNumber(source, 'width', 'entity:particleSystem.style.emitter.width', { min: 0 })
    const height = source.height === undefined ? 1 : readObjectNumber(source, 'height', 'entity:particleSystem.style.emitter.height', { min: 0 })
    return new Cesium.BoxEmitter(new Cesium.Cartesian3(length, width, height))
  }
  throw new TypeError('entity:particleSystem.style.emitter.type 必须是 circle/sphere/cone/box')
}

function parsePathInterpolation(style: Record<string, JsonValue>): {
  algorithm: Cesium.InterpolationAlgorithm
  degree: number
} | undefined {
  const raw = style.interpolation
  if (raw === undefined) return undefined
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new TypeError('entity:path.style.interpolation 必须是对象')
  }
  const source = raw as Record<string, JsonValue>
  for (const key of Object.keys(source)) {
    if (key !== 'type' && key !== 'degree') {
      throw new TypeError(`entity:path.style.interpolation 不支持字段 "${key}"`)
    }
  }
  const type = source.type
  let algorithm: Cesium.InterpolationAlgorithm
  if (type === 'linear') algorithm = Cesium.LinearApproximation
  else if (type === 'lagrange') algorithm = Cesium.LagrangePolynomialApproximation
  else if (type === 'hermite') algorithm = Cesium.HermitePolynomialApproximation
  else throw new TypeError('entity:path.style.interpolation.type 必须是 linear/lagrange/hermite')
  let degree = 1
  if (source.degree !== undefined) {
    if (typeof source.degree !== 'number' || !Number.isInteger(source.degree) || source.degree < 1) {
      throw new TypeError('entity:path.style.interpolation.degree 必须是正整数')
    }
    degree = source.degree
  }
  return { algorithm, degree }
}

function parseParticleBursts(style: Record<string, JsonValue>): Cesium.ParticleBurst[] | undefined {
  const raw = style.bursts
  if (raw === undefined) return undefined
  if (!Array.isArray(raw)) throw new TypeError('entity:particleSystem.style.bursts 必须是数组')
  return raw.map((item, index) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new TypeError(`entity:particleSystem.style.bursts[${index}] 必须是对象`)
    }
    const source = item as Record<string, JsonValue>
    for (const key of Object.keys(source)) {
      if (key !== 'time' && key !== 'minimum' && key !== 'maximum') {
        throw new TypeError(`entity:particleSystem.style.bursts[${index}] 不支持字段 "${key}"`)
      }
    }
    const time = readObjectNumber(source, 'time', `entity:particleSystem.style.bursts[${index}].time`, { min: 0 })
    const minimum = readObjectNumber(source, 'minimum', `entity:particleSystem.style.bursts[${index}].minimum`, { min: 0 })
    const maximum = readObjectNumber(source, 'maximum', `entity:particleSystem.style.bursts[${index}].maximum`, { min: 0 })
    if (minimum > maximum) {
      throw new RangeError(`entity:particleSystem.style.bursts[${index}].minimum 不能大于 maximum`)
    }
    return new Cesium.ParticleBurst({ time, minimum, maximum })
  })
}

function parseParticleImageSize(
  style: Record<string, JsonValue>,
  key: 'minimumImageSize' | 'maximumImageSize',
): Cesium.Cartesian2 | undefined {
  const raw = style[key]
  if (raw === undefined) return undefined
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new TypeError(`entity:particleSystem.style.${key} 必须是 { x, y }`)
  }
  const source = raw as Record<string, JsonValue>
  return new Cesium.Cartesian2(
    readObjectNumber(source, 'x', `entity:particleSystem.style.${key}.x`, { min: 0 }),
    readObjectNumber(source, 'y', `entity:particleSystem.style.${key}.y`, { min: 0 }),
  )
}

function buildParticleSystem(
  descriptor: EntityDescriptor,
  updateCallback?: ParticleUpdateCallback,
): Cesium.ParticleSystem {
  const reader = new StyleReader(descriptor.style, 'entity:particleSystem')
  const imageSize = reader.num('imageSize', { min: 0 })
  const minimumImageSize = parseParticleImageSize(descriptor.style, 'minimumImageSize')
  const maximumImageSize = parseParticleImageSize(descriptor.style, 'maximumImageSize')
  if (imageSize !== undefined && (minimumImageSize || maximumImageSize)) {
    throw new TypeError('entity:particleSystem.style.imageSize 与 minimumImageSize/maximumImageSize 互斥')
  }
  const bursts = parseParticleBursts(descriptor.style)
  const orientation = reader.orientation()
  const position = requirePosition(descriptor)
  const modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(
    position,
    orientation ?? new Cesium.HeadingPitchRoll(0, 0, 0),
  )
  const options: NonNullable<ConstructorParameters<typeof Cesium.ParticleSystem>[0]> = {
    image: reader.reqStr('image'),
    startColor: reader.color('startColor', Cesium.Color.WHITE),
    endColor: reader.color('endColor', Cesium.Color.WHITE),
    startScale: reader.num('startScale', { min: 0 }) ?? 1,
    endScale: reader.num('endScale', { min: 0 }) ?? 1,
    minimumParticleLife: reader.num('minimumParticleLife', { min: 0 }),
    maximumParticleLife: reader.num('maximumParticleLife', { min: 0 }),
    minimumSpeed: reader.num('minimumSpeed', { min: 0 }),
    maximumSpeed: reader.num('maximumSpeed', { min: 0 }),
    imageSize: imageSize === undefined ? undefined : new Cesium.Cartesian2(imageSize, imageSize),
    minimumImageSize,
    maximumImageSize,
    emissionRate: reader.num('emissionRate', { min: 0 }),
    lifetime: reader.num('lifetime', { min: 0 }),
    loop: reader.bool('loop', true),
    bursts,
    minimumMass: reader.num('minimumMass', { min: 0 }),
    maximumMass: reader.num('maximumMass', { min: 0 }),
    sizeInMeters: reader.bool('sizeInMeters', false),
    emitter: parseParticleEmitter(descriptor.style),
    modelMatrix,
    updateCallback,
  }
  return new Cesium.ParticleSystem(options)
}

function createParticleRuntime(descriptor: EntityDescriptor, ctx: RuntimeContext): RuntimeHandle {
  let visible = ctx.layer.isVisible(descriptor.layerId) && descriptor.selfVisible
  let current: Cesium.ParticleSystem

  const mount = (desc: EntityDescriptor): Cesium.ParticleSystem => {
    const system = buildParticleSystem(desc, ctx.getParticleUpdateCallback?.(desc.id))
    system.show = visible
    ctx.viewer.scene.primitives.add(system)
    return system
  }
  const unmount = (system: Cesium.ParticleSystem): void => {
    if (!ctx.viewer.isDestroyed()) {
      try {
        ctx.viewer.scene.primitives.remove(system)
      } catch {
        // 场景销毁中忽略
      }
    }
    try {
      system.destroy()
    } catch {
      // 忽略
    }
  }

  current = mount(descriptor)
  return {
    kind: 'other',
    dispose() {
      unmount(current)
    },
    setVisible(layerVisible, selfVisible) {
      visible = layerVisible && selfVisible
      current.show = visible
    },
    update(nextDescriptor) {
      const next = mount(nextDescriptor)
      unmount(current)
      current = next
    },
  }
}

/* ------------------------------------------------------------------ */
/* 通用校验                                                             */
/* ------------------------------------------------------------------ */

export function normalizeEntityStyle(
  definition: ObjectTypeDefinition,
  styleInput: unknown,
): Record<string, JsonValue> {
  const style = normalizeObjectStyle(styleInput, definition.styleKeys, definition.type) as Record<string, JsonValue>
  for (const key of definition.requiredStyleKeys) {
    if (style[key] === undefined || style[key] === null) {
      throw new TypeError(`${definition.type} 的 style 缺少必填字段 "${key}"`)
    }
  }
  return style
}

/** 供描述符反序列化时校验：确保位置字段与类型匹配 */
export function validateDescriptorPosition(
  definition: ObjectTypeDefinition,
  descriptor: Pick<EntityDescriptor, 'position' | 'positions' | 'samples'>,
): void {
  if (definition.positionKind === 'position') {
    if (!descriptor.position) throw new TypeError(`${definition.type} 缺少 position`)
    if (descriptor.positions !== undefined) throw new TypeError(`${definition.type} 不接受 positions`)
    if (descriptor.samples !== undefined) throw new TypeError(`${definition.type} 不接受 samples`)
  } else if (definition.positionKind === 'positions') {
    if (!descriptor.positions || descriptor.positions.length === 0) {
      throw new TypeError(`${definition.type} 缺少 positions`)
    }
    if (descriptor.position !== undefined) throw new TypeError(`${definition.type} 不接受 position`)
    if (descriptor.samples !== undefined) throw new TypeError(`${definition.type} 不接受 samples`)
  } else if (definition.positionKind === 'samples') {
    if (!descriptor.samples || descriptor.samples.length === 0) {
      throw new TypeError(`${definition.type} 缺少 samples`)
    }
    if (descriptor.position !== undefined) throw new TypeError(`${definition.type} 不接受 position`)
    if (descriptor.positions !== undefined) throw new TypeError(`${definition.type} 不接受 positions`)
  } else if (descriptor.position !== undefined || descriptor.positions !== undefined) {
    throw new TypeError(`${definition.type} 不接受 position/positions`)
  } else if (descriptor.samples !== undefined) {
    throw new TypeError(`${definition.type} 不接受 samples`)
  }
}
