## 8. 事件体系【已确认】

### 8.1 订阅入口
- 统一入口 `map.on("entity:add", cb)` 便于全局同步监听。
- 分模块入口 `map.entity.on("add", cb)` 便于模块内订阅。
- 分模块是统一入口的聚合视图。
- `map.onAny(cb)` 收全量；`sceneEvent`/`mouseEvent`/`raw` 不纳入 `onAny` 默认通道。

### 8.2 事件命名
`{module}:{action}`；`{module}:*` 为模块汇总通道。

| 模块 | action |
|---|---|
| entity / primitive / tileset / dataSource | `add` `remove` `update` `layerChange` `selfVisibleChange` `visibilityChange` `batchAdd` `batchRemove` |
| layer | `add` `remove` `rename` `visibilityChange` `mainChange` `clear` `moveUp` `moveDown` `metaChange` `moveEntity` |
| imagery / terrain / skybox / lighting / postProcess | `add` `remove` `update` `change` |
| camera / clock | `change` |
| sceneEvent | 按 Cesium 场景事件透传 |

### 8.3 payload 结构
`{ module, action, id?, type?, snapshot?, timestamp }`，强制可序列化，不携带 Cesium 对象。

### 8.4 全局监听
`map.onAny(cb)` 一次监听所有模块所有操作；`sceneEvent` 不纳入 `onAny` 默认通道；`mouseEvent` 不纳入 `onAny`；`raw` 不 emit 管理类事件。

### 8.5 节流
`cameraChangeThrottleMs`、`clockChangeThrottleMs` 走 `setConfig`，默认 0（不节流）。

### 8.6 批量
`map.batch(fn)` 包裹，批量期间各 Manager emit 被 EventBus 拦截进 buffer，结束后按模块+action 聚合为 `batchAdd`/`batchRemove` 一次 emit。

### 8.7 事件时机
只 emit after（操作完成后），payload 带 snapshot。不做 before/cancelable。

### 8.8 事件顺序
删除：先从图层集合移除，再触发 `entity:remove`；回调里 `get` 返回 `null`，快照由事件参数给。

---

## 9. 关键流程时序

### 9.1 初始化

```text
new Map(options):
  同步：Config / EventBus / PendingQueue / Serializer / MapperRegistry
        LayerManager / EntityRegistry / 各 Manager / mouseEvent / utils / raw
        同步创建默认 LayerRecord（不依赖 Viewer），设为主图层
  异步：createViewer(container, cesiumBaseUrl, viewerOptions)
        viewer ready → 为默认图层绑定 EntityLayerAdapter
                    → PendingQueue.flush()
                    → emit "map:ready"
                    → resolve ready()
  返回 map（同步）
```

### 9.2 实体创建

```text
map.entity.point(options):
  → 路由到 PointManager.create
  → id = options.id ?? generateId()
  → 重复 id → 报错取消
  → layerId 解析：空/null/undefined/"" → 主图层；不存在 → warn 回退主图层
  → 构造 PointDescriptor（含 layerId、selfVisible、style、position、meta）
  → 登记描述集合，加入图层实体引用
  → 入队：ready 后 Mapper.toCesium → CustomDataSource.entities.add
  → emit "entity:add"（携带 descriptor）
  → 立即返回 id
```

### 9.3 图层显隐

```text
map.layer.setVisible(layerId, false):
  → LayerRecord.visible = false
  → 入队：ready 后 LayerAdapter.setVisible(layerId, false)
  → emit "layer:visibilityChange" { layerId, visible: false }
  → 实体自身 show 不改写
```

### 9.4 实体删除

```text
map.entity.remove(id):
  → 从所属图层实体集合移除
  → 删除描述、释放 id
  → 入队：ready 后 Mapper.dispose → Cesium remove
  → emit "entity:remove"（携带删除前快照）
```

### 9.5 跨图层移动

```text
map.layer.moveEntity(entityId, targetLayerId):
  → 校验目标图层存在（不存在 warn 回退主图层）
  → 更新 descriptor.layerId
  → 源图层集合移除、目标图层集合加入
  → 入队：Cesium 对象从源 DataSource 移到目标 DataSource，按目标图层规则重算可见性
  → emit "entity:layerChange"
  → selfVisible 保留
```

### 9.6 主图层切换

```text
map.layer.setMain(layerId):
  → 校验存在
  → 原子切换 _mainLayerId
  → emit "layer:mainChange" { oldMain, newMain }
  → 后续新增读取“调用时刻”的主图层
```

### 9.7 图层删除/清空

```text
map.layer.remove(layerId):
  → 主图层抛错；只剩一个图层拒绝
  → 级联：遍历该图层实体调 entityRegistry.remove（触发各实体 remove 事件）
  → 移除 LayerRecord、适配器
  → emit "layer:remove"

map.layer.clear(layerId):
  → 遍历该图层实体调 entityRegistry.remove
  → 图层保留
  → emit "layer:clear"
  → 不发额外图层级通知
```

### 9.8 批量操作

```text
map.batch(fn):
  → _batching = true，buffer 开启
  → fn() 内各 emit 被拦截进 buffer
  → finally：_batching = false，按模块+action 聚合 emit batchAdd/batchRemove
```

### 9.9 销毁

```text
map.destroy():
  → 已销毁则日志报错返回
  → PendingQueue.clear()
  → EventBus.clear()
  → LayerManager / EntityRegistry / 各 Manager 清理
  → viewer.destroy()
  → _destroyed = true
  → 销毁后任何方法调用日志报错
```

### 9.10 场景同步

见第 10 节。

---

## 10. 场景同步方案【已确认】

### 10.1 A 端（发送）

```ts
map.onAny(payload => {
  if (!["entity","primitive","tileset","dataSource","layer","camera","clock"].includes(payload.module)) return
  if (!payload.snapshot) return
  const str = serializer.serializeEvent(payload)
  backend.send(str)
})
```

### 10.2 B 端（接收）

```ts
backend.onMessage(str => {
  const payload = serializer.deserializeEvent(str)
  switch (payload.module) {
    case "layer":
      // add → layerManager._applyRemoteLayer(snapshot)
      // remove → layerManager.remove(id)
      // visibilityChange → layerManager.setVisible(id, visible)
      // rename → layerManager.rename(...)
      // mainChange → layerManager.setMain(newMain)
      break
    case "entity":
    case "primitive":
    case "tileset":
    case "dataSource":
      // add → entityRegistry.fromDescriptor(snapshot)
      // remove → entityRegistry.remove(id)
      // update → entityRegistry.update(id, snapshot)
      // layerChange → entityRegistry.changeLayer(...)
      // selfVisibleChange → entityRegistry.setSelfVisible(...)
      break
    case "camera": cameraManager.setView(payload.snapshot); break
    case "clock": clockManager.set(payload.snapshot); break
  }
})
```

### 10.3 约束
- 按消息到达顺序串行处理。
- `batchAdd` 展开为逐个创建，但只 emit 一次聚合事件。
- 标牌/广告牌内置样式不含自定义 DOM，保证可序列化闭环。
- 只序列化描述模型，不序列化 Cesium 运行时对象；恢复时按描述重建 Cesium 对象。
- 游离 raw 实体不进入同步。

---

## 11. 多实例与销毁【已确认】
- 一实例一地球；图层 id、实体 id 唯一性实例内。
- 每个 Map 实例闭包持有全部依赖；工具纯函数模块级共享。
- 事件按实例隔离；配置隔离。
- `destroy()` 同步取消排队操作、取消所有订阅、清理实体、销毁 Viewer；已持有 id 全部失效；销毁后调任何方法日志报错。
- `getViewer()` 返回原生 Viewer，标注为逃生通道，直接操作产生的对象不纳入框架管理。

---