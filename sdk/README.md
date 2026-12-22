# 星枢 Cesium SDK

面向业务场景的 Cesium 封装 SDK：业务只通过 `Map` 门面操作图层、实体、拾取、地图级能力，以及可序列化的场景变更消息。Cesium 版本固定为 **1.148.1**。

- 运行时：浏览器（需支持 WebGL）
- 语言：TypeScript（严格模式，随包提供 `.d.ts`）
- 产物：工程化 ESM/CJS 入口 + 自包含入口（内联 Cesium）+ 独立 script 包
- 当前版本：`0.1.0`

---

## 一、能力概览

| 模块 | 能力 |
|---|---|
| `map.layer` | 图层增删、主图层、显隐、重命名、`meta`、排序（仅列表顺序）、清空、级联删除、跨图层移动、聚合（EntityCluster） |
| `map.entity` | `point` / `polyline` / `polygon` / `billboard` / `label` / `model` / `box` / `cylinder` / `ellipse` / `ellipsoid` / `corridor` / `rectangle` / `wall` / `polylineVolume` / `plane` / `path` / `particleSystem`（`particle` 为别名） |
| `map.primitive` | `point` / `polyline` / `billboard` / `label` / `model` / `polygon` / `box` / `cylinder` / `ellipse` / `ellipsoid` / `corridor` / `rectangle` / `wall` / `polylineVolume` / `plane` / `path` / `particleSystem`（`particle` 为别名），已与 entity 的原生 Cesium 图形类型对齐 |
| `map.tileset` | 3D Tiles / 倾斜摄影，绑定图层，支持 `add/update/remove/get/list/setSelfVisible/changeLayer` 与 `ready` / `error` 事件 |
| `map.dataSource` | `geojson` / `czml` / `kml` 数据源，绑定图层，支持源配置 `add/update/remove`；生成要素可 `getFeature/listFeatures` 查询、参与 `pick`，并支持单要素显隐/重命名/移除及同步 |
| `map.mouseEvent` | `leftClick` / `rightClick` / `move` 订阅、`pick`（返回注册表对象与 DataSource 生成要素） |
| `map.raw` | 一级 Drawer（`point` / `line` / `polyline` / `polygon` / `model` / `label` / `billboard` + 几何体 `box` / `cylinder` / `ellipse` / `ellipsoid` / `corridor` / `rectangle` / `wall` / `polylineVolume` / `plane`），不绑定图层、不进事件/同步 |
| 地图级 | `imagery` / `terrain` / `skybox` / `lighting` / `postProcess` / `camera` / `clock` / `sceneEvent` |
| 同步 | `onChange` 导出可序列化变更、`applyChange(s)` 导入变更、`exportState` / `importState` 全量基线；`batch` 聚合；默认不回环 |
| 事件 | `map.on` / `map.onAny` / 模块 `.on`、`off`、`batch`，事件 payload 一律可序列化 |

### 明确未包含（v0.1.0）

- 鼠标交互式绘制生命周期、高亮/选中状态管理
- 图层渲染顺序/透明度/锁定/互斥/置顶置底、图层统计、批量隐藏
- React / Vue 适配层
- `dataSource` 中加载出来的要素通过只读视图查询和拾取（`type: 'dataSource:feature'`），不逐个进入 EntityRegistry；支持更新显隐/名称、移除单个要素并随 `onChange`/`exportState` 同步（按要素索引），数据源重新加载后要素会重新生成、修改状态复位
- `path`、`particleSystem`、模型 glTF 动画只在本地显示，**不进入 `onChange` / `exportState` 同步**（由确认决策定义）

---

## 二、安装与引入

### 1. 工程化项目（npm 安装，默认入口）

默认入口把 `cesium` 作为依赖外部引用，和项目自身的 Cesium 共用一份实例：

```bash
npm install xingshu-sdk
```

```ts
import { createMap } from 'xingshu-sdk'
import 'xingshu-sdk/widgets.css'

const map = await createMap({
  container: 'cesiumContainer',
  clientId: 'client-A',          // 协作场景中两端应不同，用于自动生成不冲突的 id
  cesiumBaseUrl: '/cesium-static/', // 静态资源 URL；不传则尝试自动推断
  viewerOptions: {},             // 透传 Cesium.Viewer 选项
  config: {},                    // 可选配置，见下文
})
```

`cesium-static/` 必须由业务站点提供（Webpack/Vite 请复制到静态目录，例如 `/cesium-static/`）。
**注意：JS 内联不等于静态资源零配置**，Workers/Assets/Widgets 仍需要作为文件被 HTTP 服务访问。

### 2. 自包含入口（Cesium 打进 ESM/CJS 产物）

```ts
import { createMap } from 'xingshu-sdk/all'
```

该入口已内联 Cesium JS，业务无需单独安装/构建 Cesium，但 `cesium-static/` 静态资源与 CSS 仍按上一节处理。

### 3. 独立 script 包（无需构建）

复制 `dist/index.iife.js` 与 `cesium-static/` 到项目（保持 `dist/` 与 `cesium-static/` 同级时自动推断有效）：

```html
<link rel="stylesheet" href="./cesium-static/Widgets/widgets.css" />
<script src="./dist/index.iife.js"></script>
<script>
  const map = await CesiumSdk.createMap({ container: 'cesiumContainer' })
</script>
```

全局变量名：`CesiumSdk`。

### 静态资源地址解析优先级

1. `createMap` / `createViewer` 的 `cesiumBaseUrl`
2. 全局 `setCesiumBaseUrl(url)`
3. 自动推断（script 标签用 `document.currentScript.src`，ESM 用 `import.meta.url`）
4. 以上都失败则抛出带说明的错误

包根的 `cesium-static/` 内包含 `Workers/`、`Assets/`、`ThirdParty/`、`Widgets/`、Cesium `LICENSE.md` 和 `manifest.json`。Cesium 为 Apache-2.0 许可，分发时请保留许可证文件。

### 默认只显示地图画布（隐藏 Cesium 内置 UI）

`createMap()` / `createViewer()` 默认关闭全部 Cesium 官方控件：动画、时间线、底图选择、搜索、主页、场景模式、导航帮助、全屏、信息框、选中指示器均不显示；Cesium ion Logo、数据署名及其弹层也不会出现在 DOM 中，地图容器内只保留画布和必要的包裹节点。空工具条、空版权栏在创建后即被移除，销毁 Viewer 时会自动还原以保证 Cesium 正常释放资源。

需要某个内置能力时，通过 `viewerOptions` 显式开启（未开启的保持隐藏）：

```ts
await createMap({
  container: 'cesiumContainer',
  viewerOptions: {
    homeButton: true,             // 恢复主页按钮
    geocoder: true,               // 恢复搜索框
    animation: true,              // 恢复动画控件
    timeline: true,               // 恢复时间线
    creditContainer: 'credits',   // 把版权信息（Cesium ion Logo / 数据署名）展示到指定容器
    // creditViewport: 'credits-popup', // 可选：署名弹层的容器；不传时按 Cesium 默认位置渲染
  },
})
```

> 默认隐藏版权信息不代表可以忽略署名义务，请按 Cesium 与数据提供方的许可要求在业务页面合适位置保留署名。

---

## 三、快速开始

```ts
import { createMap } from 'xingshu-sdk'

const map = await createMap({ container: 'cesiumContainer', clientId: 'A' })

// 图层
const layerId = map.layer.add({ name: '业务图层' })
const mainLayerId = map.layer.getMain()

// 实体
map.entity.point({
  id: 'p1',
  layerId,
  position: [116.39, 39.9, 0],
  style: { pixelSize: 12, color: '#ff0000' },
})

map.entity.polyline({
  id: 'l1',
  layerId,
  positions: [
    [116.35, 39.9, 0],
    [116.45, 39.9, 0],
  ],
  style: { width: 3, color: '#00ff00' },
})

map.entity.label({
  id: 't1',
  position: [116.39, 39.91, 0],
  style: { text: '星枢', font: '14px sans-serif', fillColor: '#ffffff' },
})

// 相机（注意：相机不进内容同步，需要同步时业务单独传 CameraInfo）
map.camera.setView({ lng: 116.39, lat: 39.9, height: 500000, heading: 0, pitch: -90, roll: 0 })

// 鼠标拾取
map.mouseEvent.leftClick((event) => {
  const picks = map.mouseEvent.pick(event.screen)
  console.log(picks.map((item) => item.id))
})

// 销毁
// map.destroy()
```

更多交互示例见仓库根目录的 `demo/` 演示工程（在仓库根执行 `pnpm dev`）；打包链路用例见 `tests/browser/packaging/`。

---

## 四、核心约定

### 坐标与样式

- 坐标统一为 `{ lng, lat, height? }`（经纬度，度；高度，米），数组写法 `[lng, lat, height?]` 也接受；内部归一化为 `{ lng, lat, height }`
- 颜色使用 CSS 颜色字符串（`#rrggbb`、`#rrggbbaa`、`rgba(...)` 等）
- `style`、`meta` 必须是纯 JSON 值：不允许函数、Cesium 对象、DOM、`Date`、`Map`/`Set`、循环引用、`NaN`/`Infinity`
- 未知样式字段会直接报类型错误，避免拼写错误静默失效
- 角度类样式（`rotation`、`orientation` 的 heading/pitch/roll）单位为**度**

### 图层与显隐

- 新建实体未传 `layerId` 或传空值 → 当前主图层
- `layerId` 不存在 → `console.warn` 并回退主图层
- 最终可见性：`layer.visible && descriptor.selfVisible`，二者互不改写
- 图层至少保留一个；主图层不可直接删除；删除非主图层会级联删除其中所有对象并逐个触发 `remove`
- `moveUp/moveDown` 只影响 `layer.list()` 顺序，不影响渲染顺序
- 每个 `LayerRecord` 字段：`id`、`name`、`description`、`visible`、`meta`、`order`

### id 与查询

- 对象 id 在实例内全局唯一、跨类型不可重复；删除后可复用
- 自动生成 id 形如 `${clientId}-entity-1` / `${clientId}-layer-1`，协作两端应传入不同 `clientId`
- 所有 `get` / `toDescriptor` / `getMeta` 返回克隆值，修改返回值不会影响内部状态；变更必须走 API
- `map.entity.get(id)` 是跨类型查询入口（可查 entity/primitive/tileset/dataSource）
- `map.primitive.get/update/remove` 只接受 primitive 类型 id

### update 语义

`update(id, patch)` 允许的字段：`style`、`position`、`positions`、`samples`、`meta`：

- `style` 为**整体替换**（不是浅合并）
- `position` / `positions` / `samples` 按类型替换
- `meta: undefined` 清除 meta
- 不允许通过 `update` 改 `id`、`type`、`layerId`、`selfVisible`（分别使用 `changeLayer`、`setSelfVisible`）

### 错误与生命周期

- 重复 id、非法参数、未知字段、不存在对象：**抛出 Error**
- 远端 `applyChange` 遇到目标不存在：`console.warn` 并跳过（幂等容错）
- `createMap()` resolve 后所有内容操作均为同步；`map.ready()` 保留为兼容接口（立即 resolve）
- `map.destroy()` 清理事件、监听器、实体和 Viewer；销毁后调用任何方法（除 `isDestroyed`、重复 `destroy` 打日志）抛出“地图实例已销毁”错误
- 监听器抛错不会中断其他监听器和其他操作

---

## 五、API 速览

### CesiumMap

| 成员 | 说明 |
|---|---|
| `layer` / `entity` / `primitive` / `tileset` / `dataSource` | 内容管理入口 |
| `mouseEvent` / `raw` / `utils` | 交互、一级 Drawer、坐标工具 |
| `imagery` / `terrain` / `skybox` / `lighting` / `postProcess` / `camera` / `clock` / `sceneEvent` | 地图级管理 |
| `getViewer()` | 逃生通道，返回原生 `Cesium.Viewer`；直接操作不纳入框架管理 |
| `ready()` / `isDestroyed()` / `destroy()` | 生命周期 |
| `getConfig()` / `setConfig(patch)` | 实例配置读取/更新 |
| `on()` / `off()` / `onAny()` / `offAny()` / `batch(fn)` | 事件 |
| `onChange()` / `offChange()` / `applyChange()` / `applyChanges()` | 场景变更同步 |
| `exportState()` / `importState()` | 全量快照导出/导入 |

配置项：`maxEntitiesPerLayer`（默认 100000）、`maxLayers`（默认 100）、`visibilitySwitchThresholdMs`（默认 0）、`cameraChangeThrottleMs`（默认 0）、`clockChangeThrottleMs`（默认 0）。

### LayerManager

`add`、`remove`、`setMain`、`getMain`、`get`、`list`、`setVisible`、`hide`、`show`、`rename`、`clear`、`moveUp`、`moveDown`、`getEntities`、`getMeta`、`setMeta`、`setMetaKey`、`deleteMetaKey`、`moveEntity`、`setClustering`、`getClustering`、`on`、`off`

图层聚合使用 Cesium `EntityCluster` 语义（对象为点、图标、标牌时生效）：

```ts
map.layer.setClustering(layerId, {
  enabled: true,
  pixelRange: 40,
  minimumClusterSize: 2,
  clusterBillboards: true,
  clusterLabels: true,
  clusterPoints: true,
})
map.layer.getClustering(layerId)
```

默认配置：`enabled: false`、`pixelRange: 20`、`minimumClusterSize: 2`、三种对象聚合均开启、`show: true`。聚合配置通过 `layer:clusteringChange` 事件同步，并包含在 `exportState` 快照中。

### EntityRegistry

创建：`point`、`polyline`、`polygon`、`billboard`、`label`、`model`、`box`、`cylinder`、`ellipse`、`ellipsoid`、`corridor`、`rectangle`、`wall`、`polylineVolume`、`plane`、`path`、`particleSystem`（`particle` 别名）

通用：`get`、`update`、`remove`、`changeLayer`、`setSelfVisible`、`listByLayer`、`toDescriptor`、`fromDescriptor`、`has`、`on`、`off`

本地粒子回调：`setParticleUpdateCallback(id, callback | undefined)`（不参与同步）

> `path` 使用 `samples: [{ time: ISO 字符串, position }]`（时间严格递增），由 `map.clock` 驱动显示；`path` / `particleSystem` 不参与同步。
>
> `path.style.interpolation` 支持 `{ type: 'linear' | 'lagrange' | 'hermite', degree?: number }`；`particleSystem` 本地支持 `bursts`、`minimumMass`/`maximumMass`、`minimumImageSize`/`maximumImageSize`、`sizeInMeters` 等配置。
>
> `particleSystem` 还支持顶层本地回调 `updateCallback: (particle, dt) => void`（创建时传入）以及 `map.entity.setParticleUpdateCallback(id, callback | undefined)`。回调不进入 descriptor、`onChange`、`exportState`，重新导入快照后需要业务重新设置。

按类型安全访问（`entity` 与 `primitive` 通用）：

```ts
const point = map.entity.get(id, 'entity:point')
point?.style.pixelSize // number | undefined

map.entity.update(id, 'entity:point', { style: { pixelSize: 12 } })
map.primitive.update(id, 'primitive:box', { style: { dimensions: { length: 1, width: 2, height: 3 } } })
```

可用类型：`EntityType`、`PrimitiveType`、`EntityStyleMap`、`TypedEntityInfo<T>`；不传 `type` 的旧调用保持返回宽泛 `EntityInfo`。

### Primitive 说明

- 类型与 `entity` 对齐：新增 `label`、`model`、`plane`、`path`、`particleSystem`（`particle` 为别名），其中 `label` 使用 `LabelCollection`、`plane` 使用 `PlaneGeometry`、`model` 使用原生 `Cesium.Model.fromGltfAsync`
- `model` 为异步加载：创建同步返回 id，加载成功触发 `primitive:ready`、失败触发 `primitive:error`（payload 含 `id`、`type`、`message`）；`update` 会按新的样式/位置重新加载
- `path` / `particleSystem` 与 entity 版本一致，仅本地显示，不进入同步与 `exportState`；`primitive.particleSystem` 同样支持创建参数 `updateCallback` 与 `map.primitive.setParticleUpdateCallback`
- `label` / `model` / `plane` 参与同步与快照；`primitive:path` 仍由 Cesium Entity PathGraphics 承载，`primitive:particleSystem` 为原生 `ParticleSystem`
- 几何体支持填充与描边（`outline`）：`polygon`、`box`、`cylinder`、`ellipse`、`ellipsoid`、`corridor`、`rectangle`、`wall`、`polylineVolume`
- 新增 `plane` 同样支持填充与描边；`label` 使用 `outlineColor` / `outlineWidth` 控制文字描边
- 描边宽度 `outlineWidth` 暂不生效，由 Cesium 默认线宽渲染
- 贴地：
  - `polyline`：`style.clampToGround = true`
  - `polygon` / `ellipse` / `corridor` / `rectangle`：`style.heightReference = 'clampToGround'`
  - `billboard` / `label`：支持 `none` / `clampToGround` / `relativeToGround`（需要 collection 绑定 scene，已自动传入）
  - 贴地几何体不支持 `outline`；`relativeToGround` 不支持
  - `point`、`box`、`cylinder`、`ellipsoid`、`wall`、`polylineVolume` 不支持贴地
- 仍不支持 `fill: false` 的纯描边模式；需要更完整效果时使用对应的 `entity` 类型

### 事件名

- 内容模块：`layer`、`entity`、`primitive`、`tileset`、`dataSource`
- 内容动作：`add`、`remove`、`update`、`layerChange`、`selfVisibleChange`、`batchAdd`、`batchRemove`
- 图层动作：`add`、`remove`、`rename`、`visibilityChange`、`mainChange`、`clear`、`moveUp`、`moveDown`、`metaChange`、`clusteringChange`、`batchAdd`、`batchRemove`
- 地图级：`imagery:add/remove/update/ready/error`、`terrain:change`、`skybox:change`、`lighting:change`、`postProcess:add/remove/update`、`camera:change`、`clock:change`、`tileset:add/remove/update/ready/error`、`primitive:ready/error`（仅 model 加载）、`dataSource:add/remove/update/ready/error/featureUpdate/featureRemove`、`map:importState`
- `onAny` 不接收 `sceneEvent`、`mouseEvent`；`raw` 不触发管理事件
- `sceneEvent`、`mouseEvent` 使用各自 Manager 的 `on/off`，不进入 `onAny` 和同步

### 拾取

```ts
const picks = map.mouseEvent.pick({ x, y })
// PickResult = EntityInfo + { screen, mouse, world }
```

- 返回数组（`drillPick`），元素与 `entity.get(id)` 同构并带 `layerId`、坐标
- 隐藏图层、自身隐藏的对象不返回；`raw` 和 `getViewer()` 创建的对象不返回
- DataSource 中加载生成的要素会以 `type: 'dataSource:feature'` 返回，附带 `dataSourceId`、`name`、`featureIndex`，其 `id` 为 Cesium 要素 id；相同 id 的注册表对象与要素通过结果类型区分

```ts
// 按数据源/要素 id 查询（只读）
map.dataSource.listFeatures('my-geojson-source')
map.dataSource.getFeature('my-geojson-source', featureId)

// 单要素操作（进入 onChange/exportState 同步）
map.dataSource.setFeatureVisible('my-geojson-source', featureId, false)
map.dataSource.updateFeature('my-geojson-source', featureId, { name: '新名称', selfVisible: true })
map.dataSource.removeFeature('my-geojson-source', featureId)
```

数据源对象的源配置更新会同步到远端；更新后要素会重新生成，旧的要素 id 不保证继续存在。

### 鼠标

`leftClick(cb)` / `unLeftClick(token)`、`rightClick` / `unRightClick`、`move` / `unMove`、`off(token)`

回调 payload：`{ screen, lngLat?, cartesian?, nativeEvent? }`。

### raw 一级类

`map.raw.point/line/polyline/polygon/model/label/billboard/box/cylinder/ellipse/ellipsoid/corridor/rectangle/wall/polylineVolume/plane(options)` 返回：

```ts
{ id, type, entity, raw, layerId?: undefined }
```

其中 `entity` / `raw` 是原生 Cesium Entity；不绑定图层、不进入注册表与事件、不参与 `exportState`。面向二三级封装或高级用法。

### 地图级管理器（摘要）

- `map.imagery.add({ type: 'url' | 'osm' | 'wms' | 'wmts' | 'arcgis' | 'ion', ... })`、`remove`、`update`、`setVisible`、`list`、`get`
  - `wms`：需要 `url`、`layers`，可选 `parameters`
  - `wmts`：需要 `url`、`layer`，可选 `style`、`format`、`tileMatrixSetID`、`tileMatrixLabels`、`dimensions`
  - `arcgis`：需要 `url`，可选 `token`、`layers`、`usePreCachedTilesIfAvailable`、`enablePickFeatures`
  - `ion`：需要正整数 `assetId`，可选 `accessToken`
  - `arcgis` / `ion` 为异步 provider，加载完成/失败通过 `imagery:ready` / `imagery:error` 事件通知
- `await map.terrain.set({ type: 'url' | 'ellipsoid' | 'ion' | 'arcgis', ... })`、`get`、`update`
  - `ion`：需要正整数 `assetId`，可选 `accessToken`（会设置全局 `Cesium.Ion.defaultAccessToken`）
  - `arcgis`：需要 `url`，可选 `token`
- `map.skybox.set/update({ show?, sources? })`、`get`
- `map.lighting.set/update({ enableLighting?, showGroundAtmosphere?, globeShow? })`、`get`
- `map.postProcess.add({ fragmentShader, uniforms?, textureScale?, sampleMode? })`、`remove`、`update`、`list`
- `map.camera.get()` / `setView(view)` / `flyTo(view)`（坐标为经纬高 + 角度）
- `map.clock.get()` / `set(info)` / `start()` / `pause()`（ISO 时间字符串）
- `map.sceneEvent.on(type, cb)`：支持 `postRender`、`preRender`、`preUpdate`、`postUpdate`、`renderError`、`cameraChanged`、`cameraMoveStart`、`cameraMoveEnd`、`morphStart`、`morphComplete`、`tileLoadProgress`
- `map.tileset.add/update/remove/get/list/setSelfVisible/changeLayer`；`update` 修改 `url` / `tilesetOptions` 时后台重新加载
- `map.dataSource.add/update/remove/get/list/setSelfVisible/changeLayer`、`getFeature/listFeatures`；`update` 修改 `url` / `data` / `options` 时后台重新加载
- `map.dataSource.setFeatureVisible/updateFeature/removeFeature`：单要素操作，触发 `dataSource:featureUpdate` / `dataSource:featureRemove`，可随增量与快照同步；移除要素采用隐藏墓碑，数据源重载后复位

---

## 六、场景同步协议

SDK 只负责**导出变更数据**和**导入变更数据**；网络传输、断线重连、冲突处理由业务实现。

### 推荐流程

```ts
// A 端：启动后先给一份基线
const baseline = mapA.exportState()
sendToB(baseline)

// A 端：之后订阅增量
mapA.onChange((message) => {
  sendToB(message) // message 可 JSON.stringify
})

// B 端：初始化或加入时应用基线
mapB.importState(baseline)

// B 端：收到增量
mapB.applyChange(message) // 默认不会再次触发 B 的 onChange
```

### 消息结构

```ts
interface ChangeMessage {
  schemaVersion: 1
  source: string          // 来源实例 clientId
  module: 'layer' | 'entity' | 'primitive' | 'tileset' | 'dataSource'
  action: string
  id?: string
  type?: string
  snapshot?: unknown      // 可序列化描述
  items?: EventPayload[]  // 聚合批量消息
  timestamp: number
}
```

### 批量与聚合

- 在 `map.batch(() => { ... })` 内连续的同模块、同动作 `add`/`remove` 会合并成一条 `batchAdd` / `batchRemove`（`items` 数组），其他动作按原顺序逐条发出
- `onChange` 只收到聚合后的事件；`applyChange` 处理 `batchAdd` / `batchRemove` 时会展开逐项应用，但 B 端对外仍只发一次聚合事件
- 聚合不会丢失顺序：连续 add 与 remove 会按发生顺序分别成组

### 远端应用规则

- 默认 `applyChange(message)` 不回环进入 `onChange`；需要转发时传 `{ echo: true }`（消息 `source` 会变为本端 `clientId`）
- 图层聚合配置通过 `layer:clusteringChange` 同步，并包含在 `exportState` 快照的每个图层项中
- DataSource 要素的显隐/重命名/移除状态通过 `dataSource:featureUpdate` / `dataSource:featureRemove` 按 `sourceId + featureIndex` 同步，并包含在 `exportState().dataSourceFeatures` 中
- `importState` 是**全量替换**，不触发 `onChange`，只发一条 `map:importState`
- 导入时先完整校验版本、图层、类型、样式、图层引用和对象数量上限；校验失败不会破坏当前地图
- 相机、时钟**不进内容同步**；相机同步由业务取 `mapA.camera.get()` 后交给 `mapB.camera.setView(...)` 单独处理
- 对 `path`/`particleSystem` 的本地操作不会出现在 `onChange`，`exportState` 也会过滤掉它们（`entity.isTypeSyncable` 标记为 false）
- 自动生成 id 带 `clientId` 前缀；两端同时编辑时请确保 `clientId` 不同

---

## 七、构建产物

`npm run build` 生成：

| 产物 | 说明 |
|---|---|
| `dist/index.mjs` / `dist/index.cjs` | 默认入口，Cesium 外部引用 |
| `dist/index.all.mjs` / `dist/index.all.cjs` | 自包含入口，Cesium JS 已内联 |
| `dist/index.iife.js` | 独立脚本包，全局变量 `CesiumSdk`（内联 Cesium，已压缩） |
| `dist/index.d.ts` / `.d.cts` | TypeScript 类型声明 |
| `cesium-static/` | Cesium 静态资源 + `LICENSE.md` + `manifest.json` |

> 说明：独立脚本产物是 IIFE（不是严格意义的 UMD/CJS 包装）；`require` 使用默认入口的 `dist/index.cjs`。原始设计中的 UMD 说法已按实际实现调整。

---

## 八、开发与测试

本包位于 monorepo 的 `sdk/` 目录，也可以从仓库根通过 `pnpm --filter xingshu-sdk <script>` 执行。以下命令在 `sdk/` 目录下执行：

```bash
npm run typecheck       # TypeScript 严格检查
npm run test            # Vitest 单元测试（EventBus/Config/JSON 等）
npm run build           # 构建全部产物并复制静态资源
npm run verify          # 校验产物/静态资源/导出一致性
npm run smoke:packaging # 浏览器验证 iife + ESM 两种引入方式能出地球
npm run smoke:core      # 浏览器验证核心功能（图层/实体/拾取/同步/销毁等）
npm run test:all        # 一次跑完以上全部
npm run benchmark       # 可选：5000 混合实体 + 真实地形/3D Tiles 基准（无头 Chrome / SwiftShader）
npm run benchmark:real  # 要求真实地形与 3D Tiles 内容加载成功，否则失败
```

浏览器验收使用系统 Chrome/Edge（可通过 `CHROME_PATH` 指定），依赖 `playwright-core`。无头环境下使用 SwiftShader 软件渲染。

设计决策与相对原设计文档的调整见 [docs/DECISIONS.md](../docs/DECISIONS.md)，原始设计文档位于 `docs/design/`。
