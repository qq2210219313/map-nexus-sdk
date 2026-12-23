import type { EntityOpsKit } from './entity-ops'
import { getOpsKit } from './entity-kits'

/**
 * Primitive 管线的变体目录。
 * 大多数类型与 entity 版同形，直接复用 entity 的绘制助手与更新剧本；
 * 只有 primitiveDefinitions 会拒绝或忽略的样式（fill:false、depthFailMaterial、zIndex 等）
 * 在这里换成该管线真实可用的变体。
 */

function replaceOnce(text: string, from: string, to: string, label: string): string {
  if (!text.includes(from)) throw new Error(`primitive kit 替换失败：${label}`)
  return text.replace(from, to)
}

/** Primitive 点只支持 heightReference:'none'，其余 7 个 PointStyle 字段都可用。 */
const PRIMITIVE_POINT_KIT: EntityOpsKit = {
  key: 'point',
  label: '点',
  styleName: 'PointStyle',
  geometry: 'position',
  helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.primitive.point({
    id,
    position: at(dx, dy, 120),
    style: { pixelSize: 24, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2, ...style },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
  variants: [
    { key: 'size', note: '像素大小：pixelSize 48', style: '{ pixelSize: 48 }' },
    { key: 'alpha', note: '半透明填充\ncolor #ff6ec7aa', style: "{ pixelSize: 36, color: '#ff6ec7aa' }" },
    { key: 'outline', note: '粗描边：outlineWidth 6', style: "{ pixelSize: 30, color: '#7b61ff', outlineColor: '#ffcf70', outlineWidth: 6 }" },
    { key: 'depth', note: '关闭深度测试\n50000000', style: "{ pixelSize: 34, color: '#ff6ec7', disableDepthTestDistance: 50000000 }" },
    { key: 'scale', note: '距离缩放\nscaleByDistance', style: '{ scaleByDistance: { near: 1800, nearValue: 1.8, far: 8000, farValue: 0.55 } }' },
    { key: 'distance', note: '距离显示\n0–30000 米', style: '{ distanceDisplayCondition: { near: 0, far: 30000 } }' },
    { key: 'small', note: '小像素：pixelSize 10', style: "{ pixelSize: 10, color: '#5df2b3', outlineWidth: 0 }" },
  ],
  hiddenStyle: "{ pixelSize: 26, color: '#ff6ec7' }",
  updateBody: `const a = 'atlas-point-up-a'
const b = 'atlas-point-up-b'
const c = 'atlas-point-up-c'
const d = 'atlas-point-up-d'
const e = 'atlas-point-up-e'

draw(a, '① 只更新 position\\n→ 上移', -0.024, -0.004, { pixelSize: 18, color: '#5ee8ff' })
draw(b, '② 类型重载\\nstyle + meta', -0.012, -0.004, { pixelSize: 18, color: '#a78bfa' })
draw(c, '③ 只更新 style\\n32px 青绿', 0, -0.004, { pixelSize: 18, color: '#ffcf70' })
draw(d, '④ 只写 meta\\n外观不变', 0.012, -0.004, { pixelSize: 18, color: '#5df2b3' })
draw(e, '⑤ 再次更新\\n50px 金 · 描边默认', 0.024, -0.004, { pixelSize: 18, color: '#ff6ec7' })

// ① 二参：只移动位置，样式保持
map.primitive.update(a, { position: at(-0.024, 0.010, 240) })

// ② 三参：类型重载；style 整块替换并追加 meta
map.primitive.update(b, 'primitive:point', {
  position: at(-0.012, 0.008, 160),
  style: { pixelSize: 42, color: '#ff6ec7', outlineColor: '#fff3fc', outlineWidth: 4 },
  meta: { revision: 2, changed: 'style + position + meta' },
})

// ③ 只写 style：新 patch 覆盖旧样式
map.primitive.update(c, { style: { pixelSize: 32, color: '#5df2b3', outlineColor: '#ffffff', outlineWidth: 3 } })

// ④ 只写 meta：外观不变，仍可读回
map.primitive.update(d, { meta: { revision: 1, changed: 'meta only' } })

// ⑤ 再次用类型重载：50px 金色，未写的 outlineColor / outlineWidth 回默认
map.primitive.update(e, 'primitive:point', { style: { pixelSize: 50, color: '#ffcf70' } })

const bInfo = map.primitive.get(b, 'primitive:point')
log('update 后 pixelSize=' + bInfo.style.pixelSize + '，height=' + bInfo.position.height)
log('meta(b)=' + JSON.stringify(bInfo.meta) + '；meta(d)=' + JSON.stringify(map.primitive.get(d).meta))
log('e 未写 outlineWidth → ' + map.primitive.get(e).style.outlineWidth)
caption('atlas-point-up-tag', 'style 整块替换：未出现在新 style 里的旧字段回默认', 0, -0.026, '#ffe7b0')`,
  updateSummary: '同屏 5 个 Primitive 点演示 5 种更新：只移位置、类型重载换样式 + meta、只换样式、只写 meta、再次更新观察旧字段回默认。',
  updateScenarios: ['只更新 position', '整块替换 style', '带 primitive:point 的类型重载', '只写 meta', '读回验证', '旧样式字段回默认', '连续再次更新'],
  getLogs: `log('style.pixelSize=' + typed.style.pixelSize + '，color=' + typed.style.color)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
}

const polylineBase = getOpsKit('polyline')
const PRIMITIVE_POLYLINE_KIT: EntityOpsKit = {
  ...polylineBase,
  variants: [
    { key: 'thin', note: '细线：width 2', style: '{ width: 2 }' },
    { key: 'wide', note: '粗线 + 暖色\nwidth 8', style: "{ width: 8, color: '#ffcf70' }" },
    { key: 'alpha', note: '半透明\ncolor #ff6ec780', style: "{ width: 10, color: '#ff6ec780' }" },
    { key: 'distance', note: '距离显隐 0–30000 米', style: "{ width: 5, color: '#a78bfa', distanceDisplayCondition: { near: 0, far: 30000 } }" },
    { key: 'clamp', note: '贴地：clampToGround true', style: "{ width: 5, color: '#e5fbff', clampToGround: true }" },
    { key: 'pink', note: '细粉线：width 3', style: "{ width: 3, color: '#ff6ec7' }" },
    { key: 'green', note: '超粗线：width 12', style: "{ width: 12, color: '#5df2b3' }" },
  ],
  updateBody: `const a = 'atlas-polyline-up-a'
const b = 'atlas-polyline-up-b'
const c = 'atlas-polyline-up-c'
const d = 'atlas-polyline-up-d'

draw(a, '① 只更新 positions：整体上移', -0.021, 0.002, { width: 3, color: '#5ee8ff' })
draw(b, '② 只更新 style：加粗换色', -0.007, 0.002, { width: 3, color: '#5ee8ff' })
draw(c, '③ 三参类型重载 + meta', 0.007, 0.002, { width: 3, color: '#5ee8ff' })
draw(d, '④ 再次 update：再次换样式', 0.021, 0.002, { width: 3, color: '#5ee8ff' })

// ① patch 只含 positions：其余字段保持
map.primitive.update(a, {
  positions: [at(-0.026, 0.009, 60), at(-0.021, 0.016, 260), at(-0.016, 0.009, 150)],
})

// ② patch 只含 style：整块替换，未写的字段回默认
map.primitive.update(b, { style: { width: 9, color: '#ff6ec7' } })

// ③ 三参类型重载：positions + style + meta
map.primitive.update(c, 'primitive:polyline', {
  positions: [at(0.002, 0.008, 80), at(0.007, 0.016, 280), at(0.012, 0.008, 120)],
  style: { width: 8, color: '#ffcf70', clampToGround: false },
  meta: { revision: 2, changed: 'positions + style + meta' },
})

// ④ 再更新一次：新的 patch 覆盖旧样式
map.primitive.update(d, { style: { width: 12, color: '#5df2b3' } })

const info = map.primitive.get(b, 'primitive:polyline')
log('update 后 width=' + info.style.width + '，color=' + info.style.color)
log('meta=' + JSON.stringify(map.primitive.get(c).meta))
caption('atlas-polyline-up-tag', 'style 整块替换：未写的字段回默认；primitive:polyline 不支持 depthFailMaterial / zIndex', 0, -0.014, '#ffe7b0')`,
  updateSummary: '4 个不同更新剧本：只换 positions、只换 style、三参类型重载 + meta、连续再次更新（primitive:polyline 只用它支持的 width / color / clampToGround / distanceDisplayCondition）。',
  updateScenarios: ['只更新 positions', '整块替换 style', '带 primitive:polyline 的类型重载', '写入 meta', '再次 update 覆盖旧样式'],
}

const polygonBase = getOpsKit('polygon')
const PRIMITIVE_POLYGON_KIT: EntityOpsKit = {
  ...polygonBase,
  variants: [
    { key: 'fill', note: '基础填充 + 轮廓', style: '{}' },
    { key: 'clamp', note: '贴地：clampToGround\n（贴地不能开 outline）', style: "{ heightReference: 'clampToGround', outline: false }" },
    { key: 'extruded', note: '拉伸体：height 10 → 220', style: '{ height: 10, extrudedHeight: 220 }' },
    { key: 'perposition', note: '每顶点独立高度\nperPositionHeight', style: "{ perPositionHeight: true, height: undefined, fillColor: '#a78bfa66' }" },
    { key: 'alpha', note: '低透明度填充\nfillColor #ff6ec733', style: "{ fillColor: '#ff6ec733', outlineColor: '#ff6ec7' }" },
    { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, fillColor: '#5df2b366' }" },
    { key: 'floating', note: '悬空拉伸：120 → 420 米', style: "{ height: 120, extrudedHeight: 420, fillColor: '#ffcf7055', outlineColor: '#ffe7b0' }" },
  ],
  updateBody: replaceOnce(
    replaceOnce(
      polygonBase.updateBody,
      "draw(d, '④ 再次 update：只留轮廓', 0.021, -0.004, { fillColor: '#5ee8ff55' })",
      "draw(d, '④ 再次 update：青绿悬空拉伸', 0.021, -0.004, { fillColor: '#5ee8ff55' })",
      'polygon draw(d)',
    ),
    `// ④ 再次更新：关闭填充，只留描边
map.entity.update(d, { style: { fill: false, outline: true, outlineColor: '#5df2b3', outlineWidth: 5 } })`,
    `// ④ 再次更新：青绿悬空拉伸（primitive:polygon 只支持填充，不能 fill:false）
map.entity.update(d, { style: { fill: true, fillColor: '#5df2b344', outline: true, outlineColor: '#5df2b3', outlineWidth: 5, height: 80, extrudedHeight: 260 } })`,
    'polygon update d',
  ),
  updateSummary: '4 个不同更新剧本：换顶点坐标、拉伸换色、perPositionHeight + meta、再次变为青绿悬空拉伸。',
  updateScenarios: ['只更新 positions', '整块替换 style', '带 primitive:polygon 的类型重载', 'perPositionHeight 顶点高度', '写入 meta', '再次 update 覆盖旧样式'],
}

const ellipseBase = getOpsKit('ellipse')
const PRIMITIVE_ELLIPSE_KIT: EntityOpsKit = {
  ...ellipseBase,
  variants: [
    { key: 'circle', note: '正圆：380 / 380', style: '{ semiMajorAxis: 380, semiMinorAxis: 380 }' },
    { key: 'flat', note: '扁椭圆：560 / 240', style: '{ semiMajorAxis: 560, semiMinorAxis: 240 }' },
    { key: 'rotated', note: '旋转 35°：rotation', style: '{ rotation: 35 }' },
    { key: 'extruded', note: '拉伸：extrudedHeight 220', style: '{ extrudedHeight: 220 }' },
    { key: 'alpha', note: '低透明粉 + 粗描边', style: "{ fillColor: '#ff6ec733', outlineColor: '#ff6ec7', outlineWidth: 5 }" },
    { key: 'clamp', note: '贴地圆盘：clampToGround\n（贴地不能开 outline）', style: "{ heightReference: 'clampToGround', outline: false }" },
    { key: 'floating', note: '悬空拉伸：160 → 340', style: "{ height: 160, extrudedHeight: 340, fillColor: '#a78bfa66', outlineColor: '#eee8ff' }" },
  ],
  updateBody: replaceOnce(
    replaceOnce(
      ellipseBase.updateBody,
      "draw(d, '④ 再次 update：只留青绿轮廓', 0.021, 0.002, {})",
      "draw(d, '④ 再次 update：青绿悬空椭圆', 0.021, 0.002, {})",
      'ellipse draw(d)',
    ),
    `// ④ 再次更新：只留轮廓
map.entity.update(d, {
  style: {
    semiMajorAxis: 420,
    semiMinorAxis: 240,
    fill: false,
    outline: true,
    outlineColor: '#5df2b3',
    outlineWidth: 5,
  },
})`,
    `// ④ 再次更新：青绿悬空椭圆（primitive:ellipse 只支持填充，不能 fill:false）
map.entity.update(d, {
  style: {
    semiMajorAxis: 420,
    semiMinorAxis: 240,
    fill: true,
    fillColor: '#5df2b355',
    outline: true,
    outlineColor: '#e1fff5',
    outlineWidth: 3,
    height: 120,
    extrudedHeight: 280,
  },
})`,
    'ellipse update d',
  ),
  updateSummary: '4 个不同更新剧本：抬高位置、旋转 + 暖色、正圆 + 拉伸 + meta、再次变为青绿悬空椭圆。',
  updateScenarios: ['只更新 position', '整块替换 style', '带 primitive:ellipse 的类型重载', 'rotation 与 extrudedHeight', '写入 meta', '再次 update 覆盖旧样式'],
}

const corridorBase = getOpsKit('corridor')
const PRIMITIVE_CORRIDOR_KIT: EntityOpsKit = {
  ...corridorBase,
  variants: [
    { key: 'narrow', note: '窄廊道：width 60', style: '{ width: 60 }' },
    { key: 'wide', note: '宽廊道：width 260', style: '{ width: 260 }' },
    { key: 'extruded', note: '拉伸：height 10 → 200', style: '{ height: 10, extrudedHeight: 200 }' },
    { key: 'alpha', note: '半透明粉 + 粉描边', style: "{ fillColor: '#ff6ec766', outlineColor: '#ff6ec7' }" },
    { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, fillColor: '#5df2b366' }" },
    { key: 'clamp', note: '贴地廊道：clampToGround\n（贴地不能开 outline）', style: "{ width: 180, heightReference: 'clampToGround', outline: false }" },
    { key: 'raised', note: '悬空拉伸：120 → 280', style: "{ height: 120, extrudedHeight: 280, fillColor: '#a78bfa66' }" },
  ],
}

const rectangleBase = getOpsKit('rectangle')
const PRIMITIVE_RECTANGLE_KIT: EntityOpsKit = {
  ...rectangleBase,
  variants: [
    { key: 'fill', note: '基础填充：四至坐标 + 紫蓝', style: '{}' },
    { key: 'clamp', note: '贴地矩形：clampToGround\n（贴地不能开 outline）', style: "{ heightReference: 'clampToGround', outline: false }" },
    { key: 'extruded', note: '拉伸：extrudedHeight 200', style: '{ extrudedHeight: 200 }' },
    { key: 'rotated', note: '旋转 20°：rotation', style: '{ rotation: 20 }' },
    { key: 'alpha', note: '低透明粉 + 粉描边', style: "{ fillColor: '#ff6ec744', outlineColor: '#ff6ec7' }" },
    { key: 'larger', note: '更大的四至范围', style: '{ coordinates: { west: __DX__ - 0.0065, south: __DY__ - 0.005, east: __DX__ + 0.0065, north: __DY__ + 0.005 } }' },
    { key: 'floating', note: '悬空拉伸：150 → 320', style: "{ height: 150, extrudedHeight: 320, fillColor: '#5ee8ff55', outlineColor: '#d9fbff' }" },
  ],
  updateBody: replaceOnce(
    replaceOnce(
      rectangleBase.updateBody,
      "draw(d, '④ 再次 update：只留金色轮廓', 0.021, 0.004, {})",
      "draw(d, '④ 再次 update：青绿 + 拉伸', 0.021, 0.004, {})",
      'rectangle draw(d)',
    ),
    `// ④ 再次更新：只留金色轮廓
map.entity.update(d, {
  style: {
    coordinates: { west: 0.015, south: 0.000, east: 0.027, north: 0.008 },
    fill: false,
    outline: true,
    outlineColor: '#ffcf70',
    outlineWidth: 5,
  },
})`,
    `// ④ 再次更新：青绿 + 拉伸（primitive:rectangle 只支持填充，不能 fill:false）
map.entity.update(d, {
  style: {
    coordinates: { west: 0.015, south: 0.000, east: 0.027, north: 0.008 },
    fill: true,
    fillColor: '#5df2b344',
    outline: true,
    outlineColor: '#5df2b3',
    outlineWidth: 5,
    extrudedHeight: 180,
  },
})`,
    'rectangle update d',
  ),
  updateSummary: '4 个不同更新剧本：移动并放大四至、拉伸、旋转换色 + meta、再次变为青绿拉伸矩形。',
  updateScenarios: ['更新 style.coordinates', '整块替换 style', '带 primitive:rectangle 的类型重载', 'rotation 与 extrudedHeight', '写入 meta', '再次 update 覆盖旧样式'],
}

const wallBase = getOpsKit('wall')
const PRIMITIVE_WALL_KIT: EntityOpsKit = {
  ...wallBase,
  variants: [
    { key: 'uniform', note: '等高墙幕：220 米', style: '{ maximumHeights: [220, 220, 220, 220], minimumHeights: [0, 0, 0, 0] }' },
    { key: 'variable', note: '顶点不同高度：120 → 420', style: '{ maximumHeights: [120, 420, 260, 180], minimumHeights: [0, 0, 0, 0] }' },
    { key: 'band', note: '悬空墙带：140 → 320', style: '{ maximumHeights: [320, 320, 320, 320], minimumHeights: [140, 140, 140, 140] }' },
    { key: 'alpha', note: '半透明粉 + 粉描边', style: "{ fillColor: '#ff6ec766', outlineColor: '#ff6ec7' }" },
    { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, fillColor: '#5df2b366' }" },
    { key: 'green', note: '青绿墙幕 + 描边', style: "{ fillColor: '#5df2b366', outlineColor: '#e1fff5', outlineWidth: 4 }" },
    { key: 'mixed', note: '最小 / 最大高度各顶点不同', style: "{ maximumHeights: [260, 420, 380, 220], minimumHeights: [40, 100, 60, 20], fillColor: '#b47aff88', outlineColor: '#f4ebff' }" },
  ],
  updateBody: replaceOnce(
    replaceOnce(
      wallBase.updateBody,
      "draw(d, '④ 再次 update：只留青绿描边', 0.021, 0.002, {})",
      "draw(d, '④ 再次 update：青绿等高墙幕', 0.021, 0.002, {})",
      'wall draw(d)',
    ),
    `// ④ 再次更新：等高墙幕 + 只描边
map.entity.update(d, {
  style: {
    maximumHeights: [220, 220, 220, 220],
    minimumHeights: [0, 0, 0, 0],
    fill: false,
    outline: true,
    outlineColor: '#5df2b3',
    outlineWidth: 4,
  },
})`,
    `// ④ 再次更新：青绿等高墙幕（primitive:wall 只支持填充，不能 fill:false）
map.entity.update(d, {
  style: {
    maximumHeights: [220, 220, 220, 220],
    minimumHeights: [0, 0, 0, 0],
    fill: true,
    fillColor: '#5df2b333',
    outline: true,
    outlineColor: '#5df2b3',
    outlineWidth: 4,
  },
})`,
    'wall update d',
  ),
  updateSummary: '4 个不同更新剧本：平移墙体、换顶点高度、新墙体 + 悬空高度带 + meta、再次变为青绿等高墙幕。',
  updateScenarios: ['只更新 positions', '整块替换 style', '带 primitive:wall 的类型重载', 'maximumHeights / minimumHeights', '写入 meta', '再次 update 覆盖旧样式'],
}

const PRIMITIVE_KIT_OVERRIDES: Record<string, EntityOpsKit> = {
  point: PRIMITIVE_POINT_KIT,
  polyline: PRIMITIVE_POLYLINE_KIT,
  polygon: PRIMITIVE_POLYGON_KIT,
  ellipse: PRIMITIVE_ELLIPSE_KIT,
  corridor: PRIMITIVE_CORRIDOR_KIT,
  rectangle: PRIMITIVE_RECTANGLE_KIT,
  wall: PRIMITIVE_WALL_KIT,
}

/** 17 个 primitive 类型的变体目录（顺序与 entity 一致）。 */
export const PRIMITIVE_KITS: EntityOpsKit[] = [
  'point',
  'polyline',
  'polygon',
  'billboard',
  'label',
  'model',
  'box',
  'cylinder',
  'ellipse',
  'ellipsoid',
  'corridor',
  'rectangle',
  'wall',
  'polylineVolume',
  'plane',
  'path',
  'particleSystem',
].map((key) => PRIMITIVE_KIT_OVERRIDES[key] ?? getOpsKit(key))

export function getPrimitiveKit(key: string): EntityOpsKit {
  const kit = PRIMITIVE_KITS.find((item) => item.key === key)
  if (!kit) throw new Error(`缺少 primitive 类型的变体目录：${key}`)
  return kit
}
