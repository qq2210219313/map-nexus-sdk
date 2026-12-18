# 星枢 Cesium SDK Demo

独立的 Vite + TypeScript 演示工程，依赖 workspace 中的 `xingshu-sdk`。

## 启动

```bash
# 仓库根目录执行
pnpm install
pnpm build:sdk   # 首次需要生成 SDK 产物与 sdk/cesium-static
pnpm dev         # http://127.0.0.1:5173/
```

开发模式下 Vite 将 `xingshu-sdk` alias 到 `../sdk/src/index.ts`，修改 SDK 源码会直接热更新。生产构建和部署走 SDK 的包产物：

```bash
pnpm build:demo  # 生成 demo/dist（含复制进去的 cesium-static）
pnpm preview     # http://127.0.0.1:4173/
```

## 功能

- **双图同步**：A 端（操作端）的所有内容变更通过 `exportState → importState` 建立基线，之后经 `onChange → applyChange` 同步到 B 端
- **图层**：新增、设为主图层、显隐切换、删除（主图层/最后一个图层按钮禁用）
- **聚合**：可切换主图层聚合（EntityCluster），并同步到 B 端
- **对象**：添加点、线、面、标牌、图标、盒体；切换自身显隐、删除、定位
- **对象列表**：显示 A 端所有图层的对象，可定位/删除
- **拾取**：点击 A 或 B 地图对象，调用 `mouseEvent.pick` 并展示结果
- **同步日志**：显示最近收到的 `ChangeMessage`，并统计已应用条数
- **清空主图层**：在 `map.batch` 中清空，演示批量删除聚合

相机不在 SDK 的内容同步范围内；Demo 中点击“定位”时会同时设置两端相机，仅用于演示方便。

## 冒烟测试

```bash
pnpm build:demo
pnpm smoke
```

冒烟脚本会启动本地静态服务，用系统 Chrome/Edge 打开 Demo，验证双图渲染、A/B 对象数量与主图层一致，并点击“点”按钮确认新增对象同步到两端，最后截图到 `demo/artifacts/demo.png`。
