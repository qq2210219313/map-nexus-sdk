# 星枢 Cesium SDK Demo · Method Atlas

独立的 Vite + TypeScript 方法图谱，依赖 workspace 中的 `xingshu-sdk` 与 CodeMirror 6。页面按「分类 → 挂载模块 → 实体类型 → 方法」四级下钻：每个方法都是一份可搜索、可读懂入参、可直接运行的示例，而不是一页堆多个 API 的场景合集。

当前收录 **4 大分类 · 18 个模块 · 17 个实体类型 · 112 个方法条目**（111 个可运行方法示例 + 1 个初始化地图向导）。

首次打开路由地址时默认进入 **初始化地图**（左栏高亮 `createMap.init`、配置向导打开、地图为 0 个业务对象的纯地球）。从点等普通示例切回初始化地图时，会**销毁旧 Viewer 并按当前已生效的初始化配置重建一张新的纯地球**，不会复用旧场景或残留示例对象。

## 初始化地图（「地图核心」首个入口）

目录第一项是 **「地图核心」**（原「初始化地图」与「地图核心」已合并为同一个分类），下含 `createMap` 与 `map` 两个模块。第一个入口 `createMap.init` 点击后进入向导式配置：

- **全部参数都有展示**：`createMap` 的 5 个入口参数拆成 56 个末级字段（基础 3 + `MapConfig` 5 + `Cesium.Viewer` 48）。每一行都展示字段路径、中文名、TypeScript 类型、默认行为、详细说明与必要的风险提示。
- **傻瓜式配置**：提供「当前演示 / 常用官方工具 / 性能优先 / 离线纯色地球」4 个预设，一键带入后仍可逐项微调。40 个字段提供开关、下拉、输入框和实时校验；其余 14 个高级字段标为「代码接入」（13 个需传类实例 / DOM / 渲染上下文，`requestRenderMode` 则因当前 Demo 依赖连续渲染），同样逐项列出并说明如何接入，不会假装能序列化。
- **实时生成代码**：右侧代码实验室按当前草稿即时生成可复制的 `createMap({ ... })` 代码。这个视图下代码只读，避免手改内容与左侧配置不一致。
- **配置页不卡顿**：只有地图页签才运行 Cesium 的默认渲染循环；配置 / 表单页签覆盖地图时会暂停循环（`useDefaultRenderLoop=false`），切回地图立即恢复。避免不透明配置页背后的 WebGL 持续满帧重绘。
- **校验与安全重建**：非法值会在原字段下方提示并禁用应用按钮，不会销毁正在运行的地图。点击「应用并重新初始化」后先销毁旧 Viewer 再按新配置创建；若新配置在创建 Viewer 时失败（例如 `fullscreenElement` 指向不存在的元素），会自动恢复上一次可用配置，并在 RUN OUTPUT 说明原因。
- **纯地球初始化结果**：应用成功后自动回到「地图」页签，新 Viewer 有且仅有默认示例主图层，业务对象数为 0；相机拉到 18000 km 的全球视角，底图保持正常亮度并先用海蓝色球体兜底，底图瓦片加载完成前也不会出现黑屏。需要示例内容时再点任意内容方法即可。
- **自定义预设**：改动任意字段后状态变为「有未应用修改」，点击「还原」会回到推荐预设；地图重建成功后才显示「配置已生效」。
- **初始化后的功能清单**：向导末尾列出 `map.layer`、`map.entity`、`map.primitive`、`map.tileset`、`map.dataSource`、`map.raw`、相机、时钟、影像、地形、后处理、事件与同步等 19 项能力。

向导只负责创建地图时传入的参数；初始化后动态调整 `MapConfig` 可继续使用「地图核心 → map.setConfig」示例。需要复制到业务工程时，向导生成的代码同时包含 `createMap` 与 `Cesium` 的 import，可直接使用。

## 默认地图地址：public/config.js

[public/config.js](public/config.js) 是 Demo 所有默认地图数据源的唯一入口，由 `index.html` 在 Demo 模块之前加载，构建时原样复制到 `dist/config.js`：

| 字段 | 用途 |
|---|---|
| `tile` | 所有 `createMap` 的默认底图。`type` 支持 `tms`（目录 + tilemapresource.xml，默认随 SDK 的离线 NaturalEarthII 世界底图）与 `url`（XYZ / URL 模板，支持 `minimumLevel` / `maximumLevel` / `subdomains`）。 |
| `elevation` | 所有 `createMap` 的默认高程，字段与 SDK `TerrainSetOptions` 一致；默认 `ellipsoid`（不联网），可改 `url` / `arcgis` / `ion` 并在 `url` 等字段填服务地址。 |
| `sampleTiles.primary` / `sampleTiles.alternate` | 影像方法与表单示例的两套默认瓦片，完整复用 SDK `ImageryAddOptions`。 |
| `tilesetUrl` / `modelUrl` / `skyboxBaseUrl` | 3D Tiles、模型与天空盒示例的默认资源地址。 |

`src/map-config.ts` 读取并校验 `window.DEMO_CONFIG`，再把 `tile` 构造成默认 `baseLayer`、把 `elevation` 应用到 `map.terrain`。初始化向导、失败回滚后的恢复、之后每次重新初始化都走同一个 `createDemoMap()`，不会绕过配置。`map.imagery.*`、`map.tileset.*`、`map.skybox.*` 和模型示例的代码、说明与示例入参也从这里取值，因此改完 `config.js` 后刷新页面，所有默认地址同步生效。

## 四级目录

```text
地图核心                              L1 分类（固定第一项，含 createMap 与 map）
├─ createMap                          L2 入口模块
│  └─ createMap.init                 默认打开（地图 / 初始化 两个视图）
└─ map                               L2 门面模块（事件、同步、快照、配置）

地图内容                              L1 分类
└─ map.entity                        L2 挂在 map 上的模块
   └─ map.entity.point               L3 实体类型命名空间
      ├─ map.entity.point.add        L4 方法示例
      ├─ map.entity.point.update
      ├─ map.entity.point.get
      ├─ map.entity.point.has
      ├─ map.entity.point.listByLayer
      ├─ map.entity.point.setSelfVisible
      ├─ map.entity.point.changeLayer
      └─ map.entity.point.remove
```

扁平模块不需要实体类型分组，方法直接作为第三级。例如：

```text
地图内容 → map.layer → map.layer.add
地图内容 → map.layer → map.layer.remove
场景与渲染 → map.imagery → map.imagery.update
```

`map.entity.point.add` 对应的真实 SDK 调用是 `map.entity.point(options)`；四级的 `.add` 方法名表示「创建」这个操作。`map.entity.point.update` 等则与 SDK 方法同名。每个方法叶子的 `data-method-id` 就是完整路径本身。

18 个模块：

| 分类 | 模块 |
|---|---|
| 地图核心 | `createMap`（`createMap.init` 向导，56 个初始化字段） · `map` |
| 地图内容 | `map.entity` · `map.layer` · `map.primitive` · `map.tileset` · `map.dataSource` |
| 场景与渲染 | `map.camera` · `map.clock` · `map.imagery` · `map.terrain` · `map.skybox` · `map.lighting` · `map.postProcess` · `map.sceneEvent` |
| 交互与底层 | `map.mouseEvent` · `map.raw` · `map.utils` |

## 方法详情怎么读

选择普通方法后，左侧目录、中间视图和右侧代码实验室同步更新。中间栏顶部有 **「地图 / 表单」** 两个切换按钮；选中 `createMap.init` 时，「表单」会替换为 **「初始化」**，打开上面的配置向导。

- **地图**：不显示地图下方的文档面板，让 Cesium 画布铺满中间栏；标题、方法路径、对象数、图层数、方法序号和拾取结果以浮层形式显示在地图上。
- **表单**：展示当前方法的「示例入参」和「入参结构表」，相当于把方法档案改成可切换的独立视图，不再占用地图高度。

表单视图包含：

- **示例入参 JSON**：与当前示例代码匹配的入参样例，带行号和简单 JSON 语法着色，右上角可复制 JSON。例如 `map.entity.point.add` 的样例同时包含 `options.position`、`PointStyle` 全 8 个字段、`layerId`、`selfVisible` 与 `meta`。
- **签名与返回值**：参数名、实际调用方式、返回值类型与含义。
- **覆盖场景**：只展示场景数量。`map.entity.point.add` 有 9 个场景，包括最小创建、完整 `PointStyle`、两种 `position` 写法、`layerId` / `selfVisible` / `meta`、三种高度参考、距离缩放、距离显隐、深度测试穿透。
- **入参结构表**：每个字段的名字、TypeScript 类型、必填 / 可选、默认行为与说明；`options.style.scaleByDistance` 这类嵌套字段会缩进展示。`map.entity.point.add` 共 15 条入参记录，完整覆盖 `PointCreateOptions` 与 `PointStyle` 的 8 个字段。
- **可运行代码**：仍在右侧 CodeMirror 6 编辑器中，可修改、还原、复制、`Ctrl + Enter` 执行；RUN OUTPUT 输出示例的 `log()`。切换地图 / 表单不会重置地图场景或代码。

目录顶部可搜索任意方法路径、字段名、类型或场景文字，例如 `pixelSize`、`map.layer.add`、`heightReference`；`Enter` 跳转首个结果，`Esc` 清空。非输入状态按 `/` 聚焦搜索框。

### 点示例：map.entity.point.add

切换到 `map.entity.point.add` 时会自动运行：

- 36 枚轨道信标、3 层能量光环、12 根放射光刺、中心光柱和 4 组参数对照点；
- `PointStyle` 8 个字段（`pixelSize` / `color` / `outlineColor` / `outlineWidth` / `heightReference` / `disableDepthTestDistance` / `scaleByDistance` / `distanceDisplayCondition`）全部写在运行代码里；
- `position` 同时示范数组和对象；`layerId`、`selfVisible`、`meta` 全部有示例；
- 叠加自定义 GLSL 后处理：径向色散、扫描线、暗角；舞台使用深色轨道、能量环与青紫金配色。

## 示例清单

下表只列模块与数量 / 代表方法，完整 112 条可在页面目录或 `demo/src/atlas/index.ts` 的 `DEMO_METHODS` 中查看。

| 模块 | 方法数 | 覆盖 |
|---|---:|---|
| `createMap` | 1 | `createMap.init`：4 个预设、56 个字段逐项展示、实时校验、代码同步、安全重建与失败回滚 |
| `map.entity` | 24 | 17 个实体类型各自的 `add`；`point` 另有 `update` / `get` / `has` / `listByLayer` / `setSelfVisible` / `changeLayer` / `remove` |
| `map.layer` | 18 | `add` / `get` / `list` / `getMain` / `setMain` / `getEntities` / `remove` / `clear` / `setVisible` / `rename` / `setClustering` / `moveUp` / `moveDown` / `setMeta` / `setMetaKey` / `deleteMetaKey` / `getClustering` / `moveEntity` |
| `map.primitive` | 8 | `point` / `box` / `cylinder` / `polygon` / `polyline` / `get` / `update` / `remove` |
| `map.tileset` | 4 | `add` / `get` / `update` / `remove` |
| `map.dataSource` | 6 | `add` / `listFeatures` / `updateFeature` / `setFeatureVisible` / `removeFeature` / `update` |
| `map.camera` | 3 | `get` / `setView` / `flyTo` |
| `map.clock` | 4 | `get` / `set` / `start` / `pause` |
| `map.imagery` | 6 | `add` / `get` / `list` / `update` / `setVisible` / `remove` |
| `map.terrain` | 3 | `get` / `set` / `update` |
| `map.skybox` | 3 | `get` / `set` / `update` |
| `map.lighting` | 2 | `get` / `set` |
| `map.postProcess` | 5 | `add` / `get` / `list` / `update` / `remove` |
| `map.sceneEvent` | 2 | `on` / `off` |
| `map.mouseEvent` | 6 | `leftClick` / `rightClick` / `move` / `pick` / `unLeftClick` / `off` |
| `map.raw` | 5 | `point` / `polyline` / `polygon` / `box` / `label` |
| `map.utils` | 4 | `lngLatToCartesian` / `cartesianToLngLat` / `worldToScreen` / `screenToWorld` |
| `map` | 8 | `on` / `off` / `onChange` / `offChange` / `exportState` / `importState` / `getConfig` / `setConfig` |

> 入参表的「全部」指该示例所展示、且 SDK 当前版本实际接受的字段全集；不可组合或不被某条管线支持的字段会在说明里明确标出。例如 `primitive.polyline` 不支持 `depthFailMaterial` / `zIndex`，`primitive.point` 不消费 `heightReference` / `scaleByDistance` / `distanceDisplayCondition`，对应的 primitive 入参表不会把这些 entity 能力误列为可用。

## 启动

```bash
# 仓库根目录执行
pnpm install
pnpm build:sdk   # 首次需要生成 SDK 产物与 sdk/cesium-static
pnpm dev         # http://127.0.0.1:5173/
```

开发模式下 Vite 将 `xingshu-sdk` alias 到 `../sdk/src/index.ts`，修改 SDK 源码会直接热更新。生产构建与部署走 SDK 的包产物：

```bash
pnpm build:demo  # 生成 demo/dist（含 cesium-static 和 public 示例资源）
pnpm preview     # http://127.0.0.1:4173/
```

如果环境里没有全局 `pnpm`，可用仓库自带的脚本：

```bash
node scripts/workspace.mjs build:demo
node demo/scripts/smoke.mjs
node demo/scripts/check-init.mjs
```

## 代码执行环境

编辑器内代码通过 `AsyncFunction` 在受控参数作用域中执行，注入以下变量：

| 变量 | 说明 |
|---|---|
| `map` | 当前 `CesiumMap` 实例 |
| `ORIGIN` | 无业务含义的示例原点 `{ lng: 0, lat: 0 }` |
| `at(dx, dy, height = 0)` | 返回 `[ORIGIN.lng + dx, ORIGIN.lat + dy, height]`，`dx / dy` 单位为度 |
| `COLORS` | 示例调色板 |
| `ICON_IMAGE` | 内置星标 SVG 图标 data URL |
| `SPARK_IMAGE` | 粒子系统使用的柔光点 SVG 图标 data URL |
| `MODEL_URI` | 本地模型地址 `/models/signal-beacon.gltf` |
| `sleep(ms)` | 异步等待 |
| `log(...args)` | 写入右下角 RUN OUTPUT |
| `targetView(lng, lat, height?, pitch?)` | 计算目标点居中的相机视角，可直接传给 `map.camera.setView` |
| `onCleanup(fn)` | 注册清理函数；下一次执行、切换方法或重置场景前自动调用。用于释放鼠标监听、事件 token、临时后处理 stage、原生 Entity 等 |
| `waitEvent(event, predicate?, timeout?)` | 等待事件总线上的一个事件；示例用于 `tileset:ready` 和 `dataSource:ready`，内部同样注册 `onCleanup` 释放监听与计时器 |

每次执行前会自动：

- 调用上一轮通过 `onCleanup` 注册的清理函数；
- 移除所有对象（Entity / Primitive / Tileset / DataSource）；
- 移除额外图层，恢复示例主图层及其显隐与聚合；
- 清空地图级 PostProcess stage；
- 恢复相机到默认视角、时钟到初始状态。

地图级配置（影像 / 地形 / 天空盒 / 光照）不在内容快照内，对应示例会保存执行前状态，并在 `onCleanup` 中恢复。

> 注意：代码执行使用 `new Function` 类能力，仅用于本地 Demo 演示，不要将本页面直接暴露给不可信用户输入。

## 示例资源

- [public/config.js](public/config.js)：所有默认地图地址的唯一配置入口（底图瓦片、高程、示例影像瓦片、3D Tiles、模型、天空盒）。
- `public/sample-tileset`：来自 CesiumGS/cesium 的示例 3D Tiles，用于 tileset 方法示例，来源与许可见该目录下 `SOURCE.md`。
- `public/models/signal-beacon.gltf` + `signal-beacon.bin`：由 `scripts/generate-model.mjs` 程序化生成的低模“信号信标”，不依赖第三方素材。
- `public/imagery/a|b/12/{x}/{y}.png`：由 `scripts/generate-imagery.mjs` 程序化生成的本地影像瓦片（a / b 两套配色），用于 imagery 方法示例。

## 冒烟测试

```bash
node scripts/workspace.mjs build:demo
node demo/scripts/smoke.mjs
```

`scripts/smoke.mjs` 会启动本地静态服务，用系统 Chrome / Edge 打开 Demo，验证：

- CodeMirror 编辑器已挂载且可编辑；
- 目录是 4 大分类 / 18 个模块 / 17 个实体类型 / 112 个方法条目，「地图核心」合并了初始化向导与 `map` 门面并固定排在第一，「内容对象」已改名为「地图内容」；首次打开默认路径为 `createMap.init`，默认展示初始化配置，地图为 0 个业务对象、1 个默认主图层的纯地球；
- 从初始化地图切到 `map.entity.point.add` 后，地图内容、entity 与 point 自动展开，point 下恰好 8 个四级方法，活动叶子为 `map.entity.point.add`；
- `point.add` 展示 15 条入参、9 个场景，代码含 PointStyle 全 8 字段，场景对象数 > 30；
- 切到点示例后舞台铺满中间内容区域（高度 > 650px）；点击「表单」后展示示例入参 JSON（可解析，包含 `position` / PointStyle 全字段 / `layerId` / `selfVisible` / `meta`）与 15 条入参结构表；再点「地图」后画布恢复全尺寸；
- 通过真实点击验证 `map.layer` → `map.layer.add`（扁平模块三级）与 `map.scene → map.camera` → `map.camera.get`（四级）两条导航路径；
- 搜索 `scaleByDistance` 能索引入参，回车跳到首个结果 `map.entity.point.add`；
- 编辑代码、执行、错误捕获、还原后再次执行都正常；
- 逐一执行除 `createMap.init` 外的 111 个方法示例，全部返回成功。只想跑关键路径时可设置 `SMOKE_RUN_ALL=0`；初始化向导由独立的 `check-init.mjs` 验收；
- 三元素经纬高数组的选点图标、地图选点回填与 `Esc` 取消；
- 最终截图写入 `demo/artifacts/demo.png`，表单视图截图写入 `demo/artifacts/demo-form.png`。
- 重新打开路由后再次断言默认回到初始化地图；选点测试前切到点示例，最后通过真实菜单点击从点示例切回初始化地图，验证旧 Viewer 已销毁、新 Viewer 已创建、业务对象数为 0 且 RUN OUTPUT 记录了销毁 / 重建。

`scripts/check-init.mjs` 的专项验收覆盖：

- 目录顺序、默认展开、56 张参数卡 / 48 个 Viewer 选项 / 14 个代码接入字段，以及每张卡都有说明、类型与默认值；
- 首次打开默认进入 `createMap.init` 的配置视图且是 0 对象纯地球；从点示例切换到初始化地图会自动销毁旧 Viewer 并用已生效配置重建，不再复用旧场景；
- 底图 provider 地址与默认地形取自 `config.js`；影像示例代码也引用 `config.js` 的 `sampleTiles.primary`；
- 进入初始化配置页后 Cesium 默认渲染循环为暂停，应用成功回到地图页后恢复；
- 只读代码无法被真实键盘输入修改；预设只改草稿不立即重建地图；
- 非法 `clientId` 在原位报错并禁用应用，当前地图不被销毁；
- 修改 `clientId` 与 `config.maxLayers` 后应用，旧地图销毁、新地图就绪、运行时配置与生成代码同步；自动切换到地图页时业务对象数为 0、只有主图层、相机位于全球视角、底图亮度正常且兜底色足够明亮，随后仍可继续运行 `map.entity.point.add`；
- 用不存在的 `fullscreenElement` 触发 Viewer 创建失败，验证草稿保留、已应用配置不变、上一张可用地图自动恢复；
- 「离线纯色地球」预设关闭底图、星空与大气层但仍保留可交互的 Globe 和可运行的示例。

## 目录速查

- `src/atlas/types.ts`：方法、入参、场景与四级节点的类型；
- `src/map-config.ts`：校验 `window.DEMO_CONFIG`，构建默认底图图层，并通过 `createDemoMap()` 为每次初始化注入瓦片与高程；
- `public/config.js`：可直接编辑的底图瓦片 / 高程 / 示例资源地址配置；
- `src/atlas/map-init.ts`：初始化地图的 56 个参数元数据、4 个预设、校验、`CreateMapOptions` 构建、代码生成与能力清单；
- `src/atlas/core.ts`：参数构造函数、舞台底板、标签助手、霓虹后处理模板；
- `src/atlas/point.ts`：`map.entity.point.*` 的 8 个示例与完整入参文档；
- `src/atlas/entity.ts`：另外 16 个实体类型的 `add` 示例与样式字段表；
- `src/atlas/layer.ts`：18 个图层方法；
- `src/atlas/content-extra.ts`：primitive / tileset / dataSource；
- `src/atlas/scene.ts`：相机、时钟、影像、地形、天空盒、光照、后处理、场景事件；
- `src/atlas/input-core.ts`：鼠标事件、raw、utils 与 CesiumMap 门面；
- `src/atlas/index.ts`：汇总目录、编号、校验 id 唯一并导出运行时数据；
- `src/atlas/samples.ts`：表单视图的示例入参 JSON（重点方法精确样例 + 其余方法按入参文档生成）；
- `src/main.ts`：四级目录、搜索、地图 / 表单 / 初始化切换、向导渲染与安全重建、示例入参查看器、代码执行与地图拾取；
- `src/style.css`：深色方法图谱布局与响应式规则。
- `scripts/check-init.mjs`：初始化向导的浏览器专项验收（config.js 生效、渲染循环暂停 / 恢复、纯地球结果、展示完整性、预设、校验、重建、回滚、极简预设）。
