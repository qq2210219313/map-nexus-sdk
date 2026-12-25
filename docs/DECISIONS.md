# 实现决策与偏差记录（2026-12-18）

本文记录在原始设计文档基础上，实现前与需求方确认的决策，以及实现过程中为落地而做的调整。

## 1. 已确认需求决策

1. **初始化可异步**：接受 `await createMap()`，移除“同步 new Map + ready 前入队/双状态”的 PendingQueue 方案。
2. **打包双形态**：
   - 工程化项目 npm 安装；
   - 同时提供内联 Cesium 的独立 SDK 包，供页面直接引入。
3. **同步仅做“导出/导入数据”**：SDK 提供订阅与导入 API，不处理网络传输、断线重连、冲突合并。
4. **同步范围**：
   - 进同步：图层、静态实体、primitive、tileset、dataSource 的源配置；
   - 不进同步：相机、时钟（相机同步由业务单独用 `camera.get()/setView()` 处理）、path、particleSystem、模型 glTF 动画（只做本地显示）、raw/getViewer 对象。
5. **批量**：同一 `map.batch` 内连续 add/remove 聚合为 `batchAdd/batchRemove`，`onChange` 只收到聚合消息。
6. **导入默认不回环**：`applyChange` 默认不触发本端 `onChange`，需要转发时显式 `{ echo: true }`。
7. **基线**：增加 `exportState()` / `importState()`，推荐 B 端先应用 A 端基线再接收增量；`importState` 不进入 `onChange`。

## 2. 相对原始设计文档的实现调整

| 原始设计 | 实际实现 | 原因 |
|---|---|---|
| `new Map(options)` 同步构造 + PendingQueue | `await createMap(options)`，返回后同步操作 | 已确认接受异步初始化，避免 ready 前双状态与队列边界问题 |
| 门面类名 `Map` | `CesiumMap` | 避免与 JS 内置 `Map` 冲突 |
| `createViewer` 保留 deprecated | 仍导出并标注 deprecated，仅用于 M0 打包验证 | 兼容打包链路验收 |
| `LayerManager.getMeta` 返回引用 | 返回深拷贝 | 防止业务直接改内部状态绕过事件与同步 |
| `update(id, patch)` 语义未细化 | 允许 `style/position/positions/samples/meta`；`style` 整体替换；禁止改 id/type/layerId/selfVisible | 保证描述模型始终是唯一可序列化真相 |
| 事件 payload 可序列化仅约定 | `meta`、`style`、坐标、采样全部在入口做 JSON 校验与深拷贝 | 运行时保证 `JSON.stringify` 不丢字段、不携带运行时对象 |
| 同步基于示例代码 | 正式协议：`onChange/offChange/applyChange/applyChanges/exportState/importState`、版本号、`source`、批量消息 | 形成可交付接口 |
| 同步经 `onAny` 过滤 | 独立的 `onChange` 订阅通道，内部监听内容模块 | 避免与业务 UI 事件耦合 |
| 原始 UMD | ESM + CJS + IIFE（独立 script） | tsup/esbuild 无真正 UMD 输出；`require` 使用真实 CJS 产物 |
| `cesium-static` 在包根与 `dist/` 说法冲突 | 统一放包根 `cesium-static/` | 与包布局、自动推断一致 |
| 自动生成 id 仅实例内唯一 | 带 `clientId` 前缀 | 为两端同步时不冲突提供基础 |
| 实体描述仅 position/positions | `path` 增加 `samples` 字段（仅本地） | 轨迹需要时间采样；不进入同步 |
| `entity:cluster` | 实现为图层级 `LayerManager.setClustering/getClustering`，映射到每图层 `CustomDataSource.clustering`（EntityCluster）；配置随 `layer:clusteringChange` 与快照同步 | EntityCluster 是 DataSource 级配置，图层与数据源一对一，按图层配置最贴合运行时模型；不新增实体类型与实例 id |
| 所有 `entity` 类型都可同步 | `path` / `particleSystem` 的 `sync=false`；`exportState` 过滤，`onChange` 过滤 | 已确认只做本地显示 |

## 3. 实现细节与限制

- **图层数据源异步注册**：Cesium `DataSourceCollection.add` 通过微任务加入集合，`LayerManager` 记录了 pending promise，并对同一 tick 内“新增后立即删除”的情况做兜底移除；`createMap` resolve 前会等待默认图层数据源就绪。
- **默认纯净地图 UI**：`createMap()` / `createViewer()` 默认关闭 Cesium 全部内置控件，并将版权信息容器与署名弹层放入未挂载到文档的节点，同时移除 Cesium 自动创建的空工具条/版权栏，使地图容器内只保留画布与必要包裹节点；需要时通过 `viewerOptions`（如 `homeButton: true`、`creditContainer: 'credits'`）显式恢复。被移除的空容器在 `destroy()` 前自动还原，保证 Cesium 原生销毁流程正常释放资源。
- **实体移动**：复用同一个 `Cesium.Entity` 在图层 `CustomDataSource` 之间迁移，不销毁重建。
- **Primitive**：几何体支持填充与描边（OutlineGeometry 与填充合并到同一 Primitive 的 geometryInstances，`outlineWidth` 暂不生效）；`polyline` 支持 `clampToGround`（GroundPolylinePrimitive），`polygon`/`ellipse`/`corridor`/`rectangle` 支持 `heightReference: 'clampToGround'`（GroundPrimitive）；贴地几何体不支持描边；其余几何体与 point 不支持贴地；`polyline` 非贴地使用 `PolylineCollection`，其材质为 `Material`。
- **Tileset**：`add` 同步返回 id，加载完成/失败通过 `tileset:ready` / `tileset:error` 事件通知；图层显隐作用于 `tileset.show`。
- **DataSource**：`add` 同步返回 id，加载完成通过 `dataSource:ready` / `dataSource:error` 通知；只管理数据源对象，不逐个注册其生成的 Entity。
- **DataSource 更新与要素管理（后续补充）**：`TilesetManager.update` / `DataSourceManager.update` 支持修改源配置并后台重新加载；DataSource 生成要素可通过 `getFeature/listFeatures` 读取，`mouseEvent.pick` 会返回 `type: 'dataSource:feature'` 的只读结果，但不进入 EntityRegistry。单要素支持显隐/重命名/移除（`featureUpdate` / `featureRemove`），按 `sourceId + featureIndex` 随增量同步并进入 `exportState().dataSourceFeatures`；移除采用隐藏墓碑保持索引稳定，数据源重新加载后要素会重新生成并复位。
- **地图级 provider（后续补充）**：影像支持 `url`/`osm`/`wms`/`wmts`/`arcgis`/`ion`（`arcgis`/`ion` 通过 `ImageryLayer.fromProviderAsync` 异步加载，触发 `imagery:ready`/`imagery:error`）；地形支持 `url`/`ellipsoid`/`ion`/`arcgis`；`sceneEvent` 扩展了 preUpdate/postUpdate/cameraMoveStart/cameraMoveEnd/morphStart/morphComplete；其他自定义 provider 仍可通过 `getViewer()` 自行设置。
- **类型安全访问（后续补充）**：`EntityInfo<TStyle>` / `EntityUpdatePatch<TStyle>` 支持 style 泛型；`entity.get(id, type)`、`entity.toDescriptor(id, type)`、`entity.update(id, type, patch)` 与对应 `primitive` 方法通过 `EntityStyleMap` 收窄 style 类型，旧的无 type 参数调用保持兼容。
- **raw**：创建到 `viewer.entities`，不进入注册表、图层、事件、快照；`pick` 通过注册表过滤。
- **事件**：`onAny` 不接收 `sceneEvent` / `mouseEvent`；`raw` 不触发管理事件。批量聚合在事件总线内部完成，局部错误通过 `try/catch` 隔离并用 `console.error` 记录。
- **本地动态对象（后续补充）**：`path` 支持 `linear`/`lagrange`/`hermite` 插值；`particleSystem` 支持 `bursts`、质量范围、图片尺寸范围和 `sizeInMeters`；`particleSystem` 可通过创建参数 `updateCallback` 或 `setParticleUpdateCallback` 使用本地粒子回调，回调不进入 descriptor/同步/快照；这些对象仍不进入同步。
- **Primitive 原生类型补齐（后续补充）**：`map.primitive` 增加 `label`、`model`、`plane`、`path`、`particleSystem`（`particle` 别名），与 `entity` 的原生 Cesium 图形类型对齐。`label` 走 `LabelCollection`，`plane` 走 `PlaneGeometry`/`PlaneOutlineGeometry`（按 Cesium `PlaneGeometryUpdater` 的局部矩阵处理尺寸与法线），`model` 走 `Model.fromGltfAsync`（创建同步返回 id，`primitive:ready`/`primitive:error` 通知加载结果，更新时重新加载）；`path` 复用 Entity PathGraphics，`particleSystem` 复用原生 ParticleSystem 与本地更新回调。`label`/`model`/`plane` 参与同步与快照，`path`/`particleSystem` 仍不参与。
- **图层显隐性能**：Registry 维护每个图层的非 Entity 运行时索引，图层的 `setVisible` 不再线性遍历该层全部 Entity（Entity 显隐由 `CustomDataSource.show` 承担）。
- **销毁**：`destroy()` 后调用任何操作会抛 `Error('地图实例已销毁，无法继续操作')`；重复 `destroy()` 仅 `console.error` 并返回。
- **Tileset/DataSource 导入**：`importState` 会先完整校验描述符（含类型样式值），再清空并重建；异步加载在后台进行，加载结果通过 ready/error 事件通知，不阻塞 `importState`。
- **测试**：Vitest 单元测试覆盖 EventBus/Config/JSON；Playwright + 系统 Chrome 完成打包链路与核心功能浏览器验收（图层、实体、primitive、tileset、dataSource、path/particleSystem、拾取、双向同步、销毁等）。

## 4. 已知边界/可选后续

- 自定义/异步 provider 仍通过 `getViewer()` 直接设置；内置入口覆盖常用影像与地形 provider。
- DataSource/KML/CZML 的 `options` 需为可序列化 JSON，函数类回调不支持。
- **真实数据基准**：benchmark 使用 CesiumGS/cesium 的示例 3D Tiles（5 个 b3dm，本地夹具）与 ArcGIS WorldElevation3D 在线地形；`benchmark:real` 要求两者加载成功，普通 `benchmark` 在无网络时回退椭球并记录原因。

## 5. 工作区结构（2026-12-18）

为隔离 SDK 包与演示工程，仓库改为 npm workspaces（2026-12-24 由 pnpm workspace 迁移）：

```text
nexus/
├─ sdk/        # 可发布 npm 包（源码、测试、构建脚本、产物）
├─ demo/       # 独立 Vite 演示工程，依赖 workspace 的 xingshu-sdk
├─ docs/       # 决策文档与原始设计文档（docs/design）
├─ scripts/    # 工作区任务编排
├─ package.json / package-lock.json
└─ README.md
```

- SDK 的 `files` 仅包含 `dist`、`cesium-static`、`README.md`，测试、脚本、demo 不进入 npm 包。
- Demo 开发模式 alias 到 `sdk/src` 以便热更新；构建模式使用 `sdk/dist` 产物，验证真实打包结果。
- Cesium 静态资源只在 `sdk/cesium-static` 存放一份：Demo dev 通过 Vite 中间件读取，build 时复制到 `demo/dist/cesium-static`。
- 原 `examples/basic.html` 由 `demo/` 取代；打包链路验证页移入 `sdk/tests/browser/packaging/`。
- 根目录脚本通过 npm workspaces 编排：`npm run dev` / `npm run build` / `npm run test:all` 等。

## 6. 初始化地图向导（2026-12-21）

- **位置**：Demo 目录第一项「初始化地图」固定在「内容对象」之前，入口为 `createMap.init`；默认展开，点「还原」只恢复推荐草稿，不直接重建地图。
- **参数全集**：把 `createMap` 的 5 个入口参数拆成 56 个末级字段：`container` / `clientId` / `cesiumBaseUrl` 3 项、`MapConfig` 5 项、`Cesium.Viewer.ConstructorOptions` 48 项（Cesium 1.148.1）。`map-init.ts` 用 `Exclude<keyof ViewerConfig, ...> extends never` 做编译期覆盖检查，Cesium 升级新增选项时类型检查会报错。
- **可配置边界**：40 个可序列化字段提供可视化控件，覆盖 `clientId`、全部 5 个 `MapConfig` 字段和 34 个 Viewer 简单字段；`container` 与 `cesiumBaseUrl` 由 Demo 舞台固定托管、只读展示。14 个高级字段标为「代码接入」：13 个必须传类实例 / DOM / 渲染上下文（`clockViewModel`、`terrainProvider`、`contextOptions`、`creditContainer`、`dataSources` 等），另 1 个 `requestRenderMode` 会让依赖连续渲染的当前 Demo 停帧。它们逐项展示类型、用途和默认值，不伪造 JSON 配置。
- **预设**：当前演示、常用官方工具、性能优先、离线纯色地球。预设只修改草稿，不自动销毁地图；用户显式点击「应用并重新初始化」才生效。
- **安全重建**：校验失败原地提示并禁用应用，不碰当前地图。进入重建后先销毁旧 Viewer 再按新配置创建；若新 Viewer 创建失败，用上一次已应用配置恢复并保留失败草稿，错误同时写入状态栏与 RUN OUTPUT。
- **视图**：初始化模式拥有独立的「初始化」页签；配置视图下地图 DOM 仍保持挂载与尺寸（仅视觉隐藏），确保能在同一容器中重新创建 Viewer。开启官方控件时通过 Demo CSS 将其放到舞台标题 / 底部统计之外的可点击区域。
- **验收**：`demo/scripts/smoke.mjs` 更新为 5 分类 / 18 模块 / 112 条目并跳过向导本身的全量代码执行；新增 `demo/scripts/check-init.mjs` 覆盖展示完整性、只读代码、预设、校验、重建、回滚、极简预设，接入 `npm run check:init` 与 `npm run test:demo` / `npm run test:all`。

## 7. 初始化体验修复与默认数据源（2026-12-22）

- **配置页卡顿**：根因是配置 / 表单页覆盖地图后，Cesium 默认渲染循环仍在不可见的 WebGL 画布里连续满帧重绘。`main.ts` 新增 `syncViewerRenderLoop()`：仅 `viewMode === 'map'` 时开启默认循环，配置与表单页签暂停；用户主动设置 `useDefaultRenderLoop: false` 时不会被强制恢复。
- **初始化后黑屏**：重建后相机原本仍是 12 km 近景，示例底板又被暗化，空地图只剩近乎黑色的星球。现在应用成功自动回到地图页并切到 105°E / 30°N、18000 km 的全球俯视（`INIT_GLOBE_VIEW`）；纯地球视图不再压暗影像，并用 `#1c5f91` 的 Globe.baseColor 作为瓦片加载期间的兜底。新 Viewer 仅有默认主图层，业务对象数为 0，不绘制任何点或示例底板。
- **默认地址集中到 public/config.js**：新增 `window.DEMO_CONFIG`，包含 `tile`（默认底图，支持 `tms` / `url`，默认随 SDK 的离线 NaturalEarthII TMS）、`elevation`（与 SDK `TerrainSetOptions` 同形，默认 `ellipsoid`）、`sampleTiles.primary/alternate`（影像示例）、`tilesetUrl`、`modelUrl`、`skyboxBaseUrl`。`index.html` 在 Demo 模块前加载该文件，构建时原样复制到 `dist/config.js`。
- **统一注入**：新增 `src/map-config.ts` 的 `createDemoMap()`：未显式关闭底图时用 `config.js > tile` 创建 `Cesium.ImageryLayer` 作为 `viewerOptions.baseLayer`；未传自定义地形时通过 `map.terrain.set(config.js > elevation)` 应用默认高程。初始创建、初始化向导重建、失败回滚后的恢复都通过这个函数，影像 / tileset / 模型 / 天空盒示例的代码与示例入参也读取同一份配置。Demo 增加直接依赖 `cesium@1.148.1`（与 SDK 同版本，npm 去重到同一包）。
- **验收**：`check-init.mjs` 增加 `config.js` 生效、配置页渲染循环暂停、应用后恢复地图页 / 纯地球 0 对象 / 全球相机 / 底图亮度 / 兜底颜色断言，并截图 `demo/artifacts/init-pure-globe.png`。

## 8. 默认进入初始化地图与切换重建（2026-12-22）

- **默认路由**：`demo/src/atlas/index.ts` 的 `DEFAULT_METHOD_ID` 改为 `createMap.init`。首次打开 `/` 时左栏展开并高亮初始化地图，中栏默认显示初始化配置视图，地图使用 `INIT_GLOBE_VIEW` 的纯地球开场（0 个业务对象、1 个默认主图层），不再默认运行点示例。
- **切换到初始化地图**：`selectMethod('createMap.init')` 若发现上一个活动方法不是 `createMap.init`，先切到配置视图（保持 `#map` 挂载且有尺寸），再调用 `switchToInitDemo()` → `rebuildMap(initApplied)`：调用上一轮示例注册的 cleanup、销毁旧 Viewer、通过 `createDemoMap()` 按**已生效配置**重新创建纯地球。未应用的草稿修改保留但不自动生效；重建日志同时写入 RUN OUTPUT。若已在初始化地图内切「地图 / 初始化」页签或点击当前入口，不重复重建。
- **API 稳定性**：重建窗口内 `window.demo.getState()` 不再调用已销毁 map 的图层 API，新增 `mapAlive` 并安全返回对象数 / 图层数 0，方便测试与调试轮询；重建结束后恢复真实值。
- **验收**：`smoke.mjs` 改为首次打开断言默认 `createMap.init` / `config` / 0 对象，随后切到点示例再测表单与 111 个方法；最后通过真实菜单点击从点示例切回初始化地图，断言旧 Viewer 已销毁、新 Viewer 已创建、0 对象、1 图层并检查重建日志。`check-init.mjs` 补充默认入口与点 → 初始化地图的销毁重建检查。

## 9. 分类合并与命名调整（2026-12-22）

- **地图核心合并**：把原末尾的「地图核心」与首个「初始化地图」合并成第一项「地图核心」，下含 `createMap`（`createMap.init` 初始化向导）与 `map`（CesiumMap 门面）两个模块。分类顺序变为 4 个：地图核心 → 地图内容 → 场景与渲染 → 交互与底层。`DEFAULT_METHOD_ID` 仍是 `createMap.init`。
- **内容对象改名**：`content` 分类标题从「内容对象」改为「地图内容」（id 仍为 `content`，不改目录 DOM 选择器）。
- **同步调整**：`main.ts` 去掉旧的 `init` 分类图标与 `init` / `init:createMap` 的硬编码展开，改由默认方法自身的 `categoryId` / `moduleId` 展开；`index.html` 的静态分类占位文案与 RUN OUTPUT 提示同步改名。`smoke.mjs` / `check-init.mjs` 改为断言 4 大分类、首项地图核心含 `core:createMap` 与 `core:map`、`createMap.init` 仍为入口、内容分类标题为地图内容。

## 10. 影像与地形封装扩展（2026-12-23）

- **影像 Provider**：从 6 种扩到 11 种，新增 `bing` / `mapbox` / `mapboxStyle` / `tms` / `singleTile`。继续只接收纯 JSON 选项；ellipsoid、tilingScheme、tileDiscardPolicy 等非 JSON 对象与自定义 Provider 仍通过 `viewerOptions` / `getViewer()` 注入。
- **影像显示参数**：把 `ImageryLayer` 的显示属性平铺进 `ImageryAddOptions`：`alpha`、`dayAlpha`、`nightAlpha`、`brightness`、`contrast`、`saturation`、`gamma`、`hue`、`splitDirection`、`cutoutRectangle`、`colorToAlpha`、`colorToAlphaThreshold`。不新增嵌套 `style`，避免与 WMTS 的 `style` 冲突；`hue` 按 SDK 的角度约定使用度（0–360），内部 `Math.toRadians` 写入 `layer.hue`；其余数值按 Cesium 语义。
- **影像 update**：浅合并后按字段分类。patch 只含 `visible` / 显示参数时原地修改现有 `ImageryLayer`（不重建、不发 ready/error）；含 Provider 字段时重建 layer 并重新套用全部显示参数与 `visible`；`undefined` 清除字段并回落到 Cesium 默认值。`get()` 仍只回显显式设置过的字段。
- **影像排序**：新增 `moveUp` / `moveDown`（对应 `imageryLayers.raise/lower`）与 `imagery:moveUp` / `imagery:moveDown` 事件；`imagery.list()` 改为按 Viewer `imageryLayers` 从下到上的真实渲染顺序返回受管层，`viewerOptions.baseLayer` 与通过 `getViewer()` 直接加入的层不在列表。
- **地形 Provider**：新增 `3dtiles`（`url` 或正整数 `assetId` 二选一，分别走 `Cesium3DTilesTerrainProvider.fromUrl` / `fromIonAssetId`），`url` / `ion` 增加 `requestMetadata`。地形夸张字段沿用方案命名：`TerrainSetOptions` 增加 `terrainExaggeration`、`terrainExaggerationRelativeHeight`、`depthTestAgainstTerrain` 三个平铺字段；前两者内部映射到 Cesium 1.148 的 `Scene.verticalExaggeration` / `Scene.verticalExaggerationRelativeHeight`（该版本已改为场景级 API，不再使用旧的 Globe 地形夸张字段名）。
- **地形 set / update**：`set` 为整体替换，未传的场景字段回落 Cesium 默认值（1 / 0 / false）；改成只含场景字段的 `update` 不重建 Provider，含 Provider 字段才 `set(merged)`。
- **高程采样**：新增 `sampleHeight(position, options?)` / `sampleHeights(positions, options?)`，复用 `PositionInput`；不传 `options.level` 走 `sampleTerrainMostDetailed`，传非负整数走 `sampleTerrain(level)`；`ellipsoid` Provider 直接返回 0；无数据点为 `null`；缺少 `availability` 且未传 level 时抛出明确错误；采样不修改入参坐标与 `terrain.get()` 快照。
- **边界**：影像 / 地形仍是地图级 Manager，不进入 `LayerManager` / `EntityRegistry` 与 `onChange` / `exportState`；不新增自定义 Provider 工厂与 GetFeatureInfo 结果 API。
- **中文命名**：用户可见模块名统一为 `map.imagery` → **影像瓦片**、`map.tileset` → **3D Tiles 瓦片**；英文 API、模块 id 与类名保持不变。文档中不再把 `map.tileset` 简称为“瓦片”，避免和影像瓦片或业务图层混淆。
- **验收**：`core-checks.mjs` 覆盖新 Provider 必填校验、显示字段写入 / 原地更新 / 重建保留 / `undefined` 回落、排序与 `list()` 顺序、`3dtiles` 校验、垂直夸张 / depthTest 写入且不重建、`ellipsoid` 高程采样与非法参数；Demo atlas 新增 `map.imagery.moveUp` / `moveDown` 与 `map.terrain.sampleHeight` / `sampleHeights` 示例并补齐入参表（方法总数 358）。

## 11. 3D Tiles 样式、CustomShader、裁剪平面与要素拾取（2026-12-23）

- **总体边界**：仍只有 `map.tileset` 一个管理器。`tileStyle` / `customShader` / `clippingPlanes` 作为可序列化视觉配置进入对象的描述模型 `style`，随 `onChange` / `exportState` / `importState` 同步；不引入 Cesium 对象、函数或独立于描述模型的隐藏状态。
- **命名**：`TilesetAddOptions` / `TilesetUpdateOptions` 新增 `tileStyle`（而不是 `style`，避免与 `get(id).style` 冲突）、`customShader`、`clippingPlanes`；新增 `setStyle/getStyle`、`setCustomShader/getCustomShader`、`setClippingPlanes/getClippingPlanes`、`pick`。传 `null` 清除，专用方法为整份替换。
- **源配置与视觉配置分离**：`url` / `tilesetOptions` 变化继续后台重载；仅视觉配置变化原地替换 Cesium 资源，只发 `tileset:update`，不重建 tileset、不触发 `ready`。重载完成后重新套用当前视觉配置，`ready` 前已生效。导入路径同样先校验视觉配置。
- **样式**：`TilesetStyle` 为 `Cesium3DTileStyle` 声明式 JSON，白名单与 Cesium 1.148 支持的字段对齐；入口通过构造 `Cesium3DTileStyle` 预检表达式，拒绝未知字段和不可序列化值。不实现另一套样式表达式。
- **CustomShader**：`TilesetCustomShader` 使用纯 JSON；枚举用 SDK 小驼峰值（`modifyMaterial` / `replaceMaterial`、`unlit` / `pbr`、`inherit` / `opaque` / `translucent`），uniforms 用显式 `{ type, value }` 并校验长度/整数/标识符，GLSL 必须包含 `vertexMain` / `fragmentMain`。至少一段 shader 文本；首版不含纹理 uniform 与逐帧 `setUniform` 接口。
- **样式与 CustomShader 互斥**：Cesium 明确说明同时设置可能导致未定义行为，因此在 add/update/import 入口拒绝；可在一次 `update` 内把 `tileStyle` 设为 `null` 并设置 `customShader`，两个 setter 分步调用时需先清空另一个。
- **裁剪平面**：`TilesetClippingPlanes` 与 Cesium `ClippingPlaneCollection` 对应；`normal` 可非单位长度，入口归一化并按同一长度比例修正 `distance`，保持平面方程不变；`modelMatrix` 为 16 个有限数字的列主序数组。坐标系是 3D Tiles 根节点的裁剪坐标系，不是经纬度。替换集合由 Cesium setter 管理旧集合，SDK 不重复销毁；CustomShader 在替换、移除、重载和销毁时显式释放。
- **要素拾取**：`map.tileset.pick(screen, options?)` 直接对场景 drillPick，只返回受管且可见的 3D Tiles 内容要素；结果 `TilesetFeaturePickResult` 包含 `type: 'tileset:feature'`、合成 `id`、`tilesetId`、`layerId`、`featureId`、`properties` 纯 JSON 快照、`screen` / `mouse` / `world`。`map.mouseEvent.pick` 扩展为 `ObjectPickResult | TilesetFeaturePickResult`，按 `type` 区分；不返回原生 `Cesium3DTileFeature`。隐藏图层、自身隐藏、样式隐藏及 `feature.show=false` 的要素均过滤。
- **更新与校验原子性**：视觉配置先完成校验及新 Cesium 资源创建，再替换当前对象；失败时保留旧描述和旧运行时。`id` 不存在时 setter/pick(tilesetId) 抛错，getter 返回 `null`。
- **边界**：`PickResult` 从接口改为联合类型，依赖旧注解的调用方需按 `type !== 'tileset:feature'` 收窄；非 JSON 的样式函数、纹理 uniform 仍走 `getViewer()` 逃生通道。
- **文档与示例**：`sdk/README.md` 增加完整 API 与约束说明；Demo atlas 的 `map.tileset` 从 4 条扩展到 11 条，并补齐 add/update 入参表（方法总数 365，364 条可运行示例 + 1 个初始化向导）。
- **验收**：`core-checks.mjs` 新增真实 Cesium 示例 3D Tiles 验收，覆盖 add 样式/裁剪直接生效、样式与 CustomShader 原地更新、源重载保留视觉配置、互斥与失败回滚、uniform 与枚举映射、裁剪集合替换与释放、真实 b3dm 要素拾取及统一拾取、显隐/样式隐藏过滤、清理；同步步骤覆盖样式、CustomShader、裁剪平面跨端同步。`core.test.ts` 覆盖入口校验、归一化、互斥与 null；`typed-api.ts` 覆盖新增类型与联合类型收窄。

## 12. 大气、雾、阴影与原生内置后处理（2026-12-23）

- **总体边界**：不新增 `map.effects` / `map.environment` 总包。新增 `map.atmosphere`、`map.fog`、`map.shadow` 三个地图级管理器；`map.postProcess` 扩展原生内置配置，地形夸张继续使用现有 `map.terrain` 字段。全部仍属于地图级显示状态，不进入 `onChange` / `exportState` / `importState`，不改现有内容同步协议。
- **通用语义**：`set` / `update` 按字段局部配置，未传字段保持当前值；`get` 每次读取 Cesium 当前有效对象并返回纯 JSON 深拷贝，不建立第二份配置真源。入口先整体校验再写入；大气与内置后处理在原生 setter 抛错时用先前快照回滚。未知字段、类型错误、非有限数字与明显越界值均抛出错误。新增事件模块 `atmosphere` / `fog` / `shadow`，事件为 `atmosphere:change` / `fog:change` / `shadow:change`；内置后处理发 `postProcess:change`，原有自定义 stage 的 `add/remove/update` 不变。
- **大气**：`AtmosphereSetOptions` 分 `sky` / `ground` / `content` 三组，分别映射 `scene.skyAtmosphere`、`globe.atmosphere*`、`scene.atmosphere`，三组独立合并，互不覆盖同名参数。首版收录 `show`（仅 sky）/ `perFragment`（仅 sky）/ `lightIntensity` / `hueShift` / `saturationShift` / `brightnessShift`，content 另有 `dynamicLighting: 'none' | 'scene' | 'sun'`。`ground` 不重复暴露显示开关，仍由 `map.lighting.showGroundAtmosphere` 管理。色相偏移沿用 Cesium 的 0–1 归一化色轮语义，不是角度；Rayleigh/Mie 系数与尺度高度等高级散射参数暂不铺开，继续通过 `getViewer()` 调整。Viewer 以 `skyAtmosphere:false` 创建时没有原生 `scene.skyAtmosphere`：`get()` 把 sky 呈现为 `show:false` 并回显 Cesium 默认值；首次 set sky 时按需创建并默认保持 `show:false`，只有显式传 `show` 才决定是否显示。
- **雾**：直接映射 `scene.fog` 的 `enabled` / `renderable` / `density` / `heightScalar` / `heightFalloff` / `maxHeight` / `visualDensityScalar` / `screenSpaceErrorFactor` / `minimumBrightness`。不提供 `fogColor`，因为 Cesium 雾色由大气与光照推导；不封装局部体积雾或贴地雾，这类需求留给后处理或自定义着色器。`density` / `screenSpaceErrorFactor` 同时影响瓦片剔除，`visualDensityScalar` 只影响视觉浓度。
- **阴影**：`map.shadow` 只映射场景级 `scene.shadowMap` 的 `enabled` / `darkness` / `size` / `softShadows` / `normalOffset` / `fadingEnabled` / `maximumDistance`，不做自动质量降级、不改 `scene.light`。不自动修改内容对象阴影模式：Cesium 默认下 3D Tiles、Model 默认投影并接收，Globe 默认只接收，Entity 几何体与普通 Primitive 默认不投影。若后续要求 SDK 创建的几何体也投影，应单加对象级 `shadows` 样式字段（属于 style、进入同步），不能暗藏在 `map.shadow` 中批量改写内容。
- **地形夸张**：保留既有 `terrainExaggeration` / `terrainExaggerationRelativeHeight` / `depthTestAgainstTerrain` 与现有 `set` 整体替换、`update` 局部替换语义，不新建 `map.exaggeration`。文档明确 `terrainExaggeration` 映射 Scene 级垂直夸张，会影响走 Cesium 垂直夸张管线的 Globe、Model、3D Tiles 等对象，不是只缩放地形瓦片。
- **原生内置后处理**：新增 `PostProcessManager.setBuiltin` / `getBuiltin`，映射 `scene.postProcessStages.fxaa.enabled`、`bloom.enabled` 与 `uniforms`、`ambientOcclusion.enabled` 与 `uniforms`、`tonemapper`、`exposure`，以及 `scene.highDynamicRange`。内置效果是集合上的固定单例，不进入 `add/get/list/remove` 自定义 stage 列表。`hdr:true` 在当前上下文 `highDynamicRangeSupported=false` 时于写入前抛错；HDR 关闭时色调映射和曝光无视觉变化。枚举改成 SDK 小驼峰值（`pbrNeutral` / `aces` / `filmic` / `reinhard` / `modifiedReinhard`）。执行顺序由 Cesium 固定为 HBAO → Bloom → HDR 色调映射 → 自定义 stage → FXAA，不提供 `order` / `priority`；首版不附带自研暗角 / 胶片颗粒等滤镜预设。
- **文档与示例**：`sdk/README.md` 增补入口、映射、限制与示例；Demo atlas 新增 `map.atmosphere` / `map.fog` / `map.shadow` 各 3 个方法以及 `map.postProcess.getBuiltin` / `setBuiltin`，总计 21 个模块、376 个方法条目（375 条可运行示例 + 1 个初始化向导）；初始化能力清单同步增加。
- **验收**：`core.test.ts` 覆盖四套入口的对象形状、未知字段、类型、范围和嵌套校验；`typed-api.ts` 覆盖新方法、枚举与错误字段；`core-checks.mjs` 新增真实 Cesium 映射验收，覆盖三组大气读回、局部更新与原生 `getViewer()` 修改读回，雾 / 阴影字段和局部更新，内置后处理 stage 与 uniforms、HDR 支持分支、校验失败不改旧值、自定义列表隔离、四类事件以及不进入 `onChange`。原有地形夸张和同步验收继续通过。

## 13. 包管理器迁移为 npm workspaces（2026-12-24）

- **配置**：根 `package.json` 增加 `workspaces: ["sdk", "demo"]`；Demo 对 SDK 的依赖由 `workspace:*` 改为 `*`。删除 `pnpm-workspace.yaml`、`pnpm-lock.yaml`，改用 `package-lock.json`。
- **安装布局**：npm 默认把依赖提升到根 `node_modules`，`sdk/` 与 `demo/` 下不再有独立的 `node_modules`。新增 `scripts/deps.mjs` 从 workspace 向上解析依赖，`scripts/workspace.mjs` 与 `sdk/scripts/*` 统一通过它定位 tsc / vitest / tsup / vite / cesium，兼容提升与嵌套布局。
- **命令**：仓库根统一使用 `npm install`、`npm run dev`、`npm run build:sdk`、`npm run test:all` 等；需要单独执行 SDK 脚本时使用 `npm run <script> --workspace xingshu-sdk`。
