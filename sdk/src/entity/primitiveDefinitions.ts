import * as Cesium from 'cesium'
import {
  BILLBOARD_STYLE_KEYS,
  BOX_STYLE_KEYS,
  CORRIDOR_STYLE_KEYS,
  CYLINDER_STYLE_KEYS,
  ELLIPSE_STYLE_KEYS,
  ELLIPSOID_STYLE_KEYS,
  POINT_STYLE_KEYS,
  POLYGON_STYLE_KEYS,
  POLYLINE_STYLE_KEYS,
  POLYLINE_VOLUME_STYLE_KEYS,
  RECTANGLE_STYLE_KEYS,
  StyleReader,
  WALL_STYLE_KEYS,
  readObjectNumber,
  requirePosition,
  requirePositions,
  type ObjectTypeDefinition,
  type RuntimeContext,
  type RuntimeHandle,
} from './entityDefinitions'
import type { EntityDescriptor, JsonValue } from '../types/public'

interface BuiltPrimitive {
  object: { show: boolean; destroy?: () => void }
  dispose: () => void
}

function destroyObject(object: { destroy?: () => void }): void {
  try {
    object.destroy?.()
  } catch {
    // 忽略销毁异常（可能已随场景销毁）
  }
}

function createPrimitiveRuntime(
  descriptor: EntityDescriptor,
  ctx: RuntimeContext,
  build: (descriptor: EntityDescriptor) => BuiltPrimitive,
): RuntimeHandle {
  let current: BuiltPrimitive | null = null
  let visible = ctx.layer.isVisible(descriptor.layerId) && descriptor.selfVisible

  const mount = (desc: EntityDescriptor): void => {
    const next = build(desc)
    next.object.show = visible
    ctx.viewer.scene.primitives.add(next.object as never)
    current = next
  }

  const unmount = (built: BuiltPrimitive): void => {
    if (!ctx.viewer.isDestroyed()) {
      try {
        ctx.viewer.scene.primitives.remove(built.object as never)
      } catch {
        // 场景可能正在销毁
      }
    }
    built.dispose()
  }

  mount(descriptor)

  return {
    kind: 'other',
    dispose() {
      if (current) {
        unmount(current)
        current = null
      }
    },
    setVisible(layerVisible, selfVisible) {
      visible = layerVisible && selfVisible
      if (current) current.object.show = visible
    },
    update(nextDescriptor) {
      // 先构建新对象，成功后再移除旧对象，避免校验失败时丢失已有图形
      const next = build(nextDescriptor)
      next.object.show = visible
      ctx.viewer.scene.primitives.add(next.object as never)
      if (current) unmount(current)
      current = next
    },
  }
}

type HeightMode = 'none' | 'clampToGround'

function heightReferenceMode(style: Record<string, JsonValue>, typeName: string, supportsClamp: boolean): HeightMode {
  const value = style.heightReference
  if (value === undefined || value === 'none') return 'none'
  if (value === 'clampToGround') {
    if (!supportsClamp) throw new TypeError(`${typeName} 不支持 heightReference=clampToGround`)
    return 'clampToGround'
  }
  if (value === 'relativeToGround') {
    throw new TypeError(`${typeName} 不支持 heightReference=relativeToGround，仅支持 none/clampToGround（视类型而定）`)
  }
  throw new TypeError(`${typeName} 的 heightReference 必须是 none/clampToGround/relativeToGround`)
}

function assertFillEnabled(style: Record<string, JsonValue>, typeName: string): void {
  if (style.fill === false) {
    throw new TypeError(`${typeName} 不支持 fill=false（仅填充，不含纯描边模式）`)
  }
}

function wantsOutline(style: Record<string, JsonValue>): boolean {
  return style.outline === true
}

function assertNoOutdoorOutline(style: Record<string, JsonValue>, typeName: string, ground: boolean): void {
  if (ground && wantsOutline(style)) {
    throw new TypeError(`${typeName} 贴地时暂不支持 outline`)
  }
}

interface ColorPrimitiveOptions {
  geometry: unknown
  color: Cesium.Color
  modelMatrix?: Cesium.Matrix4
  outlineGeometry?: unknown
  outlineColor?: Cesium.Color
  ground?: boolean
}

function buildColorPrimitive(descriptor: EntityDescriptor, options: ColorPrimitiveOptions): BuiltPrimitive {
  const fillInstance = new Cesium.GeometryInstance({
    id: descriptor.id,
    // Cesium 的类型声明只接受已计算的 Geometry，但运行时 GeometryInstance 支持 Geometry 描述对象
    geometry: options.geometry as Cesium.Geometry,
    modelMatrix: options.modelMatrix,
    attributes: {
      color: Cesium.ColorGeometryInstanceAttribute.fromColor(options.color),
    },
  })
  const fillAppearance = new Cesium.PerInstanceColorAppearance({
    flat: true,
    translucent: options.color.alpha < 1,
  })
  const fillPrimitive = options.ground
    ? new Cesium.GroundPrimitive({
        geometryInstances: fillInstance,
        appearance: fillAppearance,
        asynchronous: false,
        allowPicking: true,
      })
    : new Cesium.Primitive({
        geometryInstances: fillInstance,
        appearance: fillAppearance,
        asynchronous: false,
        allowPicking: true,
      })

  if (!options.outlineGeometry) {
    return { object: fillPrimitive, dispose: () => destroyObject(fillPrimitive) }
  }

  // 填充（三角形）与描边（线段）primitiveType 不同，必须分别创建 Primitive 后放进同一个集合统一显隐
  const outlineColor = options.outlineColor ?? Cesium.Color.BLACK
  const outlineInstance = new Cesium.GeometryInstance({
        id: descriptor.id,
        geometry: options.outlineGeometry as Cesium.Geometry,
        modelMatrix: options.modelMatrix,
        attributes: {
          color: Cesium.ColorGeometryInstanceAttribute.fromColor(outlineColor),
        },
  })
  const outlinePrimitive = new Cesium.Primitive({
    geometryInstances: outlineInstance,
    appearance: new Cesium.PerInstanceColorAppearance({
      flat: true,
      translucent: outlineColor.alpha < 1,
    }),
    asynchronous: false,
    allowPicking: true,
  })
  const collection = new Cesium.PrimitiveCollection()
  collection.add(fillPrimitive)
  collection.add(outlinePrimitive)
  return { object: collection, dispose: () => destroyObject(collection) }
}

function buildGroundPolyline(
  descriptor: EntityDescriptor,
  positions: Cesium.Cartesian3[],
  width: number,
  color: Cesium.Color,
  distanceDisplayCondition: Cesium.DistanceDisplayCondition | undefined,
): BuiltPrimitive {
  const attributes: Record<string, unknown> = {
    color: Cesium.ColorGeometryInstanceAttribute.fromColor(color),
  }
  if (distanceDisplayCondition) {
    attributes.distanceDisplayCondition =
      Cesium.DistanceDisplayConditionGeometryInstanceAttribute.fromDistanceDisplayCondition(distanceDisplayCondition)
  }
  const instance = new Cesium.GeometryInstance({
    id: descriptor.id,
    geometry: new Cesium.GroundPolylineGeometry({ positions, width }) as unknown as Cesium.Geometry,
    attributes,
  })
  const primitive = new Cesium.GroundPolylinePrimitive({
    geometryInstances: instance,
    appearance: new Cesium.PolylineColorAppearance(),
    asynchronous: false,
    allowPicking: true,
  })
  return { object: primitive, dispose: () => destroyObject(primitive) }
}

function enuModelMatrix(
  descriptor: EntityDescriptor,
  hpr: Cesium.HeadingPitchRoll | undefined,
): Cesium.Matrix4 {
  const position = requirePosition(descriptor)
  return Cesium.Transforms.headingPitchRollToFixedFrame(position, hpr ?? new Cesium.HeadingPitchRoll(0, 0, 0))
}

function parseVolumeShape(shape: JsonValue, typeName: string): Cesium.Cartesian2[] {
  if (!shape || typeof shape !== 'object' || Array.isArray(shape)) {
    throw new TypeError(`${typeName}.style.shape 必须是对象`)
  }
  const source = shape as Record<string, JsonValue>
  if (source.type === 'circle') {
    const radius = readObjectNumber(source, 'radius', `${typeName}.style.shape.radius`, { min: 0, exclusiveMin: true })
    const points: Cesium.Cartesian2[] = []
    const count = 32
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2
      points.push(new Cesium.Cartesian2(Math.cos(angle) * radius, Math.sin(angle) * radius))
    }
    return points
  }
  if (source.type === 'rectangle') {
    const length = readObjectNumber(source, 'length', `${typeName}.style.shape.length`, { min: 0, exclusiveMin: true })
    const width = readObjectNumber(source, 'width', `${typeName}.style.shape.width`, { min: 0, exclusiveMin: true })
    return [
      new Cesium.Cartesian2(-length / 2, -width / 2),
      new Cesium.Cartesian2(length / 2, -width / 2),
      new Cesium.Cartesian2(length / 2, width / 2),
      new Cesium.Cartesian2(-length / 2, width / 2),
    ]
  }
  if (source.type === 'polygon') {
    if (!Array.isArray(source.points) || source.points.length < 3) {
      throw new TypeError(`${typeName}.style.shape.points 至少需要 3 个点`)
    }
    return source.points.map((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new TypeError(`${typeName}.style.shape.points[${index}] 必须是 { x, y }`)
      }
      const point = item as Record<string, JsonValue>
      return new Cesium.Cartesian2(
        readObjectNumber(point, 'x', `${typeName}.style.shape.points[${index}].x`),
        readObjectNumber(point, 'y', `${typeName}.style.shape.points[${index}].y`),
      )
    })
  }
  throw new TypeError(`${typeName}.style.shape.type 必须是 circle/rectangle/polygon`)
}

interface PrimitiveTypeConfig {
  type: string
  positionKind: ObjectTypeDefinition['positionKind']
  styleKeys: readonly string[]
  styleRequired?: boolean
  requiredStyleKeys?: readonly string[]
  build: (descriptor: EntityDescriptor) => BuiltPrimitive
}

function definePrimitiveType(config: PrimitiveTypeConfig): ObjectTypeDefinition {
  return {
    type: config.type,
    module: 'primitive',
    positionKind: config.positionKind,
    styleKeys: config.styleKeys,
    styleRequired: config.styleRequired ?? false,
    requiredStyleKeys: config.requiredStyleKeys ?? [],
    sync: true,
    validateDescriptor(descriptor) {
      const built = config.build(descriptor)
      destroyObject(built.object)
    },
    createRuntime(descriptor, ctx) {
      return createPrimitiveRuntime(descriptor, ctx, config.build)
    },
    updateRuntime(runtime, descriptor) {
      if (runtime.kind !== 'other' || !runtime.update) {
        throw new Error(`${config.type} 运行时无法更新`)
      }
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
  }
}

const VERTEX_FORMAT = Cesium.PerInstanceColorAppearance.VERTEX_FORMAT

export const PRIMITIVE_TYPE_DEFINITIONS: readonly ObjectTypeDefinition[] = [
  definePrimitiveType({
    type: 'primitive:point',
    positionKind: 'position',
    styleKeys: POINT_STYLE_KEYS,
    build(descriptor) {
      heightReferenceMode(descriptor.style, 'primitive:point', false)
      const reader = new StyleReader(descriptor.style, 'primitive:point')
      const collection = new Cesium.PointPrimitiveCollection()
      collection.add({
        id: descriptor.id,
        position: requirePosition(descriptor),
        pixelSize: reader.num('pixelSize', { min: 0 }) ?? 8,
        color: reader.color('color', Cesium.Color.WHITE),
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        outlineWidth: reader.num('outlineWidth', { min: 0 }) ?? 0,
        disableDepthTestDistance: reader.num('disableDepthTestDistance'),
        scaleByDistance: reader.scaleByDistance('scaleByDistance'),
        distanceDisplayCondition: reader.distanceDisplayCondition('distanceDisplayCondition'),
      })
      return { object: collection, dispose: () => destroyObject(collection) }
    },
  }),
  definePrimitiveType({
    type: 'primitive:polyline',
    positionKind: 'positions',
    styleKeys: POLYLINE_STYLE_KEYS,
    build(descriptor) {
      if (descriptor.style.depthFailMaterial !== undefined) {
        throw new TypeError('primitive:polyline 不支持 depthFailMaterial')
      }
      if (descriptor.style.zIndex !== undefined) {
        throw new TypeError('primitive:polyline 不支持 zIndex')
      }
      const reader = new StyleReader(descriptor.style, 'primitive:polyline')
      const positions = requirePositions(descriptor)
      const width = reader.num('width', { min: 0 }) ?? 2
      const color = reader.color('color', Cesium.Color.WHITE)
      const distanceDisplayCondition = reader.distanceDisplayCondition('distanceDisplayCondition')
      if (reader.bool('clampToGround', false)) {
        return buildGroundPolyline(descriptor, positions, width, color, distanceDisplayCondition)
      }
      const collection = new Cesium.PolylineCollection()
      collection.add({
        id: descriptor.id,
        positions,
        width,
        // PolylineCollection 需要 Material 实例而不是 Color
        material: Cesium.Material.fromType(Cesium.Material.ColorType, { color }),
        distanceDisplayCondition,
      })
      return { object: collection, dispose: () => destroyObject(collection) }
    },
  }),
  definePrimitiveType({
    type: 'primitive:billboard',
    positionKind: 'position',
    styleKeys: BILLBOARD_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['image'],
    build(descriptor) {
      const reader = new StyleReader(descriptor.style, 'primitive:billboard')
      const collection = new Cesium.BillboardCollection()
      collection.add({
        id: descriptor.id,
        position: requirePosition(descriptor),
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
      })
      return { object: collection, dispose: () => destroyObject(collection) }
    },
  }),
  definePrimitiveType({
    type: 'primitive:polygon',
    positionKind: 'positions',
    styleKeys: POLYGON_STYLE_KEYS,
    build(descriptor) {
      const typeName = 'primitive:polygon'
      const style = descriptor.style
      assertFillEnabled(style, typeName)
      const ground = heightReferenceMode(style, typeName, true) === 'clampToGround'
      assertNoOutdoorOutline(style, typeName, ground)
      const reader = new StyleReader(style, typeName)
      const positions = requirePositions(descriptor)
      const color = reader.color('fillColor', Cesium.Color.WHITE)
      const height = reader.num('height')
      const extrudedHeight = reader.num('extrudedHeight')
      const perPositionHeight = reader.bool('perPositionHeight', false)
      const geometry = Cesium.PolygonGeometry.fromPositions({
        positions,
        height: ground ? undefined : height,
        extrudedHeight: ground ? undefined : extrudedHeight,
        perPositionHeight: ground ? false : perPositionHeight,
        vertexFormat: VERTEX_FORMAT,
      })
      const outlineGeometry =
        !ground && wantsOutline(style)
          ? Cesium.PolygonOutlineGeometry.fromPositions({
              positions,
              height,
              extrudedHeight,
              perPositionHeight,
            })
          : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color,
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        ground,
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:box',
    positionKind: 'position',
    styleKeys: BOX_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['dimensions'],
    build(descriptor) {
      const typeName = 'primitive:box'
      const style = descriptor.style
      heightReferenceMode(style, typeName, false)
      const reader = new StyleReader(style, typeName)
      const dimensions = reader.object('dimensions')
      const length = readObjectNumber(dimensions, 'length', `${typeName}.style.dimensions.length`, { min: 0, exclusiveMin: true })
      const width = readObjectNumber(dimensions, 'width', `${typeName}.style.dimensions.width`, { min: 0, exclusiveMin: true })
      const height = readObjectNumber(dimensions, 'height', `${typeName}.style.dimensions.height`, { min: 0, exclusiveMin: true })
      const boxDimensions = new Cesium.Cartesian3(length, width, height)
      const geometry = Cesium.BoxGeometry.fromDimensions({
        dimensions: boxDimensions,
        vertexFormat: VERTEX_FORMAT,
      })
      const outlineGeometry = wantsOutline(style)
        ? Cesium.BoxOutlineGeometry.fromDimensions({ dimensions: boxDimensions })
        : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('color', Cesium.Color.WHITE),
        modelMatrix: enuModelMatrix(descriptor, reader.orientation()),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:cylinder',
    positionKind: 'position',
    styleKeys: CYLINDER_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['length', 'topRadius', 'bottomRadius'],
    build(descriptor) {
      const typeName = 'primitive:cylinder'
      const style = descriptor.style
      heightReferenceMode(style, typeName, false)
      const reader = new StyleReader(style, typeName)
      const length = reader.reqNum('length', { min: 0, exclusiveMin: true })
      const topRadius = reader.reqNum('topRadius', { min: 0 })
      const bottomRadius = reader.reqNum('bottomRadius', { min: 0 })
      const geometry = new Cesium.CylinderGeometry({ length, topRadius, bottomRadius, vertexFormat: VERTEX_FORMAT })
      const outlineGeometry = wantsOutline(style)
        ? new Cesium.CylinderOutlineGeometry({ length, topRadius, bottomRadius })
        : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('color', Cesium.Color.WHITE),
        modelMatrix: enuModelMatrix(descriptor, reader.orientation()),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:ellipse',
    positionKind: 'position',
    styleKeys: ELLIPSE_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['semiMajorAxis', 'semiMinorAxis'],
    build(descriptor) {
      const typeName = 'primitive:ellipse'
      const style = descriptor.style
      assertFillEnabled(style, typeName)
      const ground = heightReferenceMode(style, typeName, true) === 'clampToGround'
      assertNoOutdoorOutline(style, typeName, ground)
      const reader = new StyleReader(style, typeName)
      const center = requirePosition(descriptor)
      const semiMajorAxis = reader.reqNum('semiMajorAxis', { min: 0, exclusiveMin: true })
      const semiMinorAxis = reader.reqNum('semiMinorAxis', { min: 0, exclusiveMin: true })
      const height = reader.num('height')
      const extrudedHeight = reader.num('extrudedHeight')
      const rotation = Cesium.Math.toRadians(reader.num('rotation') ?? 0)
      const geometry = new Cesium.EllipseGeometry({
        center,
        semiMajorAxis,
        semiMinorAxis,
        height: ground ? undefined : height,
        extrudedHeight: ground ? undefined : extrudedHeight,
        rotation,
        vertexFormat: VERTEX_FORMAT,
      })
      const outlineGeometry =
        !ground && wantsOutline(style)
          ? new Cesium.EllipseOutlineGeometry({ center, semiMajorAxis, semiMinorAxis, height, extrudedHeight, rotation })
          : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('fillColor', Cesium.Color.WHITE),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        ground,
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:ellipsoid',
    positionKind: 'position',
    styleKeys: ELLIPSOID_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['radii'],
    build(descriptor) {
      const typeName = 'primitive:ellipsoid'
      const style = descriptor.style
      heightReferenceMode(style, typeName, false)
      const reader = new StyleReader(style, typeName)
      const radii = reader.object('radii')
      const radiiVector = new Cesium.Cartesian3(
        readObjectNumber(radii, 'x', `${typeName}.style.radii.x`, { min: 0, exclusiveMin: true }),
        readObjectNumber(radii, 'y', `${typeName}.style.radii.y`, { min: 0, exclusiveMin: true }),
        readObjectNumber(radii, 'z', `${typeName}.style.radii.z`, { min: 0, exclusiveMin: true }),
      )
      const geometry = new Cesium.EllipsoidGeometry({ radii: radiiVector, vertexFormat: VERTEX_FORMAT })
      const outlineGeometry = wantsOutline(style)
        ? new Cesium.EllipsoidOutlineGeometry({ radii: radiiVector })
        : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('color', Cesium.Color.WHITE),
        modelMatrix: enuModelMatrix(descriptor, reader.orientation()),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:corridor',
    positionKind: 'positions',
    styleKeys: CORRIDOR_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['width'],
    build(descriptor) {
      const typeName = 'primitive:corridor'
      const style = descriptor.style
      assertFillEnabled(style, typeName)
      const ground = heightReferenceMode(style, typeName, true) === 'clampToGround'
      assertNoOutdoorOutline(style, typeName, ground)
      const reader = new StyleReader(style, typeName)
      const positions = requirePositions(descriptor)
      const width = reader.reqNum('width', { min: 0, exclusiveMin: true })
      const height = reader.num('height')
      const extrudedHeight = reader.num('extrudedHeight')
      const geometry = new Cesium.CorridorGeometry({
        positions,
        width,
        height: ground ? undefined : height,
        extrudedHeight: ground ? undefined : extrudedHeight,
        vertexFormat: VERTEX_FORMAT,
      })
      const outlineGeometry =
        !ground && wantsOutline(style)
          ? new Cesium.CorridorOutlineGeometry({ positions, width, height, extrudedHeight })
          : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('fillColor', Cesium.Color.WHITE),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        ground,
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:rectangle',
    positionKind: 'none',
    styleKeys: RECTANGLE_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['coordinates'],
    build(descriptor) {
      const typeName = 'primitive:rectangle'
      const style = descriptor.style
      assertFillEnabled(style, typeName)
      const ground = heightReferenceMode(style, typeName, true) === 'clampToGround'
      assertNoOutdoorOutline(style, typeName, ground)
      const reader = new StyleReader(style, typeName)
      const coordinates = reader.object('coordinates')
      const west = readObjectNumber(coordinates, 'west', `${typeName}.style.coordinates.west`)
      const south = readObjectNumber(coordinates, 'south', `${typeName}.style.coordinates.south`)
      const east = readObjectNumber(coordinates, 'east', `${typeName}.style.coordinates.east`)
      const north = readObjectNumber(coordinates, 'north', `${typeName}.style.coordinates.north`)
      const rectangle = Cesium.Rectangle.fromDegrees(west, south, east, north)
      const height = reader.num('height')
      const extrudedHeight = reader.num('extrudedHeight')
      const rotation = Cesium.Math.toRadians(reader.num('rotation') ?? 0)
      const geometry = new Cesium.RectangleGeometry({
        rectangle,
        height: ground ? undefined : height,
        extrudedHeight: ground ? undefined : extrudedHeight,
        rotation,
        vertexFormat: VERTEX_FORMAT,
      })
      const outlineGeometry =
        !ground && wantsOutline(style)
          ? new Cesium.RectangleOutlineGeometry({ rectangle, height, extrudedHeight, rotation })
          : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('fillColor', Cesium.Color.WHITE),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
        ground,
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:wall',
    positionKind: 'positions',
    styleKeys: WALL_STYLE_KEYS,
    build(descriptor) {
      const typeName = 'primitive:wall'
      const style = descriptor.style
      assertFillEnabled(style, typeName)
      const reader = new StyleReader(style, typeName)
      const positions = requirePositions(descriptor)
      const maximumHeights = reader.numbers('maximumHeights')
      const minimumHeights = reader.numbers('minimumHeights')
      const geometry = new Cesium.WallGeometry({
        positions,
        maximumHeights,
        minimumHeights,
        vertexFormat: VERTEX_FORMAT,
      })
      const outlineGeometry = wantsOutline(style)
        ? new Cesium.WallOutlineGeometry({ positions, maximumHeights, minimumHeights })
        : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('fillColor', Cesium.Color.WHITE),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
      })
    },
  }),
  definePrimitiveType({
    type: 'primitive:polylineVolume',
    positionKind: 'positions',
    styleKeys: POLYLINE_VOLUME_STYLE_KEYS,
    styleRequired: true,
    requiredStyleKeys: ['shape'],
    build(descriptor) {
      const typeName = 'primitive:polylineVolume'
      const style = descriptor.style
      assertFillEnabled(style, typeName)
      const reader = new StyleReader(style, typeName)
      const positions = requirePositions(descriptor)
      const shape = parseVolumeShape(reader.object('shape') as unknown as JsonValue, typeName)
      const geometry = new Cesium.PolylineVolumeGeometry({
        polylinePositions: positions,
        shapePositions: shape,
        vertexFormat: VERTEX_FORMAT,
      })
      const outlineGeometry = wantsOutline(style)
        ? new Cesium.PolylineVolumeOutlineGeometry({ polylinePositions: positions, shapePositions: shape })
        : undefined
      return buildColorPrimitive(descriptor, {
        geometry,
        color: reader.color('fillColor', Cesium.Color.WHITE),
        outlineGeometry,
        outlineColor: reader.color('outlineColor', Cesium.Color.BLACK),
      })
    },
  }),
]
