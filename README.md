# 星枢 Cesium SDK 工作区

本仓库采用 `sdk` + `demo` 的隔离结构：`sdk/` 是可发布的 npm 包，`demo/` 是独立的 Vite 演示工程，两者通过 pnpm workspace 关联，互不污染。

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
├─ scripts/workspace.mjs     # 工作区任务编排（构建/启动/测试）
├─ package.json              # workspace 脚本编排
├─ pnpm-workspace.yaml
├─ pnpm-lock.yaml
└─ .gitignore
```

## 隔离约定

- `sdk/package.json` 的 `files` 只包含 `dist`、`cesium-static`、`README.md`；`tests/`、`scripts/`、`demo/` 不会进入 npm 包。
- Demo 不复制 SDK 源码，通过 `"xingshu-sdk": "workspace:*"` 依赖 SDK；开发模式通过 Vite alias 直连 `sdk/src` 获得 SDK 热更新，生产构建走 SDK 的 `dist` 产物，顺便验证真实打包结果。
- Cesium 静态资源只保存在 `sdk/cesium-static/`：
  - Demo 开发时由 Vite 中间件映射 `/cesium-static/*`；
  - Demo 构建时复制到 `demo/dist/cesium-static`；
  - Demo 源码目录中不重复存放几十 MB 的静态资源。
- SDK 自己的测试、夹具和浏览器验收脚本都在 `sdk/tests` 与 `sdk/scripts`；Demo 的冒烟脚本在 `demo/scripts`。
- 根目录 `scripts/workspace.mjs` 负责编排 `sdk` 与 `demo` 的构建和测试，不依赖全局 pnpm 命令在 PATH 中。

## 环境要求

- Node.js `>= 20.19`（Vite 8 要求；SDK 包自身运行要求可低至 Node 18）
- pnpm（仓库根使用 pnpm workspace）
- 浏览器验收需要系统 Chrome 或 Edge（可用环境变量 `CHROME_PATH` 指定）

## 安装与启动

```bash
pnpm install

# 构建 SDK（生成 sdk/dist 与 sdk/cesium-static）
pnpm build:sdk

# 启动 Demo 开发服务（http://127.0.0.1:5173/）
pnpm dev

# 构建 SDK + Demo
pnpm build

# 预览 Demo 构建产物（http://127.0.0.1:4173/）
pnpm preview

# 可选：5000 实体性能基准
pnpm benchmark

# 可选：真实数据性能基准（ArcGIS 地形 + 3D Tiles 示例数据，需联网）
pnpm benchmark:real
```

Demo 页面把“端 A（操作端）”和“端 B（同步端）”并排展示：在 A 端加图层、加对象、改显隐/删除/切主图层，B 端通过 `onChange → applyChange` 实时同步。参见 [demo/README.md](demo/README.md)。

## 测试

```bash
pnpm test:all      # SDK 全量检查 + Demo 构建 + Demo 浏览器冒烟
pnpm test:sdk      # 仅 SDK：类型检查/单测/构建/产物校验/浏览器验收
pnpm test:demo     # 构建 SDK + Demo + Demo 浏览器冒烟
pnpm benchmark     # 5000 混合实体 + 真实地形/3D Tiles 的创建/显隐/拾取/导出计时（地形不可用时回退椭球）
pnpm benchmark:real # 同上，但要求真实地形与 3D Tiles 内容必须加载成功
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

const layerId = map.layer.add({ name: '业务图层' })
map.entity.point({
  layerId,
  position: [116.391, 39.907, 0],
  style: { pixelSize: 12, color: '#4f8cff' },
})
```

## 决策记录

- [docs/DECISIONS.md](docs/DECISIONS.md)：已确认需求、相对原设计的调整与当前限制
- [docs/design/01-overview-architecture.md](docs/design/01-overview-architecture.md)
- [docs/design/02-modules-types.md](docs/design/02-modules-types.md)
- [docs/design/03-events-sync.md](docs/design/03-events-sync.md)
- [docs/design/04-milestones-build.md](docs/design/04-milestones-build.md)
