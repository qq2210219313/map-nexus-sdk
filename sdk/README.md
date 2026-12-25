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
| `map.tileset` | **3D Tiles 瓦片**（3D Tiles / 倾斜摄影），绑定图层，支持 `add/update/remove/get/list/setSelfVisible/changeLayer`、`ready` / `error` 事件，以及样式、CustomShader、裁剪平面与内容要素拾取 |
| `map.dataSource` | `geojson` / `czml` / `kml` 数据源，绑定图层，支持源配置 `add/update/remove`；生成要素可 `getFeature/listFeatures` 查询、参与 `pick`，并支持单要素显隐/重命名/移除及同步 |
| `map.mouseEvent` | `leftClick` / `rightClick` / `move` 订阅、`pick`（统一返回注册表对象、DataSource 生成要素与 3D Tiles 内容要素） |
| `map.raw` | 一级 Drawer（`point` / `line` / `polyline` / `polygon` / `model` / `label` / `billboard` + 几何体 `box` / `cylinder` / `ellipse` / `ellipsoid` / `corridor` / `rectangle` / `wall` / `polylineVolume` / `plane`），不绑定图层、不进事件/同步 |
| 地图级 | `imagery`（**影像瓦片**）/ `terrain` / `skybox` / `lighting` / `atmosphere` / `fog` / `shadow` / `postProcess` / `camera` / `clock` / `sceneEvent`；影像瓦片 11 种 provider + 12 个 ImageryLayer 显示字段 + 排序；地形 5 种 provider + 场景垂直夸张/depthTest + 高程采样；大气、雾、阴影与 Cesium 原生内置后处理 |
| 同步 | `onChange` 导出可序列化变更、`applyChange(s)` 导入变更、`exportState` / `importState` 全量基线；`batch` 聚合；默认不回环 |
| 事件 | `map.on` / `map.onAny` / 模块 `.on`、`off`、`batch`，事件 payload 一律可序列化 |

### 中文命名

- `map.imagery`：**影像瓦片**（二维 `ImageryLayer` / `ImageryProvider`，例如 `/tiles/{z}/{x}/{y}.png`、WMS、WMTS、XYZ、TMS）。
- `map.tileset`：**3D Tiles 瓦片**（完整的 3D Tiles 数据集，入口通常是 `tileset.json`）。不要简称为“瓦片”，以免和影像瓦片或业务图层混淆。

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

更多交互示例见仓库根目录的 `demo/` 演示工程（在仓库根执行 `npm run dev`）；打包链路用例见 `tests/browser/packaging/`。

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
- `map.primitive.get/update/remove/changeLayer/setSelfVisible/has` 只接受 primitive 类型 id；`map.primitive.has(id)` 仅判断 `primitive:*` 对象，`map.primitive.listByLayer(layerId)` 只返回 primitive 对象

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
| `imagery` / `terrain` / `skybox` / `lighting` / `atmosphere` / `fog` / `shadow` / `postProcess` / `camera` / `clock` / `sceneEvent` | 地图级管理 |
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
- 地图级：`imagery:add/remove/update/moveUp/moveDown/ready/error`、`terrain:change`、`skybox:change`、`lighting:change`、`atmosphere:change`、`fog:change`、`shadow:change`、`postProcess:add/remove/update/change`、`camera:change`、`clock:change`、`tileset:add/remove/update/ready/error`、`primitive:ready/error`（仅 model 加载）、`dataSource:add/remove/update/ready/error/featureUpdate/featureRemove`、`map:importState`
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

- `map.imagery.add({ type: 'url' | 'osm' | 'wms' | 'wmts' | 'arcgis' | 'ion' | 'bing' | 'mapbox' | 'mapboxStyle' | 'tms' | 'singleTile', ... })`、`remove`、`update`、`setVisible`、`list`、`get`、`moveUp`、`moveDown`
  - `wms`：需要 `url`、`layers`，可选 `parameters`
  - `wmts`：需要 `url`、`layer`，可选 `style`、`format`、`tileMatrixSetID`、`tileMatrixLabels`、`dimensions`
  - `arcgis`：需要 `url`，可选 `token`、`layers`、`usePreCachedTilesIfAvailable`、`enablePickFeatures`
  - `ion`：需要正整数 `assetId`，可选 `accessToken`
  - `bing`：需要 `key`，可选 `url`（默认 `https://dev.virtualearth.net`）、`mapStyle`、`culture`、`mapLayer`
  - `mapbox`：需要 `mapId`、`accessToken`，可选 `url`、`format`、`minimumLevel`、`maximumLevel`、`rectangle`、`credit`
  - `mapboxStyle`：需要 `styleId`、`accessToken`，可选 `username`、`url`、`tilesize`、`scaleFactor`、`minimumLevel`、`maximumLevel`、`rectangle`、`credit`
  - `tms`：需要 `url`，可选 `fileExtension`、`flipXY`、`minimumLevel`、`maximumLevel`、`rectangle`、`tileWidth`、`tileHeight`、`credit`
  - `singleTile`：需要 `url`，可选 `rectangle`、`credit`
  - `arcgis` / `ion` / `bing` / `tms` / `singleTile` 通过异步 provider 创建，加载完成/失败通过 `imagery:ready` / `imagery:error` 事件通知
  - 显示参数与 Provider 字段平铺在 `ImageryAddOptions`：`alpha`、`dayAlpha`、`nightAlpha`、`brightness`、`contrast`、`saturation`、`gamma`、`hue`（度，0–360）、`splitDirection`（`left` / `right` / `none`）、`cutoutRectangle`、`colorToAlpha`、`colorToAlphaThreshold`；取值与默认值见 `sdk/src/types/public.ts` 的 `ImageryDisplayOptions`
  - `update` 浅合并：只改 `visible` / 显示参数时原地修改 `ImageryLayer`，不重建 Provider；改 `type` / `url` / `template` 等 Provider 字段时重建并保留已设置的显示参数；传 `undefined` 回落到 Cesium 默认值
  - `moveUp` / `moveDown` 对应 Cesium `ImageryLayerCollection.raise` / `lower`；`list()` 按底层 `imageryLayers` 从下到上的真实渲染顺序返回受管层（`viewerOptions.baseLayer` 与 `getViewer()` 直接加入的层不在列表）
- `await map.terrain.set({ type: 'url' | 'ellipsoid' | 'ion' | 'arcgis' | '3dtiles', ... })`、`get`、`update`
  - `ion`：需要正整数 `assetId`，可选 `accessToken`（会设置全局 `Cesium.Ion.defaultAccessToken`）
  - `arcgis`：需要 `url`，可选 `token`
  - `3dtiles`：`url` 或正整数 `assetId` 二选一（使用 `Cesium3DTilesTerrainProvider`），可选 `accessToken`、`requestVertexNormals`、`requestWaterMask`
  - `url` / `ion` 可选 `requestMetadata`；所有 provider 可选 `requestVertexNormals` / `requestWaterMask`
  - 场景地形字段平铺在 `TerrainSetOptions`：`terrainExaggeration`（默认 1，映射 Cesium 1.148 的 `Scene.verticalExaggeration`）、`terrainExaggerationRelativeHeight`（默认 0，映射 `Scene.verticalExaggerationRelativeHeight`）、`depthTestAgainstTerrain`（默认 false）。`set` 为整体替换（未传字段回落默认值）；`update` 只改这三个字段时不重建 Provider。这里的“地形夸张”实际是 **Scene 级垂直夸张**，会作用于走 Cesium 垂直夸张管线的 Globe、Model、3D Tiles 等对象，不是只缩放地形瓦片
  - `await map.terrain.sampleHeight(position, options?)` / `await map.terrain.sampleHeights(positions, options?)`：返回 `Promise<number | null>` / `Promise<Array<number | null>>`；`options.level` 不传走 `sampleTerrainMostDetailed`，传非负整数走 `sampleTerrain(level)`；`ellipsoid` Provider 直接返回 0；无可用地形数据的点为 `null`；当前 Provider 缺少 availability 且未传 level 时抛出明确错误
```ts
// 影像：11 种 provider；显示参数可直接随 add 传入，update 原地修改
const layerId = map.imagery.add({
  type: 'mapboxStyle',
  styleId: '...',
  accessToken: '...',
  alpha: 0.85,
  brightness: 1.1,
  splitDirection: 'right',
})
map.imagery.update(layerId, { alpha: 0.5 }) // 不重建 Provider
map.imagery.moveUp(layerId)

// 地形：3dtiles 或既有四类 provider；场景字段 / 高程采样
await map.terrain.set({ type: '3dtiles', url: '/terrain/tileset.json', terrainExaggeration: 1.5 })
await map.terrain.update({ depthTestAgainstTerrain: true }) // 不重建 Provider
const height = await map.terrain.sampleHeight([116.39, 39.9])
const heights = await map.terrain.sampleHeights([[116.39, 39.9], { lng: 116.4, lat: 39.91 }])
```

- `map.skybox.set/update({ show?, sources? })`、`get`
- `map.lighting.set/update({ enableLighting?, showGroundAtmosphere?, globeShow? })`、`get`
- `map.atmosphere.set/update({ sky?, ground?, content? })`、`get`
- `map.fog.set/update({ enabled?, renderable?, density?, heightScalar?, heightFalloff?, maxHeight?, visualDensityScalar?, screenSpaceErrorFactor?, minimumBrightness? })`、`get`
- `map.shadow.set/update({ enabled?, darkness?, size?, softShadows?, normalOffset?, fadingEnabled?, maximumDistance? })`、`get`
- `map.postProcess.add({ fragmentShader, uniforms?, textureScale?, sampleMode? })`、`remove`、`update`、`list`；`setBuiltin` / `getBuiltin` 管理 Cesium 原生 FXAA / HBAO / Bloom / HDR
- `map.camera.get()` / `setView(view)` / `flyTo(view)`（坐标为经纬高 + 角度）
- `map.clock.get()` / `set(info)` / `start()` / `pause()`（ISO 时间字符串）
- `map.sceneEvent.on(type, cb)`：支持 `postRender`、`preRender`、`preUpdate`、`postUpdate`、`renderError`、`cameraChanged`、`cameraMoveStart`、`cameraMoveEnd`、`morphStart`、`morphComplete`、`tileLoadProgress`
- `map.tileset.add/update/remove/get/list/setSelfVisible/changeLayer`；`update` 修改 `url` / `tilesetOptions` 时后台重新加载，修改 `tileStyle` / `customShader` / `clippingPlanes` 时原地更新，不重新加载
- `map.dataSource.add/update/remove/get/list/setSelfVisible/changeLayer`、`getFeature/listFeatures`；`update` 修改 `url` / `data` / `options` 时后台重新加载
- `map.dataSource.setFeatureVisible/updateFeature/removeFeature`：单要素操作，触发 `dataSource:featureUpdate` / `dataSource:featureRemove`，可随增量与快照同步；移除要素采用隐藏墓碑，数据源重载后复位

### 大气、雾、阴影与原生内置后处理

这四个入口都只映射 Cesium 场景级状态，**不进入 `onChange` / `exportState`**；`set` / `update` 只改传入字段，未传字段保持当前值。`get` 读取 Cesium 当前有效值并返回纯 JSON 深拷贝，所以通过 `getViewer()` 直接改过的值也能在下一次 `get()` 读回；只有通过 SDK 方法的修改才会触发对应 `change` 事件。

```ts
// 大气：三组分别映射 scene.skyAtmosphere、globe.atmosphere*、scene.atmosphere
map.atmosphere.set({
  sky: { perFragment: true, lightIntensity: 42, hueShift: 0.08 }, // hueShift 为 Cesium 的 0–1 色轮比例，不是角度
  ground: { lightIntensity: 13, saturationShift: 0.02 },
  content: { lightIntensity: 16, dynamicLighting: 'sun' }, // 'none' | 'scene' | 'sun'
})
const atmosphere = map.atmosphere.get()
atmosphere.sky.lightIntensity // 读取天空大气强度；三组键互不混写
// ground 是否显示仍由 map.lighting.showGroundAtmosphere 管理，不在这里重复暴露

// 雾：Cesium 原生大气距离雾；雾色由大气/光照推导，没有单独 fogColor
map.fog.set({ enabled: true, density: 0.001, heightFalloff: 0.55, maxHeight: 60000 })
map.fog.get().density
// density / screenSpaceErrorFactor 同时影响瓦片剔除；visualDensityScalar 只影响画面浓度

// 阴影：仅场景级 scene.shadowMap，不自动改写任何内容对象的阴影模式
map.shadow.set({ enabled: true, darkness: 0.4, size: 2048, softShadows: true, maximumDistance: 8000 })
map.shadow.get().enabled

// 原生内置后处理：与 add/remove/list 的自定义 GLSL stage 分开管理
map.postProcess.setBuiltin({
  hdr: true,
  tonemapper: 'filmic', // 'pbrNeutral' | 'aces' | 'filmic' | 'reinhard' | 'modifiedReinhard'
  exposure: 1.1,
  fxaa: true,
  bloom: { enabled: true, contrast: 128, brightness: -0.25, delta: 1, sigma: 2, stepSize: 5 },
  ambientOcclusion: { enabled: true, intensity: 2.2, directionCount: 4, stepCount: 12 },
})
const builtin = map.postProcess.getBuiltin() // { hdr, tonemapper, exposure, fxaa, bloom, ambientOcclusion }
```

- 大气第一版收天空、地表、内容三组常用项：`show` / `perFragment` / `lightIntensity` / `hueShift` / `saturationShift` / `brightnessShift`，内容组另有 `dynamicLighting`。三套 Rayleigh/Mie 系数等高级散射参数仍通过 `getViewer()` 调整。Viewer 以 `skyAtmosphere:false` 创建时没有 `scene.skyAtmosphere`：`get()` 把天空组呈现为关闭并回显 Cesium 默认值；首次设置 sky 才按需创建，未显式传 `show:true` 时保持关闭。
- `postProcess.setBuiltin` 映射 `scene.postProcessStages` 的固定单例 `fxaa` / `bloom` / `ambientOcclusion`，以及 `tonemapper` / `exposure` 与 `scene.highDynamicRange`。当前上下文不支持 `highDynamicRangeSupported` 时开启 `hdr:true` 会在写入前抛错；`hdr` 未开启时色调映射和曝光不产生实际视觉变化。
- 内置后处理的执行顺序由 Cesium 固定：**HBAO → Bloom → HDR 色调映射 → 自定义 stage（按添加顺序）→ FXAA**。SDK 不提供跨槽位的 `order` / `priority`；`getBuiltin()` 的值不出现在 `list()` 中，`postProcess:change` 只对应内置配置。
- 阴影管理器不会自动让 Entity 几何体或普通 Primitive 参与投影。Cesium 默认下 3D Tiles、Model 默认投射并接收阴影，Globe 默认只接收，Entity 几何体与普通 Primitive 默认不投影；需要逐对象控制时继续使用 `getViewer()`，或在后续增加对象级 `shadows` 样式字段。
- 地形夸张继续用现有 `map.terrain`（见上），不另建 `map.exaggeration` 或 `map.effects` 入口。大气、雾、阴影分别触发 `atmosphere:change`、`fog:change`、`shadow:change`，内置后处理触发 `postProcess:change`；它们会进入 `onAny`，但不会进入 `onChange` / `applyChange` / 快照。

### 3D Tiles 瓦片：样式、CustomShader、裁剪平面、要素拾取

`tileStyle`、`customShader`、`clippingPlanes` 都是纯 JSON，直接随 `add` / `update` 传入，也可以使用专用方法整体替换；传 `null` 清除。它们写入对象的描述模型 `style`，会随 `onChange` / `exportState` / `importState` 同步。视觉配置只发 `tileset:update`，不触发 `tileset:ready`、不重新加载源数据；`url` / `tilesetOptions` 变化触发重载后会自动重新套用当前视觉配置。

```ts
// 样式：Cesium3DTileStyle 声明式 JSON；与 customShader 互斥
const tilesetId = map.tileset.add({
  id: 'buildings',
  url: '/tiles/tileset.json',
  tileStyle: {
    color: {
      conditions: [
        ['${Height} > 40', 'color("orange")'],
        ['true', 'color("deepskyblue")'],
      ],
    },
    show: '${Height} > 0',
  },
})
map.tileset.setStyle(tilesetId, { color: 'color("orange")' })
const style = map.tileset.getStyle(tilesetId) // 纯 JSON；未设置时为 null

// 切换样式与 CustomShader：一次 update 内先清空再设置，避免二者同时存在
map.tileset.update(tilesetId, {
  tileStyle: null,
  customShader: {
    lightingModel: 'unlit',
    uniforms: { u_color: { type: 'vec4', value: [0.1, 0.6, 0.9, 1] } },
    fragmentShaderText: `
      void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) {
        material.diffuse = u_color.rgb;
      }
    `,
  },
})
const shader = map.tileset.getCustomShader(tilesetId) // { uniforms, fragmentShaderText, ... }
map.tileset.setCustomShader(tilesetId, null)

// 裁剪平面：normal/distance 在 3D Tiles 裁剪坐标系中；normal 会自动归一化并同步修正 distance
map.tileset.setClippingPlanes(tilesetId, {
  planes: [{ normal: { x: 0, y: 0, z: -1 }, distance: 40 }],
  unionClippingRegions: true,
  edgeColor: '#00e5ff',
  edgeWidth: 2,
})
const clipping = map.tileset.getClippingPlanes(tilesetId)
map.tileset.setClippingPlanes(tilesetId, null)

// 专用拾取：只返回 3D Tiles 内容要素（属性已转成纯 JSON，不返回 Cesium 对象）
const hits = map.tileset.pick({ x: 400, y: 300 }, { limit: 10, tilesetId })
// hits[0] = { type: 'tileset:feature', id, tilesetId, layerId, featureId, properties, screen, mouse, world }

// 统一拾取：结果类型按 type 区分，3D Tiles 分支为 'tileset:feature'
for (const hit of map.mouseEvent.pick({ x: 400, y: 300 })) {
  if (hit.type === 'tileset:feature') console.log(hit.featureId, hit.properties)
}
```

约束：

- `customShader.mode` 为 `modifyMaterial` / `replaceMaterial`，`lightingModel` 为 `unlit` / `pbr`，`translucencyMode` 为 `inherit` / `opaque` / `translucent`；uniform 使用 `{ type, value }`，不接收 Cesium 对象、函数或纹理 uniform。
- 至少提供一段 GLSL，并包含 `vertexMain` / `fragmentMain`；`tileStyle` 使用 Cesium 1.148 支持的字段集合。
- Cesium 明确说明 `Cesium3DTileStyle` 与 `CustomShader` 同时设置可能导致未定义行为，因此 SDK 在 `add` / `update` / `importState` 中统一拒绝；请先清除其中一个。
- 裁剪平面是 3D Tiles 根节点裁剪坐标系，不是经纬度；`modelMatrix` 为 4×4 列主序数组。CustomShader 仅对使用 `Model` 的内容生效。
- 首版统一整份替换视觉配置，不提供逐帧 uniform 或单平面更新；需要纹理 uniform 等非 JSON 能力时使用 `getViewer()` 原生通道。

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

本包位于 monorepo 的 `sdk/` 目录，也可以从仓库根通过 `npm run <script> --workspace xingshu-sdk` 执行。以下命令在 `sdk/` 目录下执行：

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
