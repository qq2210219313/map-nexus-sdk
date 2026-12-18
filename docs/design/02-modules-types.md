## 5. 目录结构

```text
sdk/
├─ package.json
├─ tsconfig.json
├─ tsup.config.ts
├─ scripts/
│  ├─ copy-cesium-static.mjs
│  └─ verify-m0.mjs
├─ src/
│  ├─ index.ts
│  ├─ bootstrap/
│  │  ├─ createViewer.ts
│  │  └─ cesiumBaseUrl.ts
│  ├─ map/
│  │  ├─ Map.ts
│  │  ├─ Config.ts
│  │  ├─ PendingQueue.ts
│  │  └─ EventBus.ts
│  ├─ layer/
│  │  ├─ LayerManager.ts
│  │  ├─ LayerRecord.ts
│  │  ├─ LayerAdapter.ts
│  │  └─ adapters/
│  │     ├─ EntityLayerAdapter.ts
│  │     ├─ PrimitiveLayerAdapter.ts
│  │     ├─ TilesetLayerAdapter.ts
│  │     └─ DataSourceLayerAdapter.ts
│  ├─ entity/
│  │  ├─ EntityRegistry.ts
│  │  ├─ ITypeManager.ts
│  │  ├─ managers/
│  │  │  ├─ EntityPointManager.ts
│  │  │  ├─ EntityPolylineManager.ts
│  │  │  ├─ ...（按类型）
│  │  │  ├─ PrimitivePointManager.ts
│  │  │  └─ ...
│  │  ├─ descriptor/
│  │  │  ├─ EntityDescriptor.ts
│  │  │  └─ ...各类型 Descriptor
│  │  └─ mapper/
│  │     ├─ MapperRegistry.ts
│  │     └─ ...各类型 Mapper
│  ├─ serializer/
│  │  ├─ Serializer.ts
│  │  └─ styleSerializers/
│  ├─ raw/
│  │  ├─ PointDrawer.ts
│  │  ├─ LineDrawer.ts
│  │  └─ ...各一级 Drawer
│  ├─ mouse/
│  │  └─ MouseEventManager.ts
│  ├─ scene/
│  │  ├─ ImageryManager.ts
│  │  ├─ TerrainManager.ts
│  │  ├─ SkyboxManager.ts
│  │  ├─ LightingManager.ts
│  │  ├─ PostProcessManager.ts
│  │  ├─ CameraManager.ts
│  │  ├─ ClockManager.ts
│  │  └─ SceneEventManager.ts
│  ├─ utils/
│  │  ├─ index.ts
│  │  └─ coord.ts
│  └─ types/
│     └─ public.ts
├─ examples/
│  ├─ umd.html
│  └─ esm.html
└─ dist/                     // 构建生成
   ├─ index.mjs
   ├─ index.umd.js
   ├─ index.d.ts
   └─ cesium-static/         // 静态资源（包根平级，见 M0）
      ├─ Workers/
      ├─ Assets/
      ├─ ThirdParty/
      └─ Widgets/
```

### 5.1 文件职责表

| 文件 | 职责 |
|---|---|
| `src/index.ts` | 对外导出：`createViewer`、`setCesiumBaseUrl`、`getCesiumBaseUrl`、`version`、公共类型 |
| `src/bootstrap/createViewer.ts` | M0 极简 Viewer 创建入口；M1 起保留并标注 deprecated |
| `src/bootstrap/cesiumBaseUrl.ts` | `CESIUM_BASE_URL` 解析：显式优先、全局默认、自动推断、失败报错 |
| `src/map/Map.ts` | Map 门面：构造、Manager 持有、ready、事件入口、batch、destroy |
| `src/map/Config.ts` | 实例内配置，默认值合并、get/set |
| `src/map/PendingQueue.ts` | 单队列 FIFO，ready 后 flush，destroy 清空 |
| `src/map/EventBus.ts` | 按实例隔离事件总线，on/off/emit/onAny/offAny/clear，batch 聚合 |
| `src/layer/LayerManager.ts` | 图层 CRUD、主图层、显隐、清空、级联删除、moveUp/moveDown、meta、事件 |
| `src/layer/LayerRecord.ts` | 图层纯数据记录 |
| `src/layer/LayerAdapter.ts` | 图层适配器接口 |
| `src/layer/adapters/*` | Entity/Primitive/Tileset/DataSource 显隐与清理适配 |
| `src/entity/EntityRegistry.ts` | 跨类型路由、id 生成与唯一性、各类型创建方法、事件入口 |
| `src/entity/ITypeManager.ts` | 类型 Manager 统一接口 |
| `src/entity/managers/*` | 各类型实体的 create/get/update/remove/changeLayer/listByLayer/toDescriptor/fromDescriptor |
| `src/entity/descriptor/*` | 各类型可序列化描述模型 |
| `src/entity/mapper/*` | 描述 ↔ Cesium 对象映射，注册表 |
| `src/serializer/Serializer.ts` | 公共字段序列化、事件序列化、图层序列化、样式序列化注册表 |
| `src/raw/*` | 一级 Drawer，包装 Cesium 原生绘制，不绑定图层 |
| `src/mouse/MouseEventManager.ts` | 鼠标订阅/取消/拾取；不承担坐标转换 |
| `src/scene/*` | 地图级 Manager：imagery/terrain/skybox/lighting/postProcess/camera/clock/sceneEvent |
| `src/utils/*` | 公共工具：坐标转换等；纯函数共享，依赖 Viewer 的需 ready |
| `src/types/public.ts` | 对外公共类型 |

---

## 6. 模块设计（接口签名级）

### 6.1 Map

```ts
interface MapOptions {
  container: string | HTMLElement
  cesiumBaseUrl?: string
  viewerOptions?: Record<string, any>
  config?: Partial<MapConfig>
}

class Map {
  constructor(options: MapOptions)

  readonly layer: LayerManager
  readonly entity: EntityRegistry
  readonly primitive: PrimitiveManager
  readonly tileset: TilesetManager
  readonly dataSource: DataSourceManager
  readonly mouseEvent: MouseEventManager
  readonly utils: Utils
  readonly raw: RawDrawers
  readonly imagery: ImageryManager
  readonly terrain: TerrainManager
  readonly skybox: SkyboxManager
  readonly lighting: LightingManager
  readonly postProcess: PostProcessManager
  readonly camera: CameraManager
  readonly clock: ClockManager
  readonly sceneEvent: SceneEventManager

  getViewer(): Viewer
  ready(): Promise<void>
  setConfig(config: Partial<MapConfig>): void
  destroy(): void
  isDestroyed(): boolean

  on(event: string, handler: EventHandler): string
  off(token: string): void
  onAny(handler: EventHandler): string
  offAny(token: string): void
  batch<T>(fn: () => T): T
}
```

约束：
- `new Map` 同步返回；Viewer 异步初始化；`ready()` 返回就绪 Promise。
- 构造时同步创建 `Config`/`EventBus`/`PendingQueue`/各 Manager/默认 `LayerRecord`（不依赖 Viewer），设为主图层。
- Viewer ready 后 `PendingQueue.flush()`，emit `map:ready`。
- `map.entity` 是 Registry 本体，挂各类型创建方法；`map.primitive` 等是直通入口，统一进 Registry id 空间与事件体系。
- `destroy()` 后调任何方法日志报错。

### 6.2 Config

```ts
interface MapConfig {
  maxEntitiesPerLayer: number
  maxLayers: number
  visibilitySwitchThresholdMs: number
  cesiumBaseUrl: string
  cameraChangeThrottleMs: number
  clockChangeThrottleMs: number
}

class Config {
  get<K extends keyof MapConfig>(key: K): MapConfig[K]
  set(partial: Partial<MapConfig>): void
}
```

约束：实例内配置，默认值来自静态 `DEFAULT_CONFIG`；`setConfig` 合并更新；多实例隔离。

### 6.3 PendingQueue

```ts
class PendingQueue {
  enqueue(op: () => void): void
  flush(): void
  clear(): void
  readonly size: number
}
```

约束：单队列 FIFO；`flush` 由 Viewer ready 触发；`clear` 由 destroy 调用；队列保证“新增图层→设主图层→删旧图层”顺序。

### 6.4 EventBus

```ts
class EventBus {
  on(event: string, handler: EventHandler): string
  off(token: string): void
  emit(event: string, payload: EventPayload): void
  onAny(handler: EventHandler): string
  offAny(token: string): void
  clear(): void
}
```

约束：
- 事件名 `{module}:{action}`；`{module}:*` 为模块汇总通道；`onAny` 收全量。
- 按实例隔离。
- `batch` 期间 emit 被拦截进 buffer，结束后按模块+action 聚合 emit。
- 不携带 Cesium 对象。
- `raw` 创建不 emit 管理类事件；`mouseEvent` 不纳入 `onAny` 默认通道；`sceneEvent` 只透传原始事件、不强制 snapshot 可序列化。

### 6.5 LayerManager 与 LayerAdapter

```ts
interface LayerInfo extends LayerRecord {}  // 对外只读视图

class LayerManager {
  add(options?: { name?: string; description?: string; meta?: any }): string
  remove(layerId: string): void
  setMain(layerId: string): void
  getMain(): string
  get(layerId: string): LayerInfo | null
  list(): LayerInfo[]
  setVisible(layerId: string, visible: boolean): void
  hide(layerId: string): void
  show(layerId: string): void
  rename(layerId: string, name: string, description?: string): void
  clear(layerId: string): void
  moveUp(layerId: string): void
  moveDown(layerId: string): void
  getEntities(layerId: string): EntityInfo[]
  getMeta(layerId: string): any               // 返回引用
  setMeta(layerId: string, meta: any): void    // 整体替换
  setMetaKey(layerId: string, key: string, value: any): void
  deleteMetaKey(layerId: string, key: string): void
  moveEntity(entityId: string, targetLayerId: string): void
  on(event: string, handler: EventHandler): string
  off(token: string): void
}

interface LayerAdapter {
  setVisible(layerId: string, visible: boolean): void
  remove(layerId: string): void
  clear(layerId: string): void
}
```

约束：
- 主图层不可删；只剩一个图层不可删；`setMain` 同步原子。
- `clear` 保留图层、删所有实体、触发各实体 remove。
- 删除/清空走 `entityRegistry.remove` 级联，不发额外图层级通知。
- LayerAdapter 按图层内对象类型组合调用：Entity 用 `CustomDataSource.show`，Tileset 用 `tileset.show`，Primitive 用 `primitive.show`，数据源用 `dataSource.show`。
- 不对外暴露图层对象，只返回 `LayerInfo` 描述。

### 6.6 EntityRegistry 与 ITypeManager

```ts
interface EntityInfo {
  id: string
  type: string
  layerId: string
  selfVisible: boolean
  style: Record<string, any>
  position: any
  meta: any
}

interface EntityCreateOptions {
  id?: string
  layerId?: string
  selfVisible?: boolean
  style?: Record<string, any>
  position?: any
  meta?: any
}

interface ITypeManager {
  readonly type: string
  create(descriptor: EntityDescriptor): string
  get(id: string): EntityInfo | null
  update(id: string, patch: Partial<EntityDescriptor>): void
  remove(id: string): void
  changeLayer(id: string, targetLayerId: string): void
  setSelfVisible(id: string, visible: boolean): void
  listByLayer(layerId: string): EntityInfo[]
  toDescriptor(id: string): EntityDescriptor | null
  fromDescriptor(descriptor: EntityDescriptor): string
}

class EntityRegistry {
  // 跨类型操作
  get(id: string): EntityInfo | null
  update(id: string, patch: Partial<EntityDescriptor>): void
  remove(id: string): void
  changeLayer(id: string, targetLayerId: string): void
  setSelfVisible(id: string, visible: boolean): void
  toDescriptor(id: string): EntityDescriptor | null
  fromDescriptor(descriptor: EntityDescriptor): string

  // 各类型创建方法（静态签名，业务形态：map.entity.point(...)）
  point(options: EntityCreateOptions): string
  polyline(options: EntityCreateOptions): string
  polygon(options: EntityCreateOptions): string
  model(options: EntityCreateOptions): string
  label(options: EntityCreateOptions): string
  billboard(options: EntityCreateOptions): string
  box(options: EntityCreateOptions): string
  cylinder(options: EntityCreateOptions): string
  ellipse(options: EntityCreateOptions): string
  ellipsoid(options: EntityCreateOptions): string
  corridor(options: EntityCreateOptions): string
  rectangle(options: EntityCreateOptions): string
  wall(options: EntityCreateOptions): string
  polylineVolume(options: EntityCreateOptions): string
  plane(options: EntityCreateOptions): string
  path(options: EntityCreateOptions): string
  particleSystem(options: EntityCreateOptions): string
  particle(options: EntityCreateOptions): string   // 别名，映射 particleSystem
  cluster(options: EntityCreateOptions): string

  on(event: string, handler: EventHandler): string
  off(token: string): void
}
```

约束：
- id 立即生成返回；描述先建；ready 后落 Cesium。
- 传入重复 id 报错取消创建。
- 图层解析：空/null/undefined/"" → 主图层；不存在 → warn 回退主图层。
- `fromDescriptor` 走对应 Manager 创建路径，绑定 `layerId`，入队 ready 后落 Cesium。
- `PrimitiveManager`/`TilesetManager`/`DataSourceManager` 与 `ITypeManager` 同构 + 类型特有方法。

### 6.7 Descriptor / Mapper / Serializer

```ts
interface MapperContext {
  viewer: Viewer
  layerDataSource: CustomDataSource
}

interface Mapper {
  toCesium(descriptor: EntityDescriptor, ctx: MapperContext): any
  fromCesium(cesiumObject: any): EntityDescriptor
  update(cesiumObject: any, descriptor: EntityDescriptor): void
  dispose(cesiumObject: any): void
}

class MapperRegistry {
  register(type: string, mapper: Mapper): void
  get(type: string): Mapper
}

interface StyleSerializer {
  toJSON(style: Record<string, any>): Record<string, any>
  fromJSON(json: Record<string, any>): Record<string, any>
}

class Serializer {
  registerStyleSerializer(type: string, s: StyleSerializer): void
  toJSON(descriptor: EntityDescriptor): string
  fromJSON(json: string): EntityDescriptor
  layerToJSON(record: LayerRecord): string
  layerFromJSON(json: string): LayerRecord
  serializeEvent(payload: EventPayload): string
  deserializeEvent(str: string): EventPayload
}
```

约束：
- 公共字段由 `Serializer` 统一处理，类型样式由各类型 `styleSerializer` 处理。
- 标牌/广告牌内置样式不含自定义 DOM，保证 `toJSON/fromJSON` 闭环。
- `serializeEvent` 按 `module` 分派 snapshot 序列化。
- B 端接收按消息到达顺序串行处理；`batchAdd` 展开为逐个创建但只 emit 一次聚合事件。

### 6.8 一级 Drawer（raw）

```ts
interface RawDrawResult {
  readonly id: string
  readonly type: string
  readonly entity: any      // Cesium Entity 等
  readonly raw: any         // 其他原始对象
  readonly layerId?: undefined
}

class PointDrawer {
  constructor(viewer: Viewer, options?: any)
  draw(params: any): RawDrawResult
}
// LineDrawer / PolygonDrawer / ModelDrawer / LabelDrawer / BillboardDrawer 等同构

interface RawDrawers {
  point: PointDrawer
  line: LineDrawer
  polygon: PolygonDrawer
  model: ModelDrawer
  label: LabelDrawer
  billboard: BillboardDrawer
  // ...其他一级类
}
```

约束：
- 挂在 `map.raw`，对外暴露、业务可调。
- 不绑定图层、不参与管理类查询/清空/级联/显隐、不 emit 管理类事件。
- 返回只读包装，无业务 id 概念。
- 完全游离于图层体系，不提供转换接口。

### 6.9 MouseEventManager

```ts
interface MouseEventPayload {
  position: { x: number; y: number }
  cartesian: any
  screen: { x: number; y: number }
  nativeEvent: MouseEvent
}

interface PickResult extends EntityInfo {
  mouse: { x: number; y: number }
  screen: { x: number; y: number }
  world: any
}

class MouseEventManager {
  leftClick(cb: (e: MouseEventPayload) => void): string
  unLeftClick(token: string): void
  rightClick(cb: (e: MouseEventPayload) => void): string
  unRightClick(token: string): void
  move(cb: (e: MouseEventPayload) => void): string
  unMove(token: string): void
  pick(position: { x: number; y: number }): PickResult[]
}
```

约束：
- `pick` 返回数组，元素与 `entity.get()` 同构并附坐标；隐藏图层实体天然拾取不到；不返回游离 raw 实体。
- 不纳入 `onAny` 默认通道。
- 预留禁用拾取/优先级/穿透扩展点不实现。
- 不承担坐标转换。

### 6.10 地图级 Managers

```ts
class ImageryManager {
  add(options: any): string
  remove(id: string): void
  update(id: string, patch: any): void
  setVisible(id: string, visible: boolean): void
  list(): any[]
  on(event: string, handler: EventHandler): string
  off(token: string): void
}

class TerrainManager {
  set(options: any): void
  get(): any | null
  update(patch: any): void
  on(event: string, handler: EventHandler): string
}

class SkyboxManager { set/get/update/on 同构 }
class LightingManager { set/get/update/on 同构 }

class PostProcessManager {
  add(options: any): string
  remove(id: string): void
  update(id: string, patch: any): void
  list(): any[]
  on(event: string, handler: EventHandler): string
}

class CameraManager {
  setView(options: any): void
  flyTo(options: any): void
  get(): CameraInfo        // 经纬度+角度可序列化描述
  on(event: string, handler: EventHandler): string  // camera:change（可节流）
}

class ClockManager {
  set(options: any): void
  get(): ClockInfo
  start(): void
  pause(): void
  on(event: string, handler: EventHandler): string  // clock:change（可节流）
}

class SceneEventManager {
  on(type: string, cb: (e: any) => void): string
  off(token: string): void
}
```

约束：
- 独立接口，不套实体图层概念。
- `CameraInfo` 用经纬度+角度可序列化描述；`setView`/`flyTo` 接收描述对象内部转 Cesium。
- `camera:change`/`clock:change` 按 `cameraChangeThrottleMs`/`clockChangeThrottleMs` 节流（默认 0）。
- `sceneEvent` 只透传原始事件，不纳入 `onAny`，不强制 snapshot 可序列化。
- 各 Manager 按对象特性裁剪接口，但都要支持操作监听。

### 6.11 Utils

```ts
interface Utils {
  // 纯函数，无状态，多实例共享，不等 ready
  lngLatToCartesian(lng: number, lat: number, height?: number): any
  cartesianToLngLat(cartesian: any): { lng: number; lat: number; height: number }
  // 依赖 Viewer，需 ready 后使用
  screenToWorld(position: { x: number; y: number }): any
  worldToScreen(cartesian: any): { x: number; y: number }
}
```

---

## 7. 类型体系【已确认】

### 7.1 Entity 类型清单
按 Cesium Entity 实际支持的 graphics 全部保留，至少包括：
- 基础高频：`point`、`polyline`、`polygon`、`model`、`label`、`billboard`
- 几何体：`box`、`cylinder`、`ellipse`、`ellipsoid`、`corridor`、`rectangle`、`wall`、`polylineVolume`、`plane`
- 路径/粒子：`path`、`particleSystem`（业务 API 可提供 `particle` 别名映射到 `particleSystem`）
- 聚合：`cluster`（EntityCluster 语义，单独管理）
- 数据源类（独立入口）：`tileset`、`dataSource`

类型标识格式：`entity:{type}`，如 `entity:point`、`entity:particleSystem`。

实现时如发现 Cesium Entity 支持其他 graphics，按同一模式补充 Manager/Mapper/StyleSerializer，不改变架构。

### 7.2 Primitive 类型清单
按 Cesium Primitive 支持的保留，`primitive:model` 暂不保留：
- `point`、`polyline`、`billboard`、`polygon`、`box`、`cylinder`、`ellipse`、`corridor`、`rectangle`、`wall`、`polylineVolume`、`ellipsoid`

类型标识格式：`primitive:{type}`，如 `primitive:point`。

不放进 primitive：`label`（Cesium 无 LabelCollection primitive 等价物，走 Entity）、`particleSystem`、`cluster`、`model`（暂不保留）。

### 7.3 入口形态

```text
map.entity.point(...) / .polyline(...) / .polygon(...) / .model(...)
       .label(...) / .billboard(...) / .box(...) / .cylinder(...)
       .ellipse(...) / .ellipsoid(...) / .corridor(...) / .rectangle(...)
       .wall(...) / .polylineVolume(...) / .plane(...) / .path(...)
       .particleSystem(...) / .particle(...) / .cluster(...)

map.primitive.point(...) / .polyline(...) / .billboard(...)
       .polygon(...) / .box(...) / .cylinder(...) / .ellipse(...)
       .corridor(...) / .rectangle(...) / .wall(...)
       .polylineVolume(...) / .ellipsoid(...)

map.tileset.add(...)
map.dataSource.add(...)
```

`map.entity` 与 `map.primitive` 共享同一个 `EntityRegistry` 的 id 空间与事件体系；`get/update/remove/changeLayer/setSelfVisible` 走 `map.entity` 跨类型路由。

---