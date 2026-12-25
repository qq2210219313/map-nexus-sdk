# 星枢 Cesium SDK 工作区

本仓库采用 `sdk` + `demo` 的隔离结构：`sdk/` 是可发布的 npm 包，`demo/` 是独立的 Vite 演示工程，两者通过 npm workspaces 关联，互不污染。

```text
nexus/
├─ sdk/                      # 可发布 npm 包（xingshu-sdk）
│  ├─ src/                   # SDK 源码
│  ├─ tests/                 # 单元测试 + 浏览器验收用例 + fixtures（不进入 npm 包）
│  ├─ scripts/               # 构建、产物校验、浏览器冒烟脚本
│  ├─ README.md              # SDK 完整 API 与接入文档
│  ├─ package.json
│  ├─ tsconfig.json
│  ├─ tsup.config.ts
│  ├─ dist/                  # 构建产物（生成物）
│  └─ cesium-static/         # Cesium 静态资源（构建时生成）
├─ demo/                     # 独立演示工程（不进入 npm 包）
│  ├─ src/                   # Demo 源码
│  ├─ scripts/smoke.mjs      # Demo 浏览器冒烟
│  ├─ index.html
│  ├─ vite.config.ts
│  ├─ tsconfig.json
│  └─ package.json
├─ docs/
│  ├─ design/                # 原始设计文档
│  └─ DECISIONS.md           # 已确认决策与实现偏差
├─ scripts/
│  ├─ workspace.mjs          # 工作区任务编排（构建/启动/测试）
│  └─ deps.mjs               # npm workspaces 依赖路径解析
├─ package.json              # npm workspaces 与脚本编排
├─ package-lock.json         # npm 依赖锁文件
└─ .gitignore
```

## 隔离约定

- `sdk/package.json` 的 `files` 只包含 `dist`、`cesium-static`、`README.md`；`tests/`、`scripts/`、`demo/` 不会进入 npm 包。
- Demo 不复制 SDK 源码，通过 `"xingshu-sdk": "*"` 依赖 npm workspace 中的 SDK；开发模式通过 Vite alias 直连 `sdk/src` 获得 SDK 热更新，生产构建走 SDK 的 `dist` 产物，顺便验证真实打包结果。
- Cesium 静态资源只保存在 `sdk/cesium-static/`：
  - Demo 开发时由 Vite 中间件映射 `/cesium-static/*`；
  - Demo 构建时复制到 `demo/dist/cesium-static`；
  - Demo 源码目录中不重复存放几十 MB 的静态资源。
- SDK 自己的测试、夹具和浏览器验收脚本都在 `sdk/tests` 与 `sdk/scripts`；Demo 的冒烟脚本在 `demo/scripts`。
- 根目录 `scripts/workspace.mjs` 负责编排 `sdk` 与 `demo` 的构建和测试，不依赖全局 npm 命令在 PATH 中。

## 环境要求

- Node.js `>= 20.19`（Vite 8 要求；SDK 包自身运行要求可低至 Node 18）
- npm（随 Node.js 附带；仓库根使用 npm workspaces）
- 浏览器验收需要系统 Chrome 或 Edge（可用环境变量 `CHROME_PATH` 指定）

## 安装与启动

```bash
npm install

# 构建 SDK（生成 sdk/dist 与 sdk/cesium-static）
npm run build:sdk

# 启动 Demo 开发服务（http://127.0.0.1:5173/）
npm run dev

# 构建 SDK + Demo
npm run build

# 预览 Demo 构建产物（http://127.0.0.1:4173/）
npm run preview

# 可选：5000 实体性能基准
npm run benchmark

# 可选：真实数据性能基准（ArcGIS 地形 + 3D Tiles 示例数据，需联网）
npm run benchmark:real
```

Demo 是四级目录的 Cesium Method Atlas：左侧按「分类 → 挂载模块 → 实体类型 → 方法」下钻，例如 `地图内容 → map.entity → map.entity.point → map.entity.point.add`；图层等扁平模块则直接到 `map.layer → map.layer.add`。目录第一项「地图核心」把「初始化地图」与「地图核心」合并为一个分类（包含 `createMap` 与 `map` 两个模块），其中 `createMap.init` 也是首次打开路由地址时的默认入口：4 个开箱预设、56 个末级字段逐项展示（createMap 5 个入口、MapConfig 5 个字段、Cesium.Viewer 48 个选项），40 个字段可视化可改，14 个实例注入字段明确标为代码接入；每项都有类型、默认值、说明和风险提示，并实时生成代码。配置 / 表单页会暂停地图渲染循环，应用成功后自动切到无业务对象的纯地球全景；从点等普通示例切回初始化地图时，会销毁旧 Viewer 并按当前已生效配置重建纯地球；校验、安全重建与失败恢复仍保留。Demo 的默认底图瓦片、高程与示例资源地址统一来自可编辑的 [demo/public/config.js](demo/public/config.js)。当前共 4 大分类、21 个模块、34 个类型分组（17 Entity + 17 Primitive）、376 个方法条目（375 个可运行方法示例 + 1 个初始化向导）。每个普通方法都有独立代码、签名与返回值、覆盖场景、完整入参表（含嵌套字段、类型、必填与默认值）。**17 个实体类型（point / polyline / polygon / billboard / label / model / box / cylinder / ellipse / ellipsoid / corridor / rectangle / wall / polylineVolume / plane / path / particleSystem）已统一方法集**：每类都有 `add` / `update` / `get` / `has` / `listByLayer` / `setSelfVisible` / `changeLayer` / `remove` 共 8 个示例（particleSystem 另有 `setParticleUpdateCallback`）。所有 `add` 都一次绘制 7 个不同样式的可见对象 + 1 个隐藏对照；所有 `update` 都演示左右两组位置/样式替换与三参类型重载等 4 个更新剧本；其余通用方法也各绘制 3~4 个不同样式对象。**17 个 Primitive 类型也统一为同一组 8 个方法**（add / update / get / has / listByLayer / setSelfVisible / changeLayer / remove，particleSystem 另有 setParticleUpdateCallback），共 137 个条目；所有 Primitive 的 `add` 都在一次 `map.batch(() => { ... })` 中批量创建 7 个不同颜色 / 位置 / 样式的可见对象 + 1 个隐藏对照，并演示 update / get / has / listByLayer / 显隐 / 跨图层 / remove，入参表按 primitive 管线真实可用字段裁剪。点示例 `map.entity.point.add` 保留 10 个不同参数的点与 9 个使用场景；表单模式展示带行号和语法着色的示例入参 JSON 以及入参结构表，并支持复制 JSON；初始化模式是配置向导。普通示例的右侧是可编辑的 CodeMirror 代码实验室，初始化模式为只读生成代码。目录顶部可按方法路径、字段或场景搜索。坐标选点、错误处理、还原、初始化向导专项验收与全量冒烟验证仍保留。参见 [demo/README.md](demo/README.md)。

## 测试

```bash
npm run test:all      # SDK 全量检查 + Demo 构建 + Demo 浏览器冒烟 + 初始化向导专项验收
npm run test:sdk      # 仅 SDK：类型检查/单测/构建/产物校验/浏览器验收
npm run test:demo     # 构建 SDK + Demo + Demo 浏览器冒烟 + 初始化向导专项验收
npm run check:init    # 仅跑初始化向导专项验收（需先构建 demo/dist）
npm run benchmark     # 5000 混合实体 + 真实地形/3D Tiles 的创建/显隐/拾取/导出计时（地形不可用时回退椭球）
npm run benchmark:real # 同上，但要求真实地形与 3D Tiles 内容必须加载成功
```

SDK 全量检查包含：TypeScript 严格检查、Vitest 单元测试、产物与静态资源校验、打包链路浏览器验收（IIFE/ESM）、核心功能浏览器验收（图层、实体、Primitive、Tileset、DataSource、拾取、同步、销毁等）。

## SDK 接入

SDK 的完整使用方法、API、同步协议与限制见 [sdk/README.md](sdk/README.md)。

```ts
import { createMap } from 'xingshu-sdk'

const map = await createMap({
  container: 'cesiumContainer',
  clientId: 'client-A',
  cesiumBaseUrl: '/cesium-static/',
})

const layerId = map.layer.add({ name: '演示图层' })
map.entity.point({
  layerId,
  position: [0, 0, 0],
  style: { pixelSize: 12, color: '#4f8cff' },
})
```

## 决策记录

- [docs/DECISIONS.md](docs/DECISIONS.md)：已确认需求、相对原设计的调整与当前限制
- [docs/design/01-overview-architecture.md](docs/design/01-overview-architecture.md)
- [docs/design/02-modules-types.md](docs/design/02-modules-types.md)
- [docs/design/03-events-sync.md](docs/design/03-events-sync.md)
- [docs/design/04-milestones-build.md](docs/design/04-milestones-build.md)
