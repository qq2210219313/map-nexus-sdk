import { param, withStage } from './core'
import type { MethodSeed, ParamDoc } from './types'

const POINT_STYLE_PARAMS: ParamDoc[] = [
  param('options.style.pixelSize', 'number', '点的屏幕像素直径；不随相机距离自动缩小。', false, '8'),
  param('options.style.color', 'string（#RRGGBB / #RRGGBBAA）', '填充色；使用 8 位十六进制可以观察透明叠加。', false, "'#ffffff'"),
  param('options.style.outlineColor', 'string（#RRGGBB / #RRGGBBAA）', '外圈描边颜色。', false, "'#000000'"),
  param('options.style.outlineWidth', 'number', '外圈描边宽度（像素）。', false, '1'),
  param(
    'options.style.heightReference',
    "'none' | 'clampToGround' | 'relativeToGround'",
    '高度基准：none 使用 position 的绝对高度；clampToGround 贴地忽略高度；relativeToGround 把 position.height 当作离地高度。',
    false,
    "'none'",
  ),
  param('options.style.disableDepthTestDistance', 'number', '相机距离小于该值（米）时关闭深度测试，点可穿透地面和模型显示。', false, '0'),
  param(
    'options.style.scaleByDistance',
    '{ nearValue: number; near: number; far: number; farValue: number }',
    '随相机距离缩放。near / far 是距离（米），nearValue / farValue 是对应缩放倍数。',
    false,
    '不缩放',
  ),
  param(
    'options.style.distanceDisplayCondition',
    '{ near: number; far: number }',
    '距离显示区间（米）；在此区间外不渲染。',
    false,
    '始终显示',
  ),
]

const POINT_ADD: MethodSeed = {
  id: 'map.entity.point.add',
  signature: 'map.entity.point(options): string',
  title: '创建点',
  summary: '用 10 个不同参数的点配合中文标签，看全 PointStyle 的 8 个字段与全部创建入口。',
  description:
    '示例只在 ORIGIN 上方绘制 10 个不同参数的点，不再叠加背景底板、装饰折线或后处理；每个点旁边的中文标签说明它突出的参数：像素大小、颜色透明度、描边宽度、距离缩放、距离显示区间、贴地与相对地面、关闭深度测试以及隐藏。PointStyle 的 pixelSize / color / outlineColor / outlineWidth / heightReference / disableDepthTestDistance / scaleByDistance / distanceDisplayCondition 全部出现；另有数组与对象两种 position、layerId、selfVisible、meta 的写法。下方参数表列出嵌套字段、类型、必填性与默认值。',
  returns: 'string — 新点的唯一 id。若同时传入 id，可用 map.entity.get(id) 立即读回归一化后的 descriptor。',
  params: [
    param('options', 'PointCreateOptions', '创建点所需的完整配置对象。', true),
    param('options.id', 'string', '对象唯一 id；省略时由 SDK 自动生成。重复 id 会抛出错误。', false, '自动生成'),
    param('options.position', '[lng, lat, height?] | { lng, lat, height? }', '点的经纬高；数组为 [经度, 纬度, 高度(米)]，对象为 { lng, lat, height? }，可混用。', true),
    param('options.style', 'PointStyle', '点的样式；可省略，省略时使用 SDK 默认样式。', false, '默认样式'),
    ...POINT_STYLE_PARAMS,
    param('options.layerId', 'string', '绑定的图层 id；省略时进入当前主图层，不存在的图层会警告并回退主图层。', false, '主图层'),
    param('options.selfVisible', 'boolean', '对象自身显隐；独立于图层显隐，可在创建时直接隐藏。', false, 'true'),
    param('options.meta', 'JsonValue', '任意可 JSON 序列化的业务元数据；会随 get / exportState 返回。', false, 'undefined'),
  ],
  scenarios: [
    '基础点样式',
    'PointStyle 全字段',
    '像素尺寸 / 颜色 / 描边',
    'position 数组与对象',
    'layerId / selfVisible / meta',
    'heightReference 三种',
    'scaleByDistance',
    'distanceDisplayCondition',
    'disableDepthTestDistance',
  ],
  code: withStage(`
const addPoint = (id, dx, dy, note, style, extra = {}) => {
  map.entity.point({
    id,
    layerId: map.layer.getMain(),
    position: { lng: ORIGIN.lng + dx, lat: ORIGIN.lat + dy, height: 70 },
    style: {
      pixelSize: 24,
      color: '#5ee8ff',
      outlineColor: '#ffffff',
      outlineWidth: 3,
      heightReference: 'none',
      ...style,
    },
    selfVisible: true,
    meta: { case: id },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0065, '#d8f8ff')
}

/* 每个点只突出一个参数，两行中文标签说明差异 */
addPoint('atlas-param-basic', -0.020, 0.030, '基础样式\\npixelSize 24', {}, { position: at(-0.020, 0.030, 70) })
addPoint('atlas-param-alpha', 0, 0.030, '半透明填充\\ncolor #ff6ec7aa', { pixelSize: 36, color: '#ff6ec7aa' })
addPoint('atlas-param-size', 0.020, 0.030, '大像素\\npixelSize 52', { pixelSize: 52, color: '#5df2b3' })

addPoint('atlas-param-outline', -0.020, 0.012, '粗描边\\noutlineWidth 7', { color: '#7b61ff', outlineColor: '#ffcf70', outlineWidth: 7 })
addPoint('atlas-param-scale', 0, 0.012, '距离缩放\\nscaleByDistance', { scaleByDistance: { near: 1800, nearValue: 1.8, far: 8000, farValue: 0.55 } })
addPoint('atlas-param-ddc', 0.020, 0.012, '距离显示\\n0–30000 米', { distanceDisplayCondition: { near: 0, far: 30000 } })

addPoint('atlas-param-clamp', -0.020, -0.006, '贴地\\nclampToGround', { color: '#ffcf70', heightReference: 'clampToGround' })
addPoint('atlas-param-relative', 0, -0.006, '相对地面\\nrelativeToGround', { color: '#5df2b3', heightReference: 'relativeToGround' })
addPoint('atlas-param-depth', 0.020, -0.006, '关闭深度测试\\n50000000', { color: '#ff6ec7', pixelSize: 34, disableDepthTestDistance: 50000000 })

addPoint('atlas-param-hidden', 0, -0.016, '已隐藏\\nselfVisible false', { pixelSize: 34 }, { selfVisible: false })

log('已创建点：' + map.entity.listByLayer(map.layer.getMain()).filter((item) => item.type === 'entity:point').length + ' 个（含 1 个隐藏点）')
log('PointStyle 字段：' + Object.keys(map.entity.get('atlas-param-basic').style).join(' / '))
log('meta 可读回：' + JSON.stringify(map.entity.get('atlas-param-scale').meta))`, 6000, -52),
}

const UPDATE: MethodSeed = {
  id: 'map.entity.point.update',
  signature: 'map.entity.update(id, patch) / map.entity.update(id, type, patch)',
  title: '更新点',
  summary: '同屏 5 个点演示 5 种更新：只移位置、类型重载换样式 + meta、只换样式、只写 meta、再次更新并观察旧字段回默认。',
  description:
    '一次创建 5 个不同颜色的点，再分别演示：① update(id, patch) 只更新 position；② update(id, "entity:point", patch) 类型重载整体替换 style、position 并写入 meta；③ 只换 style；④ 只写 meta（外观不变）；⑤ 再次用类型重载替换成 50px 金色，观察未写的 outlineColor / outlineWidth 回默认。注意 style 是整块替换，id / type / layerId 不在 patch 内，不能通过 update 更改。',
  returns: 'void。更新成功后可立即 get 读回，事件总线会发出 entity:update。',
  params: [
    param('id', 'string', '要更新的对象 id。', true),
    param('patchOrType', 'EntityUpdatePatch | EntityType', '二参重载中传 patch；三参重载中传实体类型，如 entity:point，用于获得类型推断也可做运行时校验。', true),
    param('patch', 'EntityUpdatePatch', '三参重载中的更新补丁；二参重载时就是第二个参数。', true),
    param('patch.position', 'PositionInput', '新坐标；只更新位置时其余字段保持不变。'),
    param('patch.style', 'PointStyle', '整块替换样式，不是浅合并。完整 8 个字段与 add 的 PointStyle 相同。'),
    param('patch.positions', 'PositionInput[]', '线 / 面等几何类型的坐标补丁；点类型不使用。'),
    param('patch.samples', 'TimePositionSampleInput[]', 'path 的轨迹采样补丁；点类型不使用。'),
    param('patch.meta', 'JsonValue', '替换业务元数据；传 null 可清空。'),
  ],
  scenarios: ['只更新 position', '整块替换 style', '带 entity:point 的类型重载', '只写 meta', '读回验证', '旧样式字段回默认', '连续再次更新'],
  code: withStage(`const base = (id, dx, color, size) =>
  map.entity.point({ id, position: at(dx, 0, 40), style: { pixelSize: size, color, outlineColor: '#ffffff', outlineWidth: 2 } })

const a = 'atlas-update-a'
const b = 'atlas-update-b'
const c = 'atlas-update-c'
const d = 'atlas-update-d'
const e = 'atlas-update-e'

base(a, -0.024, '#5ee8ff', 18)
base(b, -0.012, '#a78bfa', 18)
base(c, 0, '#ffcf70', 18)
base(d, 0.012, '#5df2b3', 18)
base(e, 0.024, '#ff6ec7', 18)

caption(a + '-label', '① 只更新 position\\n→ 上移', -0.024, -0.005, '#c9f7ff')
caption(b + '-label', '② 类型重载\\nstyle + meta', -0.012, -0.005, '#ffc9e9')
caption(c + '-label', '③ 只更新 style\\n32px 青绿', 0, -0.005, '#ffe2a6')
caption(d + '-label', '④ 只写 meta\\n外观不变', 0.012, -0.005, '#c9fff0')
caption(e + '-label', '⑤ 再次更新\\n50px 金 · 描边默认', 0.024, -0.005, '#ffd3ef')

// ① 二参：只移动位置，样式保持
map.entity.update(a, { position: at(-0.024, 0.010, 240) })

// ② 三参：类型重载；style 整块替换并追加 meta
map.entity.update(b, 'entity:point', {
  position: at(-0.012, 0.008, 160),
  style: { pixelSize: 42, color: '#ff6ec7', outlineColor: '#fff3fc', outlineWidth: 4 },
  meta: { revision: 2, changed: 'style + position + meta' },
})

// ③ 只写 style：新 patch 覆盖旧样式（其余字段按默认行为）
map.entity.update(c, { style: { pixelSize: 32, color: '#5df2b3', outlineColor: '#ffffff', outlineWidth: 3 } })

// ④ 只写 meta：外观不变，仍可读回
map.entity.update(d, { meta: { revision: 1, changed: 'meta only' } })

// ⑤ 再次用类型重载：50px 金色，未写的 outlineColor / outlineWidth 回默认
map.entity.update(e, 'entity:point', { style: { pixelSize: 50, color: '#ffcf70' } })

const bInfo = map.entity.get(b, 'entity:point')
log('update 后 pixelSize=' + bInfo.style.pixelSize + '，height=' + bInfo.position.height)
log('meta(b)=' + JSON.stringify(bInfo.meta) + '；meta(d)=' + JSON.stringify(map.entity.get(d).meta))
log('e 未写 outlineWidth → ' + map.entity.get(e).style.outlineWidth)
caption('atlas-update-note', 'style 整块替换：未出现在新 style 里的旧字段回默认', 0, -0.026, '#ffe7b0')`),
}

const GET: MethodSeed = {
  id: 'map.entity.point.get',
  signature: 'map.entity.get(id, type?): EntityInfo | null',
  title: '读取点',
  summary: '同屏 3 个不同样式的点，分别用无类型与 entity:point 重载读取，并检查不存在的 id 返回 null。',
  description:
    '先绘制 3 个大小与颜色不同的点，再分别用 get(id) 与 get(id, "entity:point") 读回其中一个并打日志。get 返回描述模型而不是 Cesium 原生对象：包含 id、type、layerId、position、style、selfVisible、meta。传入 entity:point 可把 style 类型收窄为 PointStyle；不存在的 id 返回 null 而不是抛错。',
  returns: 'EntityInfo<PointStyle> | null — 命中时返回克隆后的描述对象，否则为 null。',
  params: [
    param('id', 'string', '要查询的对象 id。', true),
    param('type', 'EntityType', '可选的类型收窄；传 entity:point 时返回值的 style 被推断为 PointStyle。', false, '不限定类型'),
  ],
  scenarios: ['按 id 读取', '带 entity:point 类型推断', '返回描述模型而非 Cesium 对象', '不存在的 id 返回 null', '3 种样式同屏对照'],
  code: withStage(`const a = map.entity.point({
  id: 'atlas-get-point-a',
  position: at(-0.016, 0.004, 120),
  style: { pixelSize: 24, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 },
  meta: { source: 'method-atlas', index: 1 },
})
const b = map.entity.point({
  id: 'atlas-get-point-b',
  position: at(0, 0.004, 160),
  style: { pixelSize: 38, color: '#ffcf70', outlineColor: '#fff3d0', outlineWidth: 4 },
  meta: { source: 'method-atlas', index: 2 },
})
const c = map.entity.point({
  id: 'atlas-get-point-c',
  position: at(0.016, 0.004, 120),
  style: { pixelSize: 26, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 2 },
  meta: { source: 'method-atlas', index: 3 },
})

const anyInfo = map.entity.get(a)
const pointInfo = map.entity.get(b, 'entity:point')
const missing = map.entity.get('atlas-does-not-exist')

log('id=' + anyInfo.id + '，type=' + pointInfo.type + '，height=' + pointInfo.position.height)
log('layerId=' + pointInfo.layerId + '，meta=' + JSON.stringify(pointInfo.meta))
log('c 的 pixelSize=' + map.entity.get(c).style.pixelSize + '，不存在的 id → ' + missing)
caption('atlas-get-tag', '3 个不同样式的点：get 返回描述模型（克隆），不存在的 id 为 null', 0, -0.012, '#d5f8ff')`),
}

const HAS: MethodSeed = {
  id: 'map.entity.point.has',
  signature: 'map.entity.has(id): boolean',
  title: '判断点是否存在',
  summary: '同屏 3 个不同颜色的点，验证存在、删除中间一个后、从未创建三种状态，且 has 不会像 get 一样返回对象。',
  description:
    'has 是 O(1) 的存在性判断。示例创建两个点，先断言两者都为 true；删除其中一个后再读取 has，确认变成 false。它适用于幂等删除、避免重复创建或事件回放前的保护。',
  returns: 'boolean — 注册表中存在该 id 时为 true，否则为 false。',
  params: [param('id', 'string', '待检查的对象 id。', true)],
  scenarios: ['创建后为 true', 'remove 后为 false', '从未创建的 id 为 false', '跨类型共享 id 空间', '删除不影响其余对照点'],
  code: withStage(`map.entity.point({ id: 'atlas-has-keep-1', position: at(-0.015, 0, 80), style: { pixelSize: 30, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })
map.entity.point({ id: 'atlas-has-drop', position: at(0, 0, 80), style: { pixelSize: 30, color: '#ff6ec7', outlineColor: '#ffffff', outlineWidth: 2 } })
map.entity.point({ id: 'atlas-has-keep-2', position: at(0.015, 0, 80), style: { pixelSize: 30, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })

log('创建后 has(keep-1)=' + map.entity.has('atlas-has-keep-1') + '，has(drop)=' + map.entity.has('atlas-has-drop') + '，has(keep-2)=' + map.entity.has('atlas-has-keep-2'))
map.entity.remove('atlas-has-drop')
log('remove 后 has(drop)=' + map.entity.has('atlas-has-drop') + '，两侧对照仍为 true')
log('从未创建的 has(unknown)=' + map.entity.has('atlas-never-created'))
caption('atlas-has-tag', '删除中间的点：has 返回 false，左右两个不同颜色的点仍为 true', 0, -0.010, '#ffc9e9')`),
}

const LIST_BY_LAYER: MethodSeed = {
  id: 'map.entity.point.listByLayer',
  signature: 'map.entity.listByLayer(layerId): EntityInfo[]',
  title: '列出图层中的点',
  summary: '读取主图层的全部对象，再按 type 过滤出点，并展示跨图层隔离。',
  description:
    'listByLayer 返回该图层内所有类型的对象描述，而不仅是点。示例创建一个附加图层，放入 2 个点，再在主图层放入点与线；最后通过 type === "entity:point" 精确筛出点，并验证目标图层与主图层互不串扰。',
  returns: 'EntityInfo[] — 指定图层内所有对象的克隆列表；不存在的图层会抛错。',
  params: [param('layerId', 'string', '要列出对象的图层 id。', true)],
  scenarios: ['主图层对象列表', '额外图层对象列表', '按 type 过滤点', '多图层隔离'],
  code: withStage(`const extra = map.layer.add({ id: 'atlas-list-layer', name: '查询示例附加层' })
const main = map.layer.getMain()

map.entity.point({ id: 'atlas-list-main-1', position: at(-0.011, 0, 60), style: { pixelSize: 22, color: '#5ee8ff' } })
map.entity.point({ id: 'atlas-list-main-2', position: at(0, 0, 60), style: { pixelSize: 22, color: '#a78bfa' } })
map.entity.polyline({ id: 'atlas-list-line', positions: [at(-0.011, -0.008), at(0, -0.008), at(0.011, -0.008)], style: { width: 6, color: '#ffcf70' } })
map.entity.point({ id: 'atlas-list-extra-1', layerId: extra, position: at(0.011, 0, 60), style: { pixelSize: 22, color: '#5df2b3' } })
map.entity.point({ id: 'atlas-list-extra-2', layerId: extra, position: at(0.011, 0.006, 60), style: { pixelSize: 22, color: '#5df2b3' } })

const allInMain = map.entity.listByLayer(main)
const pointsInMain = allInMain.filter((item) => item.type === 'entity:point')
log('主图层对象 ' + allInMain.length + ' 个，其中点 ' + pointsInMain.length + ' 个：' + pointsInMain.map((item) => item.id).join(' / '))
log('附加图层的点：' + map.entity.listByLayer(extra).filter((item) => item.type === 'entity:point').length + ' 个')
caption('atlas-list-tag', '附加图层 listByLayer：2 个点', 0, -0.014, '#d5f8ff')`),
}

const SET_SELF_VISIBLE: MethodSeed = {
  id: 'map.entity.point.setSelfVisible',
  signature: 'map.entity.setSelfVisible(id, visible): void',
  title: '切换点自身显隐',
  summary: '同屏 5 个不同颜色的点，只隐藏第 2、4 个，不改变同图层其他点，也不改写图层的 visible 状态。',
  description:
    '同一图层放 5 个不同颜色的点。第 2、4 个调用 setSelfVisible(id, false) 隐藏，其余 3 个保持可见，再读回 selfVisible 验证。与 layer.hide 不同，这里不会关闭整个图层；图层的 visible 与对象数量都保持不变。',
  returns: 'void。只改变 selfVisible 与运行时展示，事件为 entity:visibilityChange。',
  params: [
    param('id', 'string', '要切换显隐的对象 id。', true),
    param('visible', 'boolean', 'true 显示、false 隐藏；必须为布尔值。', true),
  ],
  scenarios: ['隐藏 2 个点', '其余 3 个同层点不受影响', '图层 visible 保持 true', 'selfVisible 读回'],
  code: withStage(`for (let i = 0; i < 5; i += 1) {
  map.entity.point({ id: 'atlas-visible-' + i, position: at((i - 2) * 0.010, 0, 80), style: { pixelSize: 30, color: ['#5ee8ff', '#ff6ec7', '#ffcf70', '#a78bfa', '#5df2b3'][i], outlineColor: '#ffffff', outlineWidth: 2 } })
}
caption('atlas-visible-label-0', '显示：selfVisible = true', -0.020, -0.008, '#c9f7ff')
caption('atlas-visible-label-1', '隐藏：selfVisible = false', -0.010, -0.008, '#ffc9e9')
caption('atlas-visible-label-2', '显示：selfVisible = true', 0, -0.008, '#ffe2a6')
caption('atlas-visible-label-3', '隐藏：selfVisible = false', 0.010, -0.008, '#ffc9e9')
caption('atlas-visible-label-4', '显示：selfVisible = true', 0.020, -0.008, '#c9fff0')

map.entity.setSelfVisible('atlas-visible-1', false)
map.entity.setSelfVisible('atlas-visible-3', false)
log('隐藏后的 selfVisible：' + ['0', '1', '2', '3', '4'].map((i) => map.entity.get('atlas-visible-' + i).selfVisible).join(' / '))
log('图层 visible 仍为 ' + map.layer.get(map.layer.getMain()).visible + '，同层点数量=' + map.layer.getEntities(map.layer.getMain()).length)`),
}

const CHANGE_LAYER: MethodSeed = {
  id: 'map.entity.point.changeLayer',
  signature: 'map.entity.changeLayer(id, targetLayerId): void',
  title: '把点移到另一图层',
  summary: '同屏 3 个不同颜色的点，把其中 2 个迁到目标图层，验证图层归属、对象计数与元数据保留。',
  description:
    '创建“主图层”和“目标图层”，在主图层放 3 个不同颜色并带 meta 的点，再调用 changeLayer 把第 1、3 个迁到目标图层。迁移保留 id、position、style 与 meta，只改变 layerId；原图层对象数减二，目标图层加二，第 2 个仍留在主图层。',
  returns: 'void。目标图层不存在或 id 不存在时会抛错，原归属不变。',
  params: [
    param('id', 'string', '要迁移的对象 id。', true),
    param('targetLayerId', 'string', '目标图层 id；目标图层必须已存在。', true),
  ],
  scenarios: ['主图层 → 附加图层（2 个对象）', '保留 position / style / meta', '未迁移对象留在主图层', '原图层与目标图层计数变化'],
  code: withStage(`const main = map.layer.getMain()
const target = map.layer.add({ id: 'atlas-target-layer', name: '目标图层' })
const first = map.entity.point({
  id: 'atlas-migrating-point',
  layerId: main,
  position: at(-0.014, 0, 120),
  style: { pixelSize: 30, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 3 },
  meta: { owner: 'move-demo', index: 1 },
})
const stay = map.entity.point({
  id: 'atlas-migrating-point-stay',
  layerId: main,
  position: at(0, 0, 120),
  style: { pixelSize: 30, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 3 },
  meta: { owner: 'move-demo', index: 2 },
})
const third = map.entity.point({
  id: 'atlas-migrating-point-2',
  layerId: main,
  position: at(0.014, 0, 120),
  style: { pixelSize: 30, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 3 },
  meta: { owner: 'move-demo', index: 3 },
})

caption('atlas-change-tag', '第 1、3 个迁到目标图层；第 2 个留在主图层，meta 原样保留', 0, -0.012, '#d5f8ff')
log('迁移前 layerId=' + [first, third].map((id) => map.entity.get(id).layerId).join(' / '))
map.entity.changeLayer(first, target)
map.entity.changeLayer(third, target)
const moved = map.entity.get(first)
log('迁移后 layerId=' + [first, third].map((id) => map.entity.get(id).layerId).join(' / '))
log('未迁移对象 layerId=' + map.entity.get(stay).layerId + '，迁移后 meta=' + JSON.stringify(moved.meta))
log('主图层对象数=' + map.layer.getEntities(main).length + '，目标图层对象数=' + map.layer.getEntities(target).length)
log('迁移后 style 保持：pixelSize=' + moved.style.pixelSize + '，color=' + moved.style.color)`),
}

const REMOVE: MethodSeed = {
  id: 'map.entity.point.remove',
  signature: 'map.entity.remove(id): void',
  title: '删除点',
  summary: '同屏 3 个不同颜色的点，删除中间一个并读回 has / get / listByLayer，其余 2 个保留作为对照。',
  description:
    '创建 3 个不同颜色的点，记录删除前对象数，然后调用 remove 删除中间一个。删除后 has 为 false、get 返回 null、listByLayer 不再包含该 id；同图层的其余 2 个点保持不变。删除不存在的 id 会抛错，建议先用 has 判断。',
  returns: 'void。返回后注册表、图层引用和 Cesium 原生对象均已移除。',
  params: [param('id', 'string', '要删除的对象 id；不存在时会抛错。', true)],
  scenarios: ['删除指定点', 'has → false', 'get → null', 'listByLayer 不再包含', '其余 2 个不同颜色的点保留'],
  code: withStage(`map.entity.point({ id: 'atlas-remove-keep', position: at(-0.012, 0, 80), style: { pixelSize: 28, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })
map.entity.point({ id: 'atlas-remove-drop', position: at(0, 0, 80), style: { pixelSize: 28, color: '#ff6ec7', outlineColor: '#ffffff', outlineWidth: 2 } })
map.entity.point({ id: 'atlas-remove-keep-2', position: at(0.012, 0, 80), style: { pixelSize: 28, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })

const layerId = map.layer.getMain()
log('删除前对象数=' + map.layer.getEntities(layerId).length)
map.entity.remove('atlas-remove-drop')
log('删除后 has=' + map.entity.has('atlas-remove-drop') + '，get=' + map.entity.get('atlas-remove-drop'))
log('删除后对象数=' + map.layer.getEntities(layerId).length + '，保留=' + map.entity.has('atlas-remove-keep') + ' / ' + map.entity.has('atlas-remove-keep-2'))
caption('atlas-remove-tag', '删除中间的点：has 为 false，get 为 null；两侧不同颜色的点保留', 0, -0.012, '#ffc9e9')`),
}

export const POINT_METHODS: MethodSeed[] = [
  POINT_ADD,
  UPDATE,
  GET,
  HAS,
  LIST_BY_LAYER,
  SET_SELF_VISIBLE,
  CHANGE_LAYER,
  REMOVE,
]
