## 12. 里程碑划分【已确认】

### 12.1 依赖关系

```text
基础设施层（Config/EventBus/PendingQueue/Serializer骨架/Utils纯函数）
  → Map 骨架 + 异步初始化 + ready/onAny/batch
  → LayerManager + LayerAdapter 骨架
  → EntityRegistry + ITypeManager + MapperRegistry + Descriptor
  ├─→ 一级 Drawer 体系（可与 LayerManager 并行）
  → 各类型 Manager + Mapper + StyleSerializer（分批）
  → MouseEventManager + pick
  → 地图级 Managers
  → 场景同步
  → 构建打包
```

### 12.2 里程碑表

| 里程碑 | 内容 | 验收 | 依赖 |
|---|---|---|---|
| M0 | 工程与构建骨架：tsup + Cesium 内联 + 静态资源随包 + `setCesiumBaseUrl` + ESM/UMD/d.ts + 极简 `createViewer` | 业务 HTML 直接引用 SDK 包能出地球；ESM 方式同样能出 | 无 |
| M1 | 基础设施 + Map 骨架 + 异步初始化：Config/EventBus/PendingQueue、Map 构造、ready、on/onAny/batch、destroy、isDestroyed、默认图层同步创建、队列 flush、事件命名与 payload | ready 前调 setConfig/on/destroy 行为符合约定；batch 聚合 emit | M0 |
| M2 | 图层体系 + 实体注册骨架：LayerManager、LayerRecord、LayerAdapter + EntityLayerAdapter、EntityRegistry 骨架、ITypeManager、MapperRegistry、EntityDescriptor 基类、Serializer 骨架 | 无具体类型时图层增删改显隐清空、主图层规则、队列顺序、事件 emit 全可用 | M1 |
| M3 | 一级 Drawer 体系（与 M2 并行）：map.raw 下各 Drawer、RawDrawResult 只读包装 | `map.raw.point(...)` 能创建 Cesium 实体并拿包装对象；不参与管理类 | M0+M1 |
| M4 | 各类型 Manager + Mapper + StyleSerializer（分批） | 每类型独立验收：返回 id、get 一致、update 生效、remove 事件、跨图层移动、toJSON/fromJSON 闭环、显隐叠加、拾取一致 | M2+M3 |
| M5 | 鼠标事件 + 拾取 + 地图级 Managers | 拾取数组正确；各地图级 Manager 增删改查+事件可用；节流生效 | M4 |
| M6 | 场景同步 + 全量联调 | A 端增删改实体/图层/相机，B 端渲染一致；批量不风暴；raw 不进入同步 | M4+M5 |

### 12.3 M4 分批【已确认】
- 第一批：entity 基础高频 6 种：point/polyline/polygon/model/label/billboard。
- 第二批：primitive 基础高频 4 种（point/polyline/polygon/billboard）+ entity 几何体。
- 第三批：primitive 几何体。
- 第四批：entity particleSystem/cluster + tileset + dataSource。

M3 与 M2 并行；M0 独立验收；M4 按“Entity 先行 → Primitive → 剩余”分批。

---

## 13. M0 构建方案【已确认】

### 13.1 方案选定
- 打包工具：tsup。
- Cesium JS 内联：npm direct import + `noExternal: ['cesium']`。
- 静态资源：随包输出到包根 `cesium-static/`，与 `dist/` 平级。
- `cesiumBaseUrl`：显式优先 + 自动推断 fallback + 失败报错；入口为 Map options + 全局 `setCesiumBaseUrl` 两处。
- 产物格式：ESM + UMD/IIFE + `.d.ts`。
- M0 验收形态：极简 `createViewer` 入口。
- `sourcemap: false`。
- `createViewer` M1 起保留标注 deprecated，M6 发布前再决定删留。

### 13.2 `package.json` 要点

```json
{
  "name": "your-sdk-name",
  "version": "0.0.1",
  "type": "module",
  "main": "./dist/index.umd.js",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.mjs",
      "require": "./dist/index.umd.js"
    }
  },
  "files": ["dist", "cesium-static"],
  "dependencies": { "cesium": "锁定版本" },
  "scripts": {
    "build": "tsup && node scripts/copy-cesium-static.mjs",
    "verify": "node scripts/verify-m0.mjs"
  }
}
```

`cesium` 放 `dependencies`；`files` 包含 `dist` 和 `cesium-static`。

### 13.3 `tsup.config.ts` 要点

```ts
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'iife'],
  globalName: 'CesiumSdk',
  dts: true,
  clean: true,
  sourcemap: false,
  minify: false,
  noExternal: ['cesium'],
  outExtension({ format }) {
    return { js: format === 'esm' ? '.mjs' : '.umd.js' }
  }
})
```

`iife` 模式下 `import.meta.url` 不可用，`cesiumBaseUrl.ts` 需 fallback 到 `document.currentScript.src`。

### 13.4 `scripts/copy-cesium-static.mjs` 要点
- 从 `node_modules/cesium/Build/Cesium/` 拷贝 `Workers`、`Assets`、`ThirdParty`、`Widgets` 到包根 `cesium-static/`。
- 不拷 `Cesium.js`（已内联）。
- 校验 `Workers/` 非空、`Assets/` 非空、`Widgets/widgets.css` 存在；失败 exit 1 让 build 失败。
- 可选生成 `cesium-static/manifest.json` 记录 Cesium 版本。

### 13.5 `src/bootstrap/cesiumBaseUrl.ts` 要点
- 解析优先级：Map options.cesiumBaseUrl > 全局 setCesiumBaseUrl > 自动推断（ESM 用 `import.meta.url`，IIFE 用 `document.currentScript.src`）> 报错。
- 设置 `window.CESIUM_BASE_URL = resolvedUrl`。
- 推断失败错误信息明确：“未提供 cesiumBaseUrl，且无法自动推断，请通过 createViewer options 或 setCesiumBaseUrl 传入”。

### 13.6 `src/index.ts` 导出

```ts
export { createViewer } from './bootstrap/createViewer'
export { setCesiumBaseUrl, getCesiumBaseUrl } from './bootstrap/cesiumBaseUrl'
export const version = '...'
export type { CreateViewerOptions } from './types/public'
```

### 13.7 `createViewer` 极简入口

```ts
interface CreateViewerOptions {
  cesiumBaseUrl?: string
  viewerOptions?: Record<string, any>
}
function createViewer(container: string | HTMLElement, options?: CreateViewerOptions): Viewer
```

- 解析 container（id 或 DOM），校验存在。
- 解析 cesiumBaseUrl，设置 `window.CESIUM_BASE_URL`。
- 合并默认 Viewer options。
- `new Cesium.Viewer(container, viewerOptions)` 返回。
- 不做图层/队列/事件（M1 才做）。

### 13.8 验收脚本
- `examples/umd.html`：`<script src="../dist/index.umd.js">` + `CesiumSdk.createViewer(...)` 能出地球。
- `examples/esm.html`：`import { createViewer } from '../dist/index.mjs'` 能出地球。
- `scripts/verify-m0.mjs`：检查产物存在、静态资源四目录非空、`package.json` exports 路径指向文件存在。

---

## 14. 实现约束与禁止事项

### 14.1 硬约束
1. 业务不接触 Cesium 原生对象：管理类返回描述对象/实体 id；`getViewer()` 是唯一逃生通道且需标注。
2. 事件 payload 强制可序列化：不得携带 Cesium 运行时对象；`snapshot` 用描述模型替代。
3. 图层显隐与实体自身显隐互不改写：最终可见 = `layer.visible && descriptor.selfVisible`。
4. id 全局唯一（实例内），跨类型不可重复；重复报错取消创建；删除后可复用。
5. 删除顺序：先从图层集合移除，再触发 `entity:remove`；回调里 `get` 返回 `null`，快照由事件参数给。
6. 异步就绪：实体创建立即返回 id，描述先建，ready 后落 Cesium；所有管理类操作入队 FIFO。
7. 主图层不可直接删除；只剩一个图层不可删；最后一个图层可隐藏。
8. 删除图层级联删除所有业务对象；不发额外图层级通知。
9. 标牌/广告牌内置样式不含自定义 DOM，保证序列化闭环。
10. raw 一级类游离：不绑定图层、不参与管理类、不 emit 管理类事件、不进入同步。
11. 多实例隔离：id 唯一性、事件、配置、资源按实例隔离；工具纯函数共享。
12. 销毁后任何方法日志报错。
13. 图层不参与渲染顺序：无置顶置底、无优先级、无深度控制。
14. 拾取返回数组，元素与 `entity.get()` 同构并附坐标；隐藏图层天然拾取不到；不返回游离 raw 实体。
15. 不暴露图层对象，只返回 `LayerInfo` 描述。
16. `meta` 查询返回引用；支持整体替换和按 key 局部更新/删除。
17. `onAny` 默认不收 `sceneEvent`/`mouseEvent`/`raw`。
18. 事件只 emit after，不做 before/cancelable。
19. 批量操作通过 `map.batch` 聚合 emit，减少同步风暴。
20. 场景同步 B 端按消息到达顺序串行处理；`batchAdd` 展开逐个创建但只 emit 一次聚合事件。

### 14.2 禁止事项
- 禁止实现交互式绘制生命周期（start/update/complete/cancel）作为当前阶段能力。
- 禁止实现高亮/选中状态管理。
- 禁止实现图层透明度、颜色、锁定、互斥、zIndex、置顶置底。
- 禁止实现图层级统计（暂不加）。
- 禁止实现批量隐藏接口。
- 禁止引入 React/Vue 适配。
- 禁止把 Cesium 对象放入事件 payload。
- 禁止把图层对象暴露给业务。
- 禁止 `raw` 创建的实体进入管理类查询/清空/级联/显隐/同步。
- 禁止 `primitive:model`（暂不保留）。

---

## 15. 验收标准

### 15.1 全局验收
- `new Map` 同步返回；Viewer 未 ready 时调 `map.entity.point(...)` 立即返回 id，ready 后实体出现在地图。
- 默认图层自动创建且为主图层；至少保留一个图层；主图层不可直接删除。
- 不传 `layerId` 新增实体归主图层；传不存在 `layerId` 输出指定 warning 并回退主图层。
- 最终可见 = 图层显隐 && 实体自身显隐；二者互不改写。
- 删除图层级联删除实体并触发 `entity:remove`；清空图层保留图层。
- 跨图层移动后 id 不变、自身 show 保留、按目标图层重算可见性。
- 拾取返回数组，元素与 `entity.get()` 同构；隐藏图层拾取不到；raw 实体不返回。
- 所有管理类事件 payload 可 `JSON.stringify`，不含 Cesium 对象。
- `map.batch` 内操作聚合 emit。
- 销毁后调任何方法日志报错。
- 多实例互不影响；工具纯函数共享。
- `getViewer()` 返回原生 Viewer 且标注逃生通道。

### 15.2 每类型验收（M4）
- `map.entity.<type>(...)` / `map.primitive.<type>(...)` 返回 id。
- `map.entity.get(id)` 返回与创建一致的 `EntityInfo`，含 `layerId`。
- `update(id, patch)` 生效并触发 `update` 事件。
- `remove(id)` 触发 `remove` 事件，`get(id)` 返回 `null`，id 可复用。
- 跨图层移动正确，`entity:layerChange` 触发。
- `toDescriptor(id)` 可序列化；`fromDescriptor(desc)` 可重建。
- 图层显隐与实体自身显隐叠加正确。
- 拾取结果与 `get` 一致。

### 15.3 M0 验收
- `examples/umd.html` 出地球。
- `examples/esm.html` 出地球。
- `scripts/verify-m0.mjs` 通过。
- 业务 JS 直接引用 SDK 包，不单独引 Cesium，能出地球。

---

## 16. 机器可读摘要（JSON）

```json
{
  "project": "Cesium SDK",
  "architecture": {
    "facade": "Map",
    "noManagerGroup": true,
    "mapProperties": ["layer", "entity", "primitive", "tileset", "dataSource", "mouseEvent", "utils", "raw", "imagery", "terrain", "skybox", "lighting", "postProcess", "camera", "clock", "sceneEvent"],
    "layers": "flat, no nesting",
    "layerAttributes": ["id", "name", "description", "visible", "meta", "order"],
    "visibilityRule": "layer.visible && descriptor.selfVisible",
    "layerBackend": "LayerAdapter mixed",
    "entityIdScope": "instance",
    "asyncInit": "sync return, async viewer, FIFO pending queue",
    "eventPayloadSerializable": true,
    "sceneSync": true
  },
  "types": {
    "entity": ["point", "polyline", "polygon", "model", "label", "billboard", "box", "cylinder", "ellipse", "ellipsoid", "corridor", "rectangle", "wall", "polylineVolume", "plane", "path", "particleSystem", "cluster"],
    "primitive": ["point", "polyline", "billboard", "polygon", "box", "cylinder", "ellipse", "corridor", "rectangle", "wall", "polylineVolume", "ellipsoid"],
    "excluded": ["primitive:model"]
  },
  "events": {
    "naming": "{module}:{action}",
    "global": ["on", "off", "onAny", "offAny", "batch"],
    "excludedFromOnAny": ["sceneEvent", "mouseEvent", "raw"],
    "onlyAfter": true,
    "batchAggregation": true
  },
  "constraints": [
    "no Cesium objects in event payload",
    "no layer object exposed",
    "main layer cannot be removed directly",
    "at least one layer",
    "delete layer cascades entities",
    "entity remove emits after removal",
    "raw entities isolated",
    "destroy logs error on any call",
    "no interaction drawing in current phase",
    "no highlight/selection",
    "no layer render order"
  ],
  "build": {
    "bundler": "tsup",
    "formats": ["esm", "iife"],
    "dts": true,
    "cesiumInlined": true,
    "staticAssets": "cesium-static at package root",
    "cesiumBaseUrl": "explicit > global > auto infer > error",
    "sourcemap": false
  },
  "milestones": ["M0", "M1", "M2", "M3", "M4", "M5", "M6"],
  "m4Batches": [
    "entity basic 6",
    "primitive basic 4 + entity geometry",
    "primitive geometry",
    "entity particleSystem/cluster + tileset + dataSource"
  ]
}
```

---

## 17. 术语表

| 术语 | 含义 |
|---|---|
| Map | 唯一门面，业务只依赖它 |
| Layer | 逻辑图层，平铺，控制组内业务对象显隐，不参与渲染顺序 |
| LayerRecord | 图层纯数据记录，可序列化 |
| LayerAdapter | 把图层显隐翻译到 Cesium 对象显隐的适配器 |
| EntityDescriptor | 实体可序列化描述，场景同步核心 |
| Mapper | 描述 ↔ Cesium 对象映射 |
| EntityRegistry | 实体注册表，跨类型路由、id 管理、创建方法入口 |
| ITypeManager | 类型 Manager 统一接口 |
| Raw / 一级类 | 底层 Cesium 包装，不绑定图层，游离于管理类 |
| 主图层 | 新增实体未传 layerId 时的默认归属，可切换，不可直接删除 |
| 默认图层 | 初始化自动创建的图层，初始为主图层，身份描述 |
| meta | 业务自定义字段，SDK 不解释，查询返回引用 |
| batch | 批量操作聚合 emit，减少同步风暴 |
| onAny | 全局事件监听入口，不含 sceneEvent/mouseEvent/raw |

---

**文档结束。**