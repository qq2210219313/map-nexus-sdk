---
title: Cesium SDK 实现设计文档
version: 1.0
status: 已对齐，待实现
audience: DeepSeek Harness / 实现者
language: zh-CN
---

# Cesium SDK 实现设计文档

> 本文档是需求对齐与设计决策的完整记录，用于指导实现。  
> `【已确认】` 为实现硬约束，不得随意更改；`【实现细节】` 为实现阶段按原则补充；`【禁止】` 为明确不做的事项。

---

## 0. 给实现者（DeepSeek Harness）的指令

### 0.1 阅读顺序
1. 第 1 节：目标与非目标。
2. 第 2 节：已确认决策清单（硬约束）。
3. 第 3–4 节：架构与核心数据模型。
4. 第 5–6 节：目录结构与模块接口。
5. 第 7–11 节：类型体系、事件体系、关键流程、场景同步、多实例与销毁。
6. 第 12–13 节：里程碑与 M0 构建方案。
7. 第 14–16 节：实现约束、验收标准、机器可读摘要。

### 0.2 实现原则
- 严格按本文档实现，不要重新设计架构，不要引入文档未确认的概念。
- 如需补充实现细节，按本文档原则补充，并在代码注释中标注 `【实现细节】`。
- 业务侧不得直接接触 Cesium 原生对象；`getViewer()` 是唯一逃生通道，需标注为逃生通道。
- 所有管理类事件 payload 必须可序列化，不得携带 Cesium 运行时对象。
- 所有业务实体必须绑定图层；图层至少保留一个；主图层不可直接删除。
- 最终可见性统一为：`最终可见 = layer.visible && descriptor.selfVisible`。
- 不实现交互式绘制、高亮/选中、图层渲染顺序、图层统计、批量隐藏、React/Vue 适配。

### 0.3 代码质量要求
- TypeScript 严格模式。
- 公共 API 必须有 `.d.ts` 类型。
- 关键流程必须有注释说明顺序与约束。
- 每个模块职责单一，不跨层直接操作 Cesium（除适配层/Mapper/一级 Drawer）。
- 错误处理遵循文档：重复 id 报错取消；不存在的 layerId 走 `console.warn` 回退主图层；销毁后调任何方法日志报错。

---

## 1. 项目概述与目标

### 1.1 项目目标【已确认】
构建 Cesium 封装 SDK，满足：
- 逻辑分离但允许交叉逻辑：绘制、图层、实体管理、鼠标事件、地图级能力各自独立，通过 Map 门面收敛交叉点。
- 按图形类型细分接口：Entity 与 Primitive 都按 Cesium 支持的全部类型细分，每类型独立 Manager/Mapper。
- 图层作为纯逻辑分组：只控制组内业务对象显隐，不参与渲染顺序，无“谁在上面谁显示”语义。
- 业务不接触 Cesium 原生对象：业务通过 `map.xxx` 拿到包装后的描述对象/实体 id，不是 Cesium Entity。
- 可序列化、可场景同步：所有业务实体与图层描述可 `toJSON/fromJSON`，支持两端客户端经后端同步场景。
- Cesium 打进 SDK 包：业务 JS 直接引用 SDK 包即可，不单独引 Cesium，版本统一。

### 1.2 非目标【禁止】
- 不做鼠标交互式绘制（后续二三级封装基于一级类实现）。
- 不做高亮/选中状态管理（业务自行实现）。
- 不做图层级渲染顺序、透明度、锁定、互斥、置顶置底。
- 不做图层级统计（暂不加，后续考虑）。
- 不做批量隐藏接口。
- 不做 React/Vue 适配层。
- 不做 `primitive:model`（暂不保留）。

---

## 2. 已确认决策清单（硬约束）

### 2.1 图层管理范围【已确认】
- 实体图层管理所有业务上添加到地图上的对象：Entity、3D Tiles、数据源生成的实体、Primitive、粒子、聚合等。
- 不参与：Viewer 本身、影像图层、地形、天空盒、光照、后处理等地图级内容；它们有独立 Manager，不套实体图层概念。
- 删除图层时，该图层关联的所有业务对象级联删除。
- 地图至少保留一个实体图层。

### 2.2 主图层与默认图层【已确认】
- 图层是用户可见的正式图层，每个图层独立设置显示/隐藏，非互斥。
- Map 初始化时自动创建默认图层，初始即为主图层。
- “默认图层”只是初始化创建的身份描述；切换主图层后，原默认图层变为普通图层，可删除、重命名、隐藏。
- 主图层可切换（`setMain`）；主图层不可直接删除，必须先切换主图层才能删原主图层。
- 最后一个图层允许隐藏；隐藏不删除，只是关联实体不显示。
- 新增实体未传 `layerId` → 归入当前主图层。
- 传入不存在的 `layerId` → `console.warn("id为xxx的实体绑定的图层不存在,默认绑定为主图层xxx")` → 回退主图层。
- 最终可见性 = `layer.visible && entity.selfVisible`；图层显隐与实体自身显隐互不改写。
- 图层隐藏时新增实体，实体加入后处于隐藏状态（自身 `show` 保留，最终不可见）。
- 删除任意图层级联删除，不区分是否主图层。
- 默认图层除“自动创建且初始为主图层”外，能力与普通图层完全一致。

### 2.3 图层属性与能力【已确认】
- 平铺，不嵌套。
- 属性仅保留：`id`（不可变）、`name`、`description`、`visible`、`meta`、`order`（仅影响数组顺序）。
- 不需要：透明度、颜色、层级、锁定、互斥、渲染优先级。
- `moveUp/moveDown` 只影响获取图层数组时的前后顺序，不影响渲染、拾取、深度。
- 支持重命名（改 `name`/`description`，不改 `id`）。
- 支持清空（删除图层内所有业务对象，保留图层本身）。
- 支持查询：按 `layerId` 查图层信息、按 `layerId` 查实体列表、按实体 id 查所属 `layerId`。
- 不对外暴露图层对象，只通过查询方法返回描述数据。
- 自定义字段 `meta`：支持整体替换 + 按 key 局部更新/删除；查询返回引用，业务修改影响图层内部值，SDK 不解释其内容。

### 2.4 绘制接口与一级类【已确认】
- 对外形态：`map.entity.point(...)`、`map.primitive.point(...)` 等。
- 底层用 `PointDrawer`、`LineDrawer` 等 TS 类包装 Cesium 原生绘制；一级类挂在 `map.raw`。
- 一级类不绑定图层、不参与管理类查询/清空/级联/显隐、不 emit 管理类事件、不给业务直接用（但对外暴露可调）。
- 一级类返回 TS 包装对象 `{ id, type, entity, raw, layerId?: undefined }`，含 Cesium Entity 等实际数据，无业务 id 概念。
- 一级类创建的实体完全游离于图层体系，不提供转换接口，两套体系互不干涉。
- 业务通过管理类拿实体 id，不拿 Cesium Entity；通过管理类按 id 查询包装后的实体信息。
- 鼠标管理类统一鼠标操作：`leftClick(cb)` 返回订阅 id，`unLeftClick(id)` 取消；承担拾取，不承担坐标转换。
- 坐标转换作为公共方法，`map.utils` 暴露；SDK 内部一级类直接引用公共函数。
- 一级类做规范化/简化：参数合并、默认样式、坐标格式统一、返回结构、错误处理。
- 类体系分层：一级 → 二级 → 三级，逐级遵循上一级规则；二三级解决不了的问题可调管理类自行实现。

### 2.5 实体与图层关系【已确认】
- 实体同时只能属于一个图层。
- 支持改变绑定关系（A 图层 → B 图层），通过图层类方法实现；改变后实体 id、图层 id 不变，只变绑定关系；实体自身 `show` 保留；最终可见性按目标图层规则重算。
- 实体自身地理位置的移动通过实体类 `update` 方法修改经纬高，与图层绑定无关，两个概念分开。
- 实体 id 支持业务传入；不传由管理类生成并返回；传入重复 id 报错并取消本次创建；id 全局唯一（实例内），跨图层不可重复；删除后可复用。
- 一个图层允许混放多种类型实体。
- 按实体 id 删除；删除走实体类 remove 方法，先从图层集合移除，再触发 `entity:remove` 事件（携带删除前快照）；回调里 `get` 返回已删除状态。
- 图层删除/清空时级联删除实体，触发各实体 remove 事件；不发额外图层级通知。
- 绑定关系可查询：实体信息含 `layerId`；按 `layerId` 查实体列表通过图层类方法。

### 2.6 隐藏图层语义【已确认】
- 隐藏只设 `layer.visible = false`，不卸载/不重建资源（统一 `show=false`）。
- 隐藏后鼠标拾取天然拾取不到（Cesium `show=false` 不参与拾取），无需额外过滤。
- SDK 无高亮/选中状态概念，由业务通过特殊样式自行实现。
- 隐藏期间实体属性修改正常；图层与实体之间只有“删除级联、显隐叠加”两种关系。
- 业务可订阅图层显隐变化事件；实体 remove 事件在隐藏期间照常触发。
- 不需要批量隐藏接口。
- 各类型（Entity、Primitive、Tileset、DataSource 等）都有对应管理类；最终显隐 = 图层显隐 && 自身显隐。
- 隐藏不改变其他图层渲染顺序/深度关系。
- 不标明“因图层隐藏而不可见”，只返回自身 `show`，业务自行结合图层状态判断。

### 2.7 三维遮挡与图层顺序【已确认】
- 跨图层、同图层内均无渲染顺序/优先级/深度控制，完全交给 Cesium。
- `moveUp/moveDown` 只影响获取图层数组顺序，不影响渲染、拾取、深度；SDK 内部逻辑不依赖此顺序。
- 不提供置顶/置底/渲染优先级接口。
- 贴地/同平面场景交给 Cesium 和业务参数处理。
- 鼠标拾取返回数组：点击位置下所有实体以数组返回。

### 2.8 Map 职责边界【已确认】
- Map 是唯一门面，保留 `getViewer()` 应急逃生通道（标注为逃生通道，直接操作产生的对象不纳入框架管理）。
- 正常业务操作都要走 Map 封装才能纳入框架体系；直接操作 Viewer 等于用原生 Cesium 开发。
- 初始化参数包含全部地图参数，均可选，不传有默认；DOM 支持 id 字符串和 DOM 元素两种；自动创建默认图层并设为主图层。
- 支持多实例，一实例一地球；图层 id、实体 id 唯一性实例内。
- `destroy()` / `isDestroyed()` 生命周期；销毁清理所有关联实体、地图、事件、订阅；销毁后调任何方法日志报错。
- 地图上所有操作（影像、地形、天空盒、光照、后处理、相机、时钟、场景事件）都纳入 Map 封装。
- 管理场景事件（相机变化、瓦片加载完成、渲染错误等）。
- `new Map` 同步返回，初始化可能异步；业务初始化后立即调 `map.entity.point(...)` 要保证可用。
- 多实例配置隔离，互不影响。
- 对外路径最终为 `map.layer`、`map.entity`、`map.primitive` 等直接挂在 map 上（原 `map.manager.xxx` 分组取消）。

### 2.9 交叉逻辑【已确认】
- 拾取返回数组，元素与 `entity.get()` 详情对象同构，含 `layerId`、类型、自身 `show`，附鼠标/屏幕/世界坐标。
- 鼠标事件类只做订阅/取消/原始事件+坐标，拾取是独立能力；预留禁用拾取/优先级/穿透扩展点但不实现。
- 异步初始化：实体创建立即生成并返回 id，描述先建进队列，ready 后挂 Cesium；ready 前 `get/update/remove` 操作描述对象；图层操作同样入队；队列保证顺序。
- 实体跨图层移动瞬间按目标图层规则重算可见性；触发 `entity:layerChange`；目标图层不存在走 `console.warn` 回退主图层。
- 删除后 `entity.get(id)` 返回 `null`；id 立即可复用；图层内实体列表同步移除。
- 主图层切换是同步原子操作；每次新增读取“调用时刻”的主图层。
- 图层显隐事件参数 `{ layerId, visible }`；实体自身 `show` 变化触发独立 `entity:selfVisibleChange` 事件。
- 工具函数：纯数学无状态共享、不等 ready；依赖 Viewer 的单独标注“需 ready 后使用”。
- `getViewer()` 创建的实体游离；拾取不返回游离实体；图层清空/删除不误伤。
- 事件按实例隔离。
- `destroy()` 同步取消排队操作、取消订阅、清理实体、销毁 Viewer；已持有 id 全部失效。

### 2.10 类型与规模【已确认】
- 全类型一次实现（不等分批；实现可按里程碑分批，但接口边界一次定全）。
- 上限阈值（单图层实体数、图层数、显隐切换耗时等）是配置值，Map 提供函数可修改。
- Entity 按 Cesium Entity 支持的全部 graphics 保留；Primitive 按 Cesium Primitive 支持的全部保留，`primitive:model` 暂不保留。

### 2.11 构建与消费【已确认】
- TypeScript 源码 + npm 包，ESM + UMD + `.d.ts`。
- Cesium 直接打进 SDK 包；静态资源随包输出 + `setCesiumBaseUrl` 配置。
- 纯 JS 可直接引用。
- 核心不依赖 React/Vue；元数据保持可序列化纯对象。
- 场景序列化：`EntityDescriptor`/`LayerRecord` 全字段可 `toJSON/fromJSON`；标牌/广告牌内置样式不支持自定义 DOM，保证可同步闭环。

---

## 3. 整体架构

### 3.1 分层结构

```text
┌─────────────────────────────────────────────┐
│ 业务层（业务代码 / 二三级封装类）              │
└─────────────────────────────────────────────┘
                    │ 只依赖 Map 门面
┌─────────────────────────────────────────────┐
│ Map 门面层                                   │
│  ├─ getViewer() 逃生通道                     │
│  ├─ layer / entity / primitive / tileset /  │
│  │   dataSource（直接挂 map）                │
│  ├─ mouseEvent / utils / raw                 │
│  ├─ imagery / terrain / skybox / lighting /  │
│  │   postProcess / camera / clock / sceneEvent│
│  └─ ready() / setConfig() / destroy() / isDestroyed() │
│     on() / off() / onAny() / batch()         │
└─────────────────────────────────────────────┘
                    │
┌─────────────────────────────────────────────┐
│ 管理类层（业务规则层，绑定图层，可序列化）      │
│  ├─ LayerManager：图层 CRUD、主图层、显隐、   │
│  │   清空、级联删除、moveUp/moveDown          │
│  ├─ EntityRegistry：聚合各类型 Manager，      │
│  │   id 生成/校验/查询/删除/跨图层移动        │
│  ├─ 各类型 Manager（Entity/Primitive/Tileset/ │
│  │   DataSource）                            │
│  ├─ EntityDescriptor / LayerRecord           │
│  ├─ MapperRegistry + 各类型 Mapper            │
│  └─ Serializer + StyleSerializer             │
└─────────────────────────────────────────────┘
                    │
┌─────────────────────────────────────────────┐
│ 一级层（底层包装，不绑定图层，不参与管理）      │
│  ├─ Drawer 类：PointDrawer/LineDrawer/...    │
│  └─ 返回 TS 包装对象（含 Cesium Entity 等）   │
└─────────────────────────────────────────────┘
                    │
┌─────────────────────────────────────────────┐
│ 基础设施层                                   │
│  ├─ PendingQueue（异步就绪队列）              │
│  ├─ EventBus（按实例隔离）                    │
│  ├─ Config（实例内配置）                      │
│  ├─ 公共纯函数（坐标转换等）                  │
│  └─ Cesium 适配层（唯一直接接触 Cesium 的层） │
└─────────────────────────────────────────────┘
```

### 3.2 关键对象持有关系【已确认】
- Map 持有：`_viewer`、`_pendingQueue`、`_eventBus`、`_config`、`_entityRegistry`、`layer`、`entity`、`primitive`、`tileset`、`dataSource`、`mouseEvent`、`utils`、`raw`、各地图级 Manager。
- Map 与 entity 之间不加 `manager` 分组，直接挂 `map.layer`、`map.entity` 等。
- EntityRegistry 内部持有：`type → ITypeManager` 映射、id 生成器、MapperRegistry、Serializer、LayerManager 引用。`map.entity` 是 Registry 的对外入口；`map.primitive`/`map.tileset`/`map.dataSource` 是直通对应类型 Manager 的便捷入口，统一进 Registry 的 id 空间和事件体系。
- LayerManager 持有图层记录集合（纯数据 `LayerRecord`）和适配器集合；不直接暴露图层对象给业务。
- 一级 Drawer 挂在 `map.raw`，不感知管理类；管理类内部调用它。
- 地图级封装独立于实体图层体系，直接管理对应 Cesium 对象。

### 3.3 架构方案选定【已确认】

| 决策点 | 选定方案 |
|---|---|
| 图层后端 | C：混合适配器 `LayerAdapter`（Entity 用 `CustomDataSource`，Tileset 用 `tileset.show`，Primitive 用 `primitive.show`，数据源用 `dataSource.show`） |
| 描述模型与映射 | A：`EntityDescriptor` + 类型 `Mapper` 注册表 |
| 异步就绪 | A：全局单队列 FIFO |
| 事件总线 | A：自研轻量 `EventBus` |
| 序列化器 | B：集中式 `Serializer` 注册表 + `StyleSerializer` |
| 构建打包 | A：`tsup` + Cesium 内联 + 静态资源随包 + `setCesiumBaseUrl` |
| 一级 Drawer | A：管理类内部调用一级 Drawer |
| 配置中心 | A：Map 实例内 `Config` |
| 多实例隔离 | A：每个 Map 实例闭包持有全部依赖，工具纯函数模块级共享 |
| 类型管理 | A：每类型一个类实现统一 `ITypeManager` |

---

## 4. 核心概念与数据模型

### 4.1 LayerRecord（图层记录，纯数据，可序列化）

```ts
interface LayerRecord {
  id: string                 // 不可变
  name: string
  description: string
  visible: boolean
  meta: any                  // 业务自定义，SDK 不解释
  order: number              // 仅影响 list() 顺序
}
```

### 4.2 EntityDescriptor（实体描述，可序列化，场景同步核心）

```ts
interface EntityDescriptor {
  id: string
  type: string               // 类型标识，如 "entity:point" / "primitive:polyline"
  layerId: string
  selfVisible: boolean
  style: Record<string, any> // 可序列化样式，标牌/广告牌不含自定义 DOM
  position: any              // 可序列化坐标结构，不直接存 Cesium 对象
  meta: any
}
```

### 4.3 最终可见性规则（全类型统一）

```text
最终可见 = layer.visible && descriptor.selfVisible
```

图层显隐与实体自身显隐互不改写；图层隐藏再显示后实体按自身 `show` 恢复。

### 4.4 类型标识命名约定【已确认】
- 事件名保持 `{module}:{action}` 两层（如 `entity:add`、`primitive:add`）。
- payload 带 `module` 和 `type` 字段。
- MapperRegistry 的 key 用 `entity:point`、`primitive:polyline` 这种拼接。
- `descriptor.type` 存拼接后的类型标识。

### 4.5 事件 payload 结构【已确认】

```ts
interface EventPayload<TSnapshot = unknown> {
  module: 'entity' | 'primitive' | 'tileset' | 'dataSource'
        | 'layer' | 'imagery' | 'terrain' | 'skybox'
        | 'lighting' | 'postProcess' | 'camera' | 'clock'
  action: string
  id?: string
  type?: string              // entity/primitive 的具体图形类型
  snapshot?: TSnapshot       // 可序列化描述，不含 Cesium 对象
  timestamp: number
}
```

强制约束：`snapshot` 不得含 Cesium 运行时对象。

---