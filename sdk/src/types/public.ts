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
  | 'atmosphere'
  | 'fog'
  | 'shadow'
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

export interface ObjectPickResult extends EntityInfo {
  /** 业务对象类型或 DataSource 生成要素；排除 3D Tiles 要素以便联合类型收窄 */
  type: EntityType | 'dataSource:feature'
  screen: { x: number; y: number }
  mouse: { x: number; y: number }
  world: Cartesian3Like
  /** DataSource 生成要素时对应的数据源对象 id */
  dataSourceId?: string
  name?: string
  featureIndex?: number
}

/** 3D Tiles 内容要素的拾取结果（只读快照，不进入 EntityRegistry） */
export interface TilesetFeaturePickResult {
  type: 'tileset:feature'
  /** 合成 id：`${tilesetId}:${featureId}`，仅用于本次拾取结果，不是注册表 id */
  id: string
  tilesetId: string
  layerId: string
  /** Cesium3DTileFeature.featureId；3D Tiles 1.0 即 batchId */
  featureId: number
  properties: Record<string, JsonValue>
  screen: { x: number; y: number }
  mouse: { x: number; y: number }
  world: Cartesian3Like
}

/** 统一拾取结果：业务对象 / 数据源要素 / 3D Tiles 内容要素 */
export type PickResult = ObjectPickResult | TilesetFeaturePickResult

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

export type ImageryType =
  | 'url'
  | 'osm'
  | 'wms'
  | 'wmts'
  | 'arcgis'
  | 'ion'
  | 'bing'
  | 'mapbox'
  | 'mapboxStyle'
  | 'tms'
  | 'singleTile'

export type BingMapStyleInput =
  | 'aerial'
  | 'aerialWithLabels'
  | 'aerialWithLabelsOnDemand'
  | 'road'
  | 'roadOnDemand'
  | 'canvasDark'
  | 'canvasLight'
  | 'canvasGray'
  | 'ordnanceSurvey'
  | 'collinsBart'

/**
 * ImageryLayer 显示参数（与原 ImageryAddOptions 字段平铺，不新增嵌套 style）。
 * 所有数量字段都直接映射到同名 Cesium ImageryLayer 属性；hue 使用 SDK 的度制约定。
 */
export interface ImageryDisplayOptions {
  /** 图层透明度，0–1，默认 1 */
  alpha?: number
  /** 白天透明度，0–1，默认 1；仅 enableLighting=true 时生效 */
  dayAlpha?: number
  /** 夜间透明度，0–1，默认 1；仅 enableLighting=true 时生效 */
  nightAlpha?: number
  /** 亮度，≥0，默认 1（1 为原图） */
  brightness?: number
  /** 对比度，≥0，默认 1（1 为原图） */
  contrast?: number
  /** 饱和度，≥0，默认 1（1 为原图） */
  saturation?: number
  /** 伽马校正，>0，默认 1（1 为原图） */
  gamma?: number
  /** 色相，单位为度，0–360，默认 0（内部转为弧度） */
  hue?: number
  /** 分屏方向，默认 none */
  splitDirection?: 'left' | 'right' | 'none'
  /** 挖空影像的矩形范围（度） */
  cutoutRectangle?: { west: number; south: number; east: number; north: number }
  /** 要设为透明的 CSS 颜色字符串 */
  colorToAlpha?: string
  /** colorToAlpha 的阈值，0–1，默认 0.004 */
  colorToAlphaThreshold?: number
}

export interface ImageryAddOptions extends ImageryDisplayOptions {
  type: ImageryType
  url?: string
  /** 瓦片 URL 模板，仅 type='url' 时生效 */
  template?: string
  /** WMS 图层名，type='wms' 时必填 */
  layers?: string
  /** WMTS 图层名，type='wmts' 时必填 */
  layer?: string
  /** Cesium Ion 影像资产 id，type='ion' 时必填 */
  assetId?: number
  /** Bing Maps key，type='bing' 时必填 */
  key?: string
  /** Bing Maps 影像样式，type='bing' 时可选；使用 SDK 的小驼峰字符串枚举 */
  mapStyle?: BingMapStyleInput
  /** Bing Maps 文化/语言参数，type='bing' 时可选 */
  culture?: string
  /** Bing Maps 图层参数，type='bing' 时可选 */
  mapLayer?: string
  /** Mapbox 地图 id，type='mapbox' 时必填 */
  mapId?: string
  /** Mapbox Style 样式 id，type='mapboxStyle' 时必填 */
  styleId?: string
  /** Mapbox Style 用户名，type='mapboxStyle' 时可选 */
  username?: string
  /** Mapbox Style 瓦片尺寸，type='mapboxStyle' 时可选 */
  tilesize?: number
  /** Mapbox Style 是否使用 scale factor，type='mapboxStyle' 时可选 */
  scaleFactor?: boolean
  /** TMS 瓦片文件扩展名，type='tms' 时可选 */
  fileExtension?: string
  /** TMS 是否翻转 XY，type='tms' 时可选 */
  flipXY?: boolean
  /** ArcGIS token（type='arcgis' 可选） */
  token?: string
  /** Ion / Mapbox / MapboxStyle accessToken（对应类型时可选或必填） */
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

export type TerrainType = 'url' | 'ellipsoid' | 'ion' | 'arcgis' | '3dtiles'

/**
 * 场景级地形显示参数（与 TerrainSetOptions 字段平铺）。
 * 其中垂直夸张实际作用于 Scene：走 Cesium 垂直夸张管线的 Globe、Model、3D Tiles 等都会受影响，
 * 不是只把地形瓦片拉高。
 */
export interface TerrainGlobeOptions {
  /** 场景垂直夸张倍数（映射 Cesium 1.148 的 Scene.verticalExaggeration），默认 1；不只缩放地形瓦片 */
  terrainExaggeration?: number
  /** 垂直夸张的参考高度（米，映射 Scene.verticalExaggerationRelativeHeight），默认 0 */
  terrainExaggerationRelativeHeight?: number
  /** 是否进行地形深度测试，默认 false */
  depthTestAgainstTerrain?: boolean
}

export interface TerrainSetOptions extends TerrainGlobeOptions {
  type: TerrainType
  url?: string
  /** Cesium Ion 地形资产 id；type='ion' 时必填，type='3dtiles' 时与 url 二选一 */
  assetId?: number
  /** 可选：设置 Cesium.Ion.defaultAccessToken（全局，多实例共享）；type='3dtiles' 使用资产时同样生效 */
  accessToken?: string
  /** ArcGIS 地形 token，type='arcgis' 时可选 */
  token?: string
  requestVertexNormals?: boolean
  requestWaterMask?: boolean
  /** 是否请求地形元数据，type='url' / 'ion' 时可选 */
  requestMetadata?: boolean
}

export interface TerrainSampleOptions {
  /** 不传使用 sampleTerrainMostDetailed；传入则使用 sampleTerrain(level)（非负整数） */
  level?: number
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

/** 大气动态光照来源：none 不使用，scene 使用场景当前光源，sun 始终使用太阳方向 */
export type AtmosphereDynamicLighting = 'none' | 'scene' | 'sun'

/** 天空大气的可配置字段（映射 scene.skyAtmosphere） */
export interface AtmosphereSkyOptions {
  show?: boolean
  perFragment?: boolean
  lightIntensity?: number
  /** 色相偏移，按 Cesium 归一化色轮语义（1 为完整一圈），不是角度 */
  hueShift?: number
  saturationShift?: number
  brightnessShift?: number
}

/** 地球表面大气的可配置字段（映射 globe.atmosphere*）；显示开关仍由 map.lighting.showGroundAtmosphere 管理 */
export interface AtmosphereGroundOptions {
  lightIntensity?: number
  hueShift?: number
  saturationShift?: number
  brightnessShift?: number
}

/** 3D Tiles / Model 等内容的大气着色字段（映射 scene.atmosphere） */
export interface AtmosphereContentOptions {
  lightIntensity?: number
  hueShift?: number
  saturationShift?: number
  brightnessShift?: number
  dynamicLighting?: AtmosphereDynamicLighting
}

export interface AtmosphereSetOptions {
  sky?: AtmosphereSkyOptions
  ground?: AtmosphereGroundOptions
  content?: AtmosphereContentOptions
}

export interface AtmosphereSkyInfo {
  show: boolean
  perFragment: boolean
  lightIntensity: number
  hueShift: number
  saturationShift: number
  brightnessShift: number
}

export interface AtmosphereGroundInfo {
  lightIntensity: number
  hueShift: number
  saturationShift: number
  brightnessShift: number
}

export interface AtmosphereContentInfo {
  lightIntensity: number
  hueShift: number
  saturationShift: number
  brightnessShift: number
  dynamicLighting: AtmosphereDynamicLighting
}

export interface AtmosphereInfo {
  sky: AtmosphereSkyInfo
  ground: AtmosphereGroundInfo
  content: AtmosphereContentInfo
}

/** 原生大气距离雾配置（映射 scene.fog） */
export interface FogSetOptions {
  enabled?: boolean
  renderable?: boolean
  density?: number
  heightScalar?: number
  heightFalloff?: number
  maxHeight?: number
  visualDensityScalar?: number
  screenSpaceErrorFactor?: number
  minimumBrightness?: number
}

export interface FogInfo {
  enabled: boolean
  renderable: boolean
  density: number
  heightScalar: number
  heightFalloff: number
  maxHeight: number
  visualDensityScalar: number
  screenSpaceErrorFactor: number
  minimumBrightness: number
}

/** 场景级阴影地图配置（映射 scene.shadowMap），不自动修改各内容对象的阴影模式 */
export interface ShadowSetOptions {
  enabled?: boolean
  darkness?: number
  size?: number
  softShadows?: boolean
  normalOffset?: boolean
  fadingEnabled?: boolean
  maximumDistance?: number
}

export interface ShadowInfo {
  enabled: boolean
  darkness: number
  size: number
  softShadows: boolean
  normalOffset: boolean
  fadingEnabled: boolean
  maximumDistance: number
}

export interface PostProcessAddOptions {
  fragmentShader: string
  uniforms?: Record<string, JsonValue>
  textureScale?: number
  sampleMode?: 'nearest' | 'linear'
}

export type PostProcessTonemapper = 'pbrNeutral' | 'aces' | 'filmic' | 'reinhard' | 'modifiedReinhard'

export interface PostProcessBloomOptions {
  enabled?: boolean
  contrast?: number
  brightness?: number
  delta?: number
  sigma?: number
  stepSize?: number
  glowOnly?: boolean
}

export interface PostProcessBloomInfo {
  enabled: boolean
  contrast: number
  brightness: number
  delta: number
  sigma: number
  stepSize: number
  glowOnly: boolean
}

export interface PostProcessAmbientOcclusionOptions {
  enabled?: boolean
  intensity?: number
  bias?: number
  lengthCap?: number
  directionCount?: number
  stepCount?: number
  ambientOcclusionOnly?: boolean
}

export interface PostProcessAmbientOcclusionInfo {
  enabled: boolean
  intensity: number
  bias: number
  lengthCap: number
  directionCount: number
  stepCount: number
  ambientOcclusionOnly: boolean
}

/** Cesium 原生内置后处理配置；hdr 为 true 时色调映射与曝光才生效 */
export interface PostProcessBuiltinSetOptions {
  hdr?: boolean
  tonemapper?: PostProcessTonemapper
  exposure?: number
  fxaa?: boolean
  bloom?: PostProcessBloomOptions
  ambientOcclusion?: PostProcessAmbientOcclusionOptions
}

export interface PostProcessBuiltinInfo {
  hdr: boolean
  tonemapper: PostProcessTonemapper
  exposure: number
  fxaa: boolean
  bloom: PostProcessBloomInfo
  ambientOcclusion: PostProcessAmbientOcclusionInfo
}

export interface TilesetAddOptions {
  url: string
  layerId?: string
  id?: string
  selfVisible?: boolean
  meta?: JsonValue
  /** 透传给 Cesium3DTileset.fromUrl 的选项 */
  tilesetOptions?: Record<string, unknown>
  /** 3D Tiles 声明式样式（Cesium3DTileStyle JSON）；与 customShader 不能同时设置 */
  tileStyle?: TilesetStyle | null
  /** 纯 JSON 的 CustomShader 配置；与 tileStyle 不能同时设置 */
  customShader?: TilesetCustomShader | null
  /** 相对 3D Tiles 根节点坐标系的裁剪平面集合 */
  clippingPlanes?: TilesetClippingPlanes | null
}

export interface TilesetUpdateOptions {
  url?: string
  tilesetOptions?: Record<string, unknown>
  meta?: JsonValue
  tileStyle?: TilesetStyle | null
  customShader?: TilesetCustomShader | null
  clippingPlanes?: TilesetClippingPlanes | null
}

/**
 * Cesium3DTileStyle 的声明式 JSON。
 * 支持 show / color / pointSize / label* / meta 等样式字段及其表达式字符串，不接收函数。
 */
export type TilesetStyle = Record<string, JsonValue>

/** 3D Tiles 对象描述模型中的 style（运行时视觉配置与源配置使用同一份可同步数据） */
export interface TilesetDescriptorStyle {
  url: string
  options?: Record<string, JsonValue>
  tileStyle?: TilesetStyle
  customShader?: TilesetCustomShader
  clippingPlanes?: TilesetClippingPlanes
}

export type TilesetInfo = EntityInfo<TilesetDescriptorStyle>

export type TilesetShaderMode = 'modifyMaterial' | 'replaceMaterial'
export type TilesetShaderTranslucencyMode = 'inherit' | 'opaque' | 'translucent'
export type TilesetShaderLightingModel = 'unlit' | 'pbr'

export type TilesetShaderUniformType =
  | 'float'
  | 'int'
  | 'bool'
  | 'vec2'
  | 'vec3'
  | 'vec4'
  | 'ivec2'
  | 'ivec3'
  | 'ivec4'
  | 'mat2'
  | 'mat3'
  | 'mat4'

/** 与 Cesium.UniformSpecifier 一一对应的 JSON 形式；矩阵按列主序展开 */
export interface TilesetShaderUniform {
  type: TilesetShaderUniformType
  value: number | boolean | number[]
}

export type TilesetShaderVaryingType = 'float' | 'vec2' | 'vec3' | 'vec4' | 'mat2' | 'mat3' | 'mat4'

export interface TilesetCustomShader {
  mode?: TilesetShaderMode
  lightingModel?: TilesetShaderLightingModel
  translucencyMode?: TilesetShaderTranslucencyMode
  uniforms?: Record<string, TilesetShaderUniform>
  varyings?: Record<string, TilesetShaderVaryingType>
  /** GLSL 源码，必须包含 void vertexMain(VertexInput, inout czm_modelVertexOutput) */
  vertexShaderText?: string
  /** GLSL 源码，必须包含 void fragmentMain(FragmentInput, inout czm_modelMaterial) */
  fragmentShaderText?: string
}

export interface TilesetClippingPlane {
  /** 裁剪坐标系中的法线方向；不要求单位长度，SDK 会归一化并按比例修正 distance */
  normal: { x: number; y: number; z: number }
  /** 沿法线的有符号距离；Cesium 会裁剪 normal·p + distance < 0 的一侧 */
  distance: number
}

export interface TilesetClippingPlanes {
  planes: TilesetClippingPlane[]
  enabled?: boolean
  /** true：位于任一平面外侧即裁剪；false：位于所有平面外侧才裁剪 */
  unionClippingRegions?: boolean
  edgeColor?: string
  edgeWidth?: number
  /** 4×4 列主序矩阵，相对裁剪坐标系增加一次变换 */
  modelMatrix?: number[]
}

export interface TilesetPickOptions {
  /** drillPick 的最大命中数，默认 10 */
  limit?: number
  /** 只返回指定 3D Tiles 对象的要素 */
  tilesetId?: string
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
