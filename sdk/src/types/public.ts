import type * as Cesium from 'cesium'

export const SDK_SCHEMA_VERSION = 1

/* ------------------------------------------------------------------ */
/* 基础数据                                                            */
/* ------------------------------------------------------------------ */

export interface LngLatHeight {
  lng: number
  lat: number
  height?: number
}

/** 经纬度坐标输入：对象或 [经度, 纬度, 高度?] */
export type PositionInput = LngLatHeight | readonly [number, number, number?]

export type JsonPrimitive = string | number | boolean | null
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue }

export interface PixelOffset {
  x: number
  y: number
}

export interface Orientation {
  /** 偏航角（度） */
  heading?: number
  /** 俯仰角（度） */
  pitch?: number
  /** 翻滚角（度） */
  roll?: number
}

export interface DistanceDisplayConditionLike {
  near: number
  far: number
}

export interface NearFarScalarLike {
  near: number
  nearValue: number
  far: number
  farValue: number
}

export type HeightReferenceInput = 'none' | 'clampToGround' | 'relativeToGround'
export type HorizontalOriginInput = 'left' | 'center' | 'right'
export type VerticalOriginInput = 'bottom' | 'center' | 'top'
export type LabelStyleInput = 'fill' | 'outline' | 'fill_and_outline'
export type ColorBlendModeInput = 'highlight' | 'replace' | 'mix'

/* ------------------------------------------------------------------ */
/* 样式（全部为可序列化值）                                              */
/* ------------------------------------------------------------------ */

export interface PointStyle {
  pixelSize?: number
  color?: string
  outlineColor?: string
  outlineWidth?: number
  heightReference?: HeightReferenceInput
  disableDepthTestDistance?: number
  scaleByDistance?: NearFarScalarLike
  distanceDisplayCondition?: DistanceDisplayConditionLike
}

export interface PolylineStyle {
  width?: number
  color?: string
  clampToGround?: boolean
  depthFailMaterial?: string
  zIndex?: number
  distanceDisplayCondition?: DistanceDisplayConditionLike
}

export interface PolygonStyle {
  fill?: boolean
  fillColor?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  height?: number
  extrudedHeight?: number
  heightReference?: HeightReferenceInput
  perPositionHeight?: boolean
}

export interface BillboardStyle {
  image: string
  width?: number
  height?: number
  scale?: number
  color?: string
  rotation?: number
  horizontalOrigin?: HorizontalOriginInput
  verticalOrigin?: VerticalOriginInput
  pixelOffset?: PixelOffset
  heightReference?: HeightReferenceInput
  disableDepthTestDistance?: number
  sizeInMeters?: boolean
  scaleByDistance?: NearFarScalarLike
  distanceDisplayCondition?: DistanceDisplayConditionLike
}

export interface LabelStyle {
  text: string
  font?: string
  fillColor?: string
  outlineColor?: string
  outlineWidth?: number
  style?: LabelStyleInput
  horizontalOrigin?: HorizontalOriginInput
  verticalOrigin?: VerticalOriginInput
  pixelOffset?: PixelOffset
  scale?: number
  showBackground?: boolean
  backgroundColor?: string
  backgroundPadding?: PixelOffset
  heightReference?: HeightReferenceInput
  disableDepthTestDistance?: number
  scaleByDistance?: NearFarScalarLike
  distanceDisplayCondition?: DistanceDisplayConditionLike
}

export interface ModelStyle {
  uri: string
  scale?: number
  minimumPixelSize?: number
  maximumScale?: number
  color?: string
  colorBlendMode?: ColorBlendModeInput
  colorBlendAmount?: number
  heightReference?: HeightReferenceInput
  silhouetteColor?: string
  silhouetteSize?: number
  orientation?: Orientation
  distanceDisplayCondition?: DistanceDisplayConditionLike
}

export interface BoxStyle {
  dimensions: { length: number; width: number; height: number }
  color?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  heightReference?: HeightReferenceInput
  orientation?: Orientation
}

export interface CylinderStyle {
  length: number
  topRadius: number
  bottomRadius: number
  color?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  heightReference?: HeightReferenceInput
  orientation?: Orientation
}

export interface EllipseStyle {
  semiMajorAxis: number
  semiMinorAxis: number
  height?: number
  extrudedHeight?: number
  rotation?: number
  fill?: boolean
  fillColor?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  heightReference?: HeightReferenceInput
}

export interface EllipsoidStyle {
  radii: { x: number; y: number; z: number }
  color?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  heightReference?: HeightReferenceInput
  orientation?: Orientation
}

export interface CorridorStyle {
  width: number
  height?: number
  extrudedHeight?: number
  fill?: boolean
  fillColor?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  heightReference?: HeightReferenceInput
}

export interface RectangleStyle {
  coordinates: { west: number; south: number; east: number; north: number }
  height?: number
  extrudedHeight?: number
  rotation?: number
  fill?: boolean
  fillColor?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  heightReference?: HeightReferenceInput
}

export interface WallStyle {
  maximumHeights?: number[]
  minimumHeights?: number[]
  fill?: boolean
  fillColor?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
}

export type PolylineVolumeShape =
  | { type: 'circle'; radius: number }
  | { type: 'rectangle'; length: number; width: number }
  | { type: 'polygon'; points: Array<{ x: number; y: number }> }

export interface PolylineVolumeStyle {
  shape: PolylineVolumeShape
  fill?: boolean
  fillColor?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
}

export interface PlaneStyle {
  dimensions: { x: number; y: number }
  normal: { x: number; y: number; z: number }
  color?: string
  outline?: boolean
  outlineColor?: string
  outlineWidth?: number
  orientation?: Orientation
}

export interface PathStyle {
  width?: number
  color?: string
  leadTime?: number
  trailTime?: number
  resolution?: number
  distanceDisplayCondition?: DistanceDisplayConditionLike
  /** 采样位置插值方式（entity:path / primitive:path 本地轨迹） */
  interpolation?: PathInterpolation
}

export interface PathInterpolation {
  type: 'linear' | 'lagrange' | 'hermite'
  degree?: number
}

export interface ParticleSystemEmitterStyle {
  type: 'circle' | 'sphere' | 'cone' | 'box'
  radius?: number
  angle?: number
  length?: number
  width?: number
  height?: number
}

export interface ParticleBurstStyle {
  time: number
  minimum: number
  maximum: number
}

/** 本地粒子更新回调；不进入 descriptor、同步与快照 */
export type ParticleUpdateCallback = (particle: Cesium.Particle, dt: number) => void

export interface ParticleSystemStyle {
  image: string
  startColor?: string
  endColor?: string
  startScale?: number
  endScale?: number
  minimumParticleLife?: number
  maximumParticleLife?: number
  minimumSpeed?: number
  maximumSpeed?: number
  imageSize?: number
  minimumImageSize?: { x: number; y: number }
  maximumImageSize?: { x: number; y: number }
  emissionRate?: number
  lifetime?: number
  loop?: boolean
  bursts?: ParticleBurstStyle[]
  minimumMass?: number
  maximumMass?: number
  sizeInMeters?: boolean
  emitter?: ParticleSystemEmitterStyle
  orientation?: Orientation
}

/* ------------------------------------------------------------------ */
/* 实体描述与信息                                                       */
/* ------------------------------------------------------------------ */

export interface EntityInfo<TStyle = Record<string, JsonValue>> {
  id: string
  type: string
  layerId: string
  selfVisible: boolean
  /** 归一化后的经纬高；点/标牌/模型等使用 */
  position?: LngLatHeight
  /** 线/面等使用的坐标序列 */
  positions?: LngLatHeight[]
  /** 时间采样轨迹（仅 path 本地使用，不参与同步） */
  samples?: TimePositionSample[]
  style: TStyle
  meta?: JsonValue
}

export interface TimePositionSampleInput {
  time: string
  position: PositionInput
}

export interface TimePositionSample {
  time: string
  position: LngLatHeight
}

export type EntityDescriptor<TStyle = Record<string, JsonValue>> = EntityInfo<TStyle>

/**
 * 可精确定位样式类型的对象类型映射。
 * 通过 entity.get(id, type) / primitive.get(id, type) 与带 type 的 update 重载获得类型安全的 style。
 */
export interface EntityStyleMap {
  'entity:point': PointStyle
  'entity:polyline': PolylineStyle
  'entity:polygon': PolygonStyle
  'entity:billboard': BillboardStyle
  'entity:label': LabelStyle
  'entity:model': ModelStyle
  'entity:box': BoxStyle
  'entity:cylinder': CylinderStyle
  'entity:ellipse': EllipseStyle
  'entity:ellipsoid': EllipsoidStyle
  'entity:corridor': CorridorStyle
  'entity:rectangle': RectangleStyle
  'entity:wall': WallStyle
  'entity:polylineVolume': PolylineVolumeStyle
  'entity:plane': PlaneStyle
  'entity:path': PathStyle
  'entity:particleSystem': ParticleSystemStyle
  'primitive:point': PointStyle
  'primitive:polyline': PolylineStyle
  'primitive:billboard': BillboardStyle
  'primitive:polygon': PolygonStyle
  'primitive:box': BoxStyle
  'primitive:cylinder': CylinderStyle
  'primitive:ellipse': EllipseStyle
  'primitive:ellipsoid': EllipsoidStyle
  'primitive:corridor': CorridorStyle
  'primitive:rectangle': RectangleStyle
  'primitive:wall': WallStyle
  'primitive:polylineVolume': PolylineVolumeStyle
  'primitive:label': LabelStyle
  'primitive:model': ModelStyle
  'primitive:plane': PlaneStyle
  'primitive:path': PathStyle
  'primitive:particleSystem': ParticleSystemStyle
}

export type EntityType = keyof EntityStyleMap
export type PrimitiveType = Extract<EntityType, `primitive:${string}`>
export type EntityStyle<T extends EntityType> = EntityStyleMap[T]

/** 类型收窄后的对象信息：type 与 style 一一对应 */
export type TypedEntityInfo<T extends EntityType> = Omit<EntityInfo<EntityStyleMap[T]>, 'type'> & {
  type: T
}

export interface BaseCreateOptions {
  id?: string
  layerId?: string
  selfVisible?: boolean
  meta?: JsonValue
}

export interface PointCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style?: PointStyle
}

export interface PolylineCreateOptions extends BaseCreateOptions {
  positions: PositionInput[]
  style?: PolylineStyle
}

export interface PolygonCreateOptions extends BaseCreateOptions {
  positions: PositionInput[]
  style?: PolygonStyle
}

export interface BillboardCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: BillboardStyle
}

export interface LabelCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: LabelStyle
}

export interface ModelCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: ModelStyle
}

export interface BoxCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: BoxStyle
}

export interface CylinderCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: CylinderStyle
}

export interface EllipseCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: EllipseStyle
}

export interface EllipsoidCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: EllipsoidStyle
}

export interface CorridorCreateOptions extends BaseCreateOptions {
  positions: PositionInput[]
  style: CorridorStyle
}

export interface RectangleCreateOptions extends BaseCreateOptions {
  style: RectangleStyle
}

export interface WallCreateOptions extends BaseCreateOptions {
  positions: PositionInput[]
  style: WallStyle
}

export interface PolylineVolumeCreateOptions extends BaseCreateOptions {
  positions: PositionInput[]
  style: PolylineVolumeStyle
}

export interface PlaneCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: PlaneStyle
}

export interface PathCreateOptions extends BaseCreateOptions {
  samples: TimePositionSampleInput[]
  style?: PathStyle
}

export interface ParticleSystemCreateOptions extends BaseCreateOptions {
  position: PositionInput
  style: ParticleSystemStyle
  /** 仅本地生效，不进入 descriptor / 同步 / exportState */
  updateCallback?: ParticleUpdateCallback
}

/** 更新补丁：id/type/layerId 不可通过 update 修改 */
export interface EntityUpdatePatch<TStyle = Record<string, JsonValue>> {
  style?: TStyle
  position?: PositionInput
  positions?: PositionInput[]
  samples?: TimePositionSampleInput[]
  meta?: JsonValue
}

/* ------------------------------------------------------------------ */
/* 图层                                                                */
/* ------------------------------------------------------------------ */

export interface LayerRecord {
  id: string
  name: string
  description: string
  visible: boolean
  meta: JsonValue
  order: number
}

export type LayerInfo = LayerRecord
export type LayerMeta = JsonValue

export interface LayerAddOptions {
  id?: string
  name?: string
  description?: string
  visible?: boolean
  meta?: JsonValue
}

export interface ClusterOptions {
  /** 是否开启图层内点/图标/标牌聚合 */
  enabled?: boolean
  /** 聚合像素范围 */
  pixelRange?: number
  /** 触发聚合的最小对象数（>= 2） */
  minimumClusterSize?: number
  clusterBillboards?: boolean
  clusterLabels?: boolean
  clusterPoints?: boolean
  /** 聚合结果显示开关 */
  show?: boolean
}

export interface ClusterInfo {
  enabled: boolean
  pixelRange: number
  minimumClusterSize: number
  clusterBillboards: boolean
  clusterLabels: boolean
  clusterPoints: boolean
  show: boolean
}

export interface LayerMoveEvent {
  entityId: string
  fromLayerId: string
  toLayerId: string
}

/* ------------------------------------------------------------------ */
/* 事件与同步                                                          */
/* ------------------------------------------------------------------ */

export type ContentModule = 'layer' | 'entity' | 'primitive' | 'tileset' | 'dataSource'
export type EventModule =
  | ContentModule
  | 'map'
  | 'camera'
  | 'clock'
  | 'imagery'
  | 'terrain'
  | 'skybox'
  | 'lighting'
  | 'postProcess'
  | 'sceneEvent'
  | 'mouseEvent'

export interface EventPayload<TSnapshot = unknown> {
  module: EventModule
  action: string
  id?: string
  type?: string
  snapshot?: TSnapshot
  items?: EventPayload[]
  timestamp: number
  [key: string]: unknown
}

export type EventHandler = (payload: EventPayload) => void

export interface ChangeMessage extends EventPayload {
  schemaVersion: number
  source: string
}

export interface ExportStateLayer {
  record: LayerRecord
  /** 图层聚合配置（可选，旧快照缺省时按默认关闭处理） */
  clustering?: ClusterInfo
  objects: EntityDescriptor[]
}

export interface ExportState {
  schemaVersion: number
  clientId: string
  mainLayerId: string
  layers: ExportStateLayer[]
  /** DataSource 生成要素的本端修改状态（按要素在当前数据源中的索引记录） */
  dataSourceFeatures?: DataSourceFeatureState[]
  exportedAt: string
}

/** 单个 DataSource 要素的可同步修改状态 */
export interface DataSourceFeatureState {
  sourceId: string
  featureIndex: number
  selfVisible?: boolean
  name?: string
  removed?: boolean
}

/* ------------------------------------------------------------------ */
/* 配置与入口                                                          */
/* ------------------------------------------------------------------ */

export interface MapConfig {
  /** 单图层业务对象数上限 */
  maxEntitiesPerLayer: number
  /** 图层数量上限 */
  maxLayers: number
  /** 图层显隐切换耗时告警阈值（毫秒，0 表示不告警） */
  visibilitySwitchThresholdMs: number
  /** 相机变化事件节流（毫秒） */
  cameraChangeThrottleMs: number
  /** 时钟变化事件节流（毫秒） */
  clockChangeThrottleMs: number
}

export interface CreateMapOptions {
  container: string | HTMLElement
  /** Cesium 静态资源目录 URL；不传则使用全局配置或自动推断 */
  cesiumBaseUrl?: string
  /** 透传给 Cesium.Viewer 的选项；默认关闭全部内置控件并把版权信息移出 DOM，可用这里同名选项覆盖 */
  viewerOptions?: ViewerConfig
  /** 实例标识，用于自动生成 id 前缀；同一协作场景内两端应不同 */
  clientId?: string
  config?: Partial<MapConfig>
}

export type ViewerConfig = ConstructorParameters<typeof Cesium.Viewer>[1]

/* ------------------------------------------------------------------ */
/* 相机与时钟                                                          */
/* ------------------------------------------------------------------ */

export interface CameraInfo {
  lng: number
  lat: number
  height: number
  heading: number
  pitch: number
  roll: number
}

export interface CameraViewOptions extends Partial<CameraInfo> {
  duration?: number
}

export interface ClockInfo {
  startTime: string
  stopTime: string
  currentTime: string
  multiplier: number
  shouldAnimate: boolean
  clockRange: 'UNBOUNDED' | 'CLAMPED' | 'LOOP_STOP'
  clockStep: 'TICK_DEPENDENT' | 'SYSTEM_CLOCK_MULTIPLIER' | 'SYSTEM_CLOCK'
}

/* ------------------------------------------------------------------ */
/* 鼠标拾取                                                            */
/* ------------------------------------------------------------------ */

export interface Cartesian3Like {
  x: number
  y: number
  z: number
}

export interface MouseEventPayload {
  screen: { x: number; y: number }
  lngLat?: LngLatHeight
  cartesian?: Cartesian3Like
  nativeEvent?: MouseEvent | PointerEvent
}

export interface PickResult extends EntityInfo {
  screen: { x: number; y: number }
  mouse: { x: number; y: number }
  world: Cartesian3Like
  /** DataSource 生成要素时对应的数据源对象 id */
  dataSourceId?: string
  name?: string
  featureIndex?: number
}

/** DataSource 加载生成的要素（只读视图，由 Cesium 数据源生成，不进入 EntityRegistry） */
export interface DataSourceFeatureInfo extends EntityInfo {
  type: 'dataSource:feature'
  dataSourceId: string
  name?: string
  /** 要素在当前数据源 entities 列表中的稳定索引（重载后重新计算） */
  featureIndex: number
}

/* ------------------------------------------------------------------ */
/* 地图级对象                                                          */
/* ------------------------------------------------------------------ */

export interface ImageryAddOptions {
  type: 'url' | 'osm' | 'wms' | 'wmts' | 'arcgis' | 'ion'
  url?: string
  /** 瓦片 URL 模板，仅 type='url' 时生效 */
  template?: string
  /** WMS 图层名，type='wms' 时必填 */
  layers?: string
  /** WMTS 图层名，type='wmts' 时必填 */
  layer?: string
  /** Cesium Ion 影像资产 id，type='ion' 时必填 */
  assetId?: number
  /** ArcGIS token（type='arcgis' 可选） */
  token?: string
  /** Ion accessToken（type='ion' 可选） */
  accessToken?: string
  /** ArcGIS：是否优先使用预缓存瓦片 */
  usePreCachedTilesIfAvailable?: boolean
  /** ArcGIS / WMS：是否开启要素拾取 */
  enablePickFeatures?: boolean
  /** WMTS 样式，默认 default */
  style?: string
  /** WMTS 图片格式，默认 image/jpeg */
  format?: string
  /** WMTS 矩阵集，默认 default */
  tileMatrixSetID?: string
  tileMatrixLabels?: string[]
  /** WMS 附加参数 */
  parameters?: Record<string, JsonValue>
  /** WMTS dimensions 参数 */
  dimensions?: Record<string, JsonValue>
  subdomains?: string | string[]
  rectangle?: { west: number; south: number; east: number; north: number }
  minimumLevel?: number
  maximumLevel?: number
  tileWidth?: number
  tileHeight?: number
  credit?: string
  visible?: boolean
}

export interface TerrainSetOptions {
  type: 'url' | 'ellipsoid' | 'ion' | 'arcgis'
  url?: string
  /** Cesium Ion 地形资产 id，type='ion' 时必填 */
  assetId?: number
  /** 可选：设置 Cesium.Ion.defaultAccessToken（全局，多实例共享） */
  accessToken?: string
  /** ArcGIS 地形 token，type='arcgis' 时可选 */
  token?: string
  requestVertexNormals?: boolean
  requestWaterMask?: boolean
}

export interface SkyboxSetOptions {
  show?: boolean
  sources?: {
    positiveX: string
    negativeX: string
    positiveY: string
    negativeY: string
    positiveZ: string
    negativeZ: string
  }
}

export interface LightingSetOptions {
  enableLighting?: boolean
  showGroundAtmosphere?: boolean
  globeShow?: boolean
}

export interface PostProcessAddOptions {
  fragmentShader: string
  uniforms?: Record<string, JsonValue>
  textureScale?: number
  sampleMode?: 'nearest' | 'linear'
}

export interface TilesetAddOptions {
  url: string
  layerId?: string
  id?: string
  selfVisible?: boolean
  meta?: JsonValue
  /** 透传给 Cesium3DTileset.fromUrl 的选项 */
  tilesetOptions?: Record<string, unknown>
}

export interface TilesetUpdateOptions {
  url?: string
  tilesetOptions?: Record<string, unknown>
  meta?: JsonValue
}

export interface DataSourceAddOptions {
  type: 'geojson' | 'czml' | 'kml'
  url?: string
  data?: unknown
  layerId?: string
  id?: string
  selfVisible?: boolean
  meta?: JsonValue
  options?: Record<string, unknown>
}

export interface DataSourceUpdateOptions {
  url?: string
  data?: unknown
  options?: Record<string, unknown>
  meta?: JsonValue
}

export interface DataSourceFeatureUpdateOptions {
  selfVisible?: boolean
  name?: string
}
