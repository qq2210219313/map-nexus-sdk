import type { EntityOpsKit } from './entity-ops'

export const KITS_C: EntityOpsKit[] = [
  {
    key: 'ellipsoid',
    label: '椭球',
    styleName: 'EllipsoidStyle',
    geometry: 'position',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.ellipsoid({
    id,
    position: at(dx, dy, 250),
    style: {
      radii: { x: 210, y: 210, z: 210 },
      color: '#7b61ffbb',
      outline: true,
      outlineColor: '#eee8ff',
      outlineWidth: 2,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'sphere', note: '球体：radii 190 / 190 / 190', style: '{ radii: { x: 190, y: 190, z: 190 } }' },
      { key: 'axes', note: '三轴椭球：360 / 220 / 140', style: '{ radii: { x: 360, y: 220, z: 140 } }' },
      { key: 'flat', note: '扁椭球：360 / 300 / 50', style: '{ radii: { x: 360, y: 300, z: 50 } }' },
      { key: 'tall', note: '竖向椭球：120 / 120 / 420', style: '{ radii: { x: 120, y: 120, z: 420 } }' },
      { key: 'alpha', note: '半透明：color #5ee8ff44', style: "{ color: '#5ee8ff44' }" },
      { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, color: '#ffcf70cc' }" },
      { key: 'tilt', note: '旋转：heading 30° + pitch 15°', style: '{ orientation: { heading: 30, pitch: 15, roll: 0 } }' },
    ],
    hiddenStyle: "{ color: '#ff6ec7' }",
    updateBody: `const a = 'atlas-ellipsoid-up-a'
const b = 'atlas-ellipsoid-up-b'
const c = 'atlas-ellipsoid-up-c'
const d = 'atlas-ellipsoid-up-d'

draw(a, '① 只更新 position：升高', -0.021, 0.002, {})
draw(b, '② 只更新 style：压扁 + 暖色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：竖椭球 + 倾斜 + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：球体 + 无轮廓', 0.021, 0.002, {})

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.012, 320) })

// ② 只换 style：radii 必填
map.entity.update(b, {
  style: {
    radii: { x: 360, y: 220, z: 120 },
    color: '#ffcf70bb',
    outline: true,
    outlineColor: '#fff3d0',
    outlineWidth: 4,
  },
})

// ③ 三参类型重载：竖椭球 + 倾斜 + meta
map.entity.update(c, 'entity:ellipsoid', {
  style: {
    radii: { x: 180, y: 180, z: 360 },
    color: '#5ee8ffaa',
    outline: true,
    outlineColor: '#e4fcff',
    outlineWidth: 3,
    orientation: { heading: 35, pitch: 20, roll: 0 },
  },
  meta: { revision: 2 },
})

// ④ 再次更新：球体 + 关闭轮廓
map.entity.update(d, {
  style: { radii: { x: 240, y: 240, z: 240 }, color: '#ff6ec7aa', outline: false },
})

const info = map.entity.get(c, 'entity:ellipsoid')
log('update 后 radii=' + JSON.stringify(info.style.radii) + '，heading=' + info.style.orientation.heading)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-ellipsoid-up-tag', 'style 整块替换：radii 必填；orientation 的角度单位为度', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：升高位置、压扁换色、竖椭球 + 倾斜 + meta、再次变球体。',
    updateScenarios: ['只更新 position', '整块替换 style', '带 entity:ellipsoid 的类型重载', 'radii 与 orientation', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.radii=' + JSON.stringify(typed.style.radii) + '，color=' + typed.style.color)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'corridor',
    label: '廊道',
    styleName: 'CorridorStyle',
    geometry: 'positions',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.corridor({
    id,
    positions: [
      at(dx - 0.0055, dy - 0.003, 40),
      at(dx - 0.001, dy + 0.0035, 90),
      at(dx + 0.0025, dy - 0.002, 70),
      at(dx + 0.0055, dy + 0.0025, 50),
    ],
    style: {
      width: 140,
      fill: true,
      fillColor: '#35baff66',
      outline: true,
      outlineColor: '#d7fcff',
      outlineWidth: 2,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'narrow', note: '窄廊道：width 60', style: '{ width: 60 }' },
      { key: 'wide', note: '宽廊道：width 260', style: '{ width: 260 }' },
      { key: 'extruded', note: '拉伸：height 10 → 200', style: '{ height: 10, extrudedHeight: 200 }' },
      { key: 'alpha', note: '半透明粉 + 粉描边', style: "{ fillColor: '#ff6ec766', outlineColor: '#ff6ec7' }" },
      { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, fillColor: '#5df2b366' }" },
      { key: 'outline', note: '只描边：fill false', style: "{ fill: false, outlineColor: '#ffcf70', outlineWidth: 4 }" },
      { key: 'raised', note: '悬空拉伸：120 → 280', style: "{ height: 120, extrudedHeight: 280, fillColor: '#a78bfa66' }" },
    ],
    hiddenStyle: "{ fillColor: '#ff6ec755' }",
    updateBody: `const a = 'atlas-corridor-up-a'
const b = 'atlas-corridor-up-b'
const c = 'atlas-corridor-up-c'
const d = 'atlas-corridor-up-d'

draw(a, '① 只更新 positions：整体平移', -0.021, 0.002, {})
draw(b, '② 只更新 style：加宽 + 拉伸 + 暖色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：新中心线 + style + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：青绿廊道', 0.021, 0.002, {})

// ① 只换 positions
map.entity.update(a, {
  positions: [at(-0.026, 0.008, 40), at(-0.021, 0.016, 120), at(-0.016, 0.008, 70), at(-0.012, 0.014, 100)],
})

// ② 只换 style：width 必填
map.entity.update(b, {
  style: {
    width: 320,
    height: 10,
    extrudedHeight: 220,
    fill: true,
    fillColor: '#ffcf7055',
    outline: true,
    outlineColor: '#ffe7b0',
    outlineWidth: 3,
  },
})

// ③ 三参类型重载：新中心线 + style + meta
map.entity.update(c, 'entity:corridor', {
  positions: [at(0.002, 0.008, 40), at(0.007, 0.016, 120), at(0.012, 0.008, 70), at(0.016, 0.014, 100)],
  style: {
    width: 180,
    fill: true,
    fillColor: '#b47aff77',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
    extrudedHeight: 180,
  },
  meta: { revision: 2 },
})

// ④ 再次更新：青绿 + 拉伸
map.entity.update(d, {
  style: {
    width: 220,
    fill: true,
    fillColor: '#5df2b355',
    outline: true,
    outlineColor: '#d9fff4',
    outlineWidth: 4,
    extrudedHeight: 160,
  },
})

const info = map.entity.get(c, 'entity:corridor')
log('update 后 width=' + info.style.width + '，extrudedHeight=' + info.style.extrudedHeight)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-corridor-up-tag', 'style 整块替换：width 必填；positions 长度变了，height 数组不再沿用旧值', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：平移中心线、加宽 + 拉伸 + 暖色、新中心线 + style + meta、再次变青绿。',
    updateScenarios: ['只更新 positions', '整块替换 style', '带 entity:corridor 的类型重载', 'width 与 extrudedHeight', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.width=' + typed.style.width + '，extrudedHeight=' + typed.style.extrudedHeight)
log('positions=' + typed.positions.length + ' 个，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'rectangle',
    label: '矩形',
    styleName: 'RectangleStyle',
    geometry: 'none',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.rectangle({
    id,
    style: {
      coordinates: { west: dx - 0.0055, south: dy - 0.0035, east: dx + 0.0055, north: dy + 0.0035 },
      height: 10,
      fill: true,
      fillColor: '#735cff66',
      outline: true,
      outlineColor: '#c7dbff',
      outlineWidth: 2,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'fill', note: '基础填充：四至坐标 + 紫蓝', style: '{}' },
      { key: 'outline', note: '只描边：fill false + 金色', style: "{ fill: false, outlineColor: '#ffcf70', outlineWidth: 4 }" },
      { key: 'extruded', note: '拉伸：extrudedHeight 200', style: '{ extrudedHeight: 200 }' },
      { key: 'rotated', note: '旋转 20°：rotation', style: '{ rotation: 20 }' },
      { key: 'alpha', note: '低透明粉 + 粉描边', style: "{ fillColor: '#ff6ec744', outlineColor: '#ff6ec7' }" },
      { key: 'larger', note: '更大的四至范围', style: '{ coordinates: { west: __DX__ - 0.0065, south: __DY__ - 0.005, east: __DX__ + 0.0065, north: __DY__ + 0.005 } }' },
      { key: 'floating', note: '悬空拉伸：150 → 320', style: "{ height: 150, extrudedHeight: 320, fillColor: '#5ee8ff55', outlineColor: '#d9fbff' }" },
    ],
    hiddenStyle: "{ fillColor: '#ff6ec755' }",
    updateBody: `const a = 'atlas-rectangle-up-a'
const b = 'atlas-rectangle-up-b'
const c = 'atlas-rectangle-up-c'
const d = 'atlas-rectangle-up-d'

draw(a, '① 更新 coordinates：向右上移动并放大', -0.021, 0.004, {})
draw(b, '② 更新 style：拉伸到 240 米', -0.007, 0.004, {})
draw(c, '③ 三参类型重载：旋转 + 新配色 + meta', 0.007, 0.004, {})
draw(d, '④ 再次 update：只留金色轮廓', 0.021, 0.004, {})

// ① 只换 style 里的 coordinates（rectangle 没有 position）
map.entity.update(a, {
  style: {
    coordinates: { west: -0.016, south: 0.006, east: -0.004, north: 0.018 },
    height: 10,
    fill: true,
    fillColor: '#5ee8ff66',
    outline: true,
    outlineColor: '#c7dbff',
    outlineWidth: 2,
  },
})

// ② 只换 style：拉伸到 240 米
map.entity.update(b, {
  style: {
    coordinates: { west: -0.013, south: 0.000, east: -0.001, north: 0.008 },
    height: 10,
    extrudedHeight: 240,
    fill: true,
    fillColor: '#ffcf7055',
    outline: true,
    outlineColor: '#ffe7b0',
    outlineWidth: 3,
  },
})

// ③ 三参类型重载：换一个四至范围 + 旋转 + meta
map.entity.update(c, 'entity:rectangle', {
  style: {
    coordinates: { west: 0.001, south: 0.000, east: 0.013, north: 0.008 },
    rotation: 18,
    fill: true,
    fillColor: '#b47aff55',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
  },
  meta: { revision: 2 },
})

// ④ 再次更新：只留金色轮廓
map.entity.update(d, {
  style: {
    coordinates: { west: 0.015, south: 0.000, east: 0.027, north: 0.008 },
    fill: false,
    outline: true,
    outlineColor: '#ffcf70',
    outlineWidth: 5,
  },
})

const info = map.entity.get(c, 'entity:rectangle')
log('update 后 rotation=' + info.style.rotation + '，extrudedHeight=' + info.style.extrudedHeight)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-rectangle-up-tag', 'rectangle 没有 position：几何坐标写在 style.coordinates，更新也只能走 style', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：移动并放大四至、拉伸、旋转换色 + meta、再次变为只描边。',
    updateScenarios: ['更新 style.coordinates', '整块替换 style', '带 entity:rectangle 的类型重载', 'rotation 与 extrudedHeight', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.coordinates=' + JSON.stringify(typed.style.coordinates) + '，fillColor=' + typed.style.fillColor)
log('rotation=' + typed.style.rotation + '，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'wall',
    label: '墙',
    styleName: 'WallStyle',
    geometry: 'positions',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.wall({
    id,
    positions: [
      at(dx - 0.0055, dy - 0.0025),
      at(dx - 0.002, dy + 0.003),
      at(dx + 0.0015, dy - 0.001),
      at(dx + 0.0055, dy + 0.003),
    ],
    style: {
      maximumHeights: [160, 280, 220, 140],
      minimumHeights: [0, 0, 0, 0],
      fill: true,
      fillColor: '#4d74ff88',
      outline: true,
      outlineColor: '#d6f7ff',
      outlineWidth: 2,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'uniform', note: '等高墙幕：220 米', style: '{ maximumHeights: [220, 220, 220, 220], minimumHeights: [0, 0, 0, 0] }' },
      { key: 'variable', note: '顶点不同高度：120 → 420', style: '{ maximumHeights: [120, 420, 260, 180], minimumHeights: [0, 0, 0, 0] }' },
      { key: 'band', note: '悬空墙带：140 → 320', style: '{ maximumHeights: [320, 320, 320, 320], minimumHeights: [140, 140, 140, 140] }' },
      { key: 'alpha', note: '半透明粉 + 粉描边', style: "{ fillColor: '#ff6ec766', outlineColor: '#ff6ec7' }" },
      { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, fillColor: '#5df2b366' }" },
      { key: 'outline', note: '只描边：fill false', style: "{ fill: false, outlineColor: '#ffcf70', outlineWidth: 4 }" },
      { key: 'mixed', note: '最小 / 最大高度各顶点不同', style: "{ maximumHeights: [260, 420, 380, 220], minimumHeights: [40, 100, 60, 20], fillColor: '#b47aff88', outlineColor: '#f4ebff' }" },
    ],
    hiddenStyle: "{ fillColor: '#ff6ec755' }",
    updateBody: `const a = 'atlas-wall-up-a'
const b = 'atlas-wall-up-b'
const c = 'atlas-wall-up-c'
const d = 'atlas-wall-up-d'

draw(a, '① 只更新 positions：平移墙体', -0.021, 0.002, {})
draw(b, '② 只更新 style：换一组顶点高度', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：新墙体 + 悬空高度 + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：只留青绿描边', 0.021, 0.002, {})

// ① 只换 positions
map.entity.update(a, {
  positions: [at(-0.026, 0.002), at(-0.022, 0.012), at(-0.018, 0.004), at(-0.014, 0.012)],
})

// ② 只换 style：高度数组长度与 positions 对齐
map.entity.update(b, {
  style: {
    maximumHeights: [120, 420, 260, 180],
    minimumHeights: [0, 0, 0, 0],
    fill: true,
    fillColor: '#ffcf7055',
    outline: true,
    outlineColor: '#ffe7b0',
    outlineWidth: 3,
  },
})

// ③ 三参类型重载：换墙体 + 悬空高度带 + meta
map.entity.update(c, 'entity:wall', {
  positions: [at(0.002, 0.002), at(0.006, 0.012), at(0.010, 0.004), at(0.014, 0.012)],
  style: {
    maximumHeights: [420, 300, 480, 220],
    minimumHeights: [80, 40, 120, 20],
    fill: true,
    fillColor: '#b47aff77',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
  },
  meta: { revision: 2 },
})

// ④ 再次更新：等高墙幕 + 只描边
map.entity.update(d, {
  style: {
    maximumHeights: [220, 220, 220, 220],
    minimumHeights: [0, 0, 0, 0],
    fill: false,
    outline: true,
    outlineColor: '#5df2b3',
    outlineWidth: 4,
  },
})

const info = map.entity.get(c, 'entity:wall')
log('update 后 maximumHeights=' + JSON.stringify(info.style.maximumHeights))
log('meta=' + JSON.stringify(info.meta))
caption('atlas-wall-up-tag', 'style 整块替换：maximumHeights / minimumHeights 是新数组，与 positions 一一对应', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：平移墙体、换顶点高度、新墙体 + 悬空高度带 + meta、再次变为等高描边。',
    updateScenarios: ['只更新 positions', '整块替换 style', '带 entity:wall 的类型重载', 'maximumHeights / minimumHeights', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.maximumHeights=' + JSON.stringify(typed.style.maximumHeights))
log('positions=' + typed.positions.length + ' 个，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'polylineVolume',
    label: '管线体',
    styleName: 'PolylineVolumeStyle',
    geometry: 'positions',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.polylineVolume({
    id,
    positions: [
      at(dx - 0.0055, dy - 0.003, 90),
      at(dx - 0.001, dy + 0.0035, 200),
      at(dx + 0.0025, dy - 0.002, 120),
      at(dx + 0.0055, dy + 0.003, 220),
    ],
    style: {
      shape: { type: 'circle', radius: 45 },
      fill: true,
      fillColor: '#39c8ffaa',
      outline: true,
      outlineColor: '#e4fcff',
      outlineWidth: 2,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'circle', note: '圆形截面：radius 55', style: "{ shape: { type: 'circle', radius: 55 } }" },
      { key: 'thick', note: '粗管：radius 110', style: "{ shape: { type: 'circle', radius: 110 } }" },
      { key: 'rect', note: '矩形截面：220 × 90', style: "{ shape: { type: 'rectangle', length: 220, width: 90 } }" },
      { key: 'polygon', note: '三角形截面：points', style: "{ shape: { type: 'polygon', points: [{ x: -70, y: -50 }, { x: 70, y: -50 }, { x: 0, y: 90 }] } }" },
      { key: 'alpha', note: '半透明粉 + 粉描边', style: "{ fillColor: '#ff6ec766', outlineColor: '#ff6ec7' }" },
      { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, fillColor: '#5df2b366' }" },
      { key: 'flat', note: '扁矩形：320 × 40 + 金色', style: "{ shape: { type: 'rectangle', length: 320, width: 40 }, fillColor: '#ffcf7066', outlineColor: '#ffe7b0' }" },
    ],
    hiddenStyle: "{ fillColor: '#ff6ec755' }",
    updateBody: `const a = 'atlas-tube-up-a'
const b = 'atlas-tube-up-b'
const c = 'atlas-tube-up-c'
const d = 'atlas-tube-up-d'

draw(a, '① 只更新 positions：整体平移', -0.021, 0.002, {})
draw(b, '② 只更新 style：换矩形截面 + 暖色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：多边形截面 + 新中心线 + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：粗圆管 + 青绿', 0.021, 0.002, {})

// ① 只换 positions
map.entity.update(a, {
  positions: [at(-0.026, 0.008, 90), at(-0.022, 0.016, 220), at(-0.018, 0.008, 120), at(-0.014, 0.015, 240)],
})

// ② 只换 style：shape 必填
map.entity.update(b, {
  style: {
    shape: { type: 'rectangle', length: 260, width: 100 },
    fill: true,
    fillColor: '#ffcf7077',
    outline: true,
    outlineColor: '#ffe7b0',
    outlineWidth: 3,
  },
})

// ③ 三参类型重载：多边形截面 + 新中心线 + meta
map.entity.update(c, 'entity:polylineVolume', {
  positions: [at(0.002, 0.008, 90), at(0.006, 0.016, 220), at(0.010, 0.008, 120), at(0.014, 0.015, 240)],
  style: {
    shape: { type: 'polygon', points: [{ x: -70, y: -50 }, { x: 70, y: -50 }, { x: 0, y: 90 }] },
    fill: true,
    fillColor: '#b47affaa',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
  },
  meta: { revision: 2 },
})

// ④ 再次更新：粗圆管
map.entity.update(d, {
  style: {
    shape: { type: 'circle', radius: 110 },
    fill: true,
    fillColor: '#5df2b388',
    outline: true,
    outlineColor: '#e1fff5',
    outlineWidth: 2,
  },
})

const info = map.entity.get(c, 'entity:polylineVolume')
log('update 后 shape.type=' + info.style.shape.type + '，fillColor=' + info.style.fillColor)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-tube-up-tag', 'style 整块替换：shape 必填；circle / rectangle / polygon 三种截面都能更新', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：平移中心线、换矩形截面 + 暖色、多边形截面 + meta、再次变粗圆管。',
    updateScenarios: ['只更新 positions', '整块替换 style', '带 entity:polylineVolume 的类型重载', '圆形 / 矩形 / 多边形截面', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.shape=' + JSON.stringify(typed.style.shape))
log('positions=' + typed.positions.length + ' 个，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'plane',
    label: '平面',
    styleName: 'PlaneStyle',
    geometry: 'position',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.plane({
    id,
    position: at(dx, dy, 220),
    style: {
      dimensions: { x: 420, y: 220 },
      normal: { x: 0, y: 0, z: 1 },
      color: '#6e65ff66',
      outline: true,
      outlineColor: '#dfe4ff',
      outlineWidth: 2,
      orientation: { heading: 0, pitch: 0, roll: 0 },
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'horizontal', note: '水平面\nnormal (0,0,1)', style: '{}' },
      { key: 'vertical', note: '竖直面\nnormal (1,0,0)', style: '{ normal: { x: 1, y: 0, z: 0 } }' },
      { key: 'heading', note: '朝向 heading 35°', style: '{ orientation: { heading: 35, pitch: 0, roll: 0 } }' },
      { key: 'tilt', note: '倾斜 pitch 35°', style: '{ orientation: { heading: 0, pitch: 35, roll: 0 } }' },
      { key: 'alpha', note: '低透明粉\n+ 粉描边', style: "{ color: '#ff6ec755', outlineColor: '#ff6ec7' }" },
      { key: 'nooutline', note: 'outline false', style: "{ outline: false, color: '#5df2b355' }" },
      { key: 'long', note: '长条竖面\n600 × 120', style: '{ dimensions: { x: 600, y: 120 }, normal: { x: 0, y: 1, z: 0 } }' },
    ],
    hiddenStyle: "{ color: '#ff6ec755' }",
    updateBody: `const a = 'atlas-plane-up-a'
const b = 'atlas-plane-up-b'
const c = 'atlas-plane-up-c'
const d = 'atlas-plane-up-d'

draw(a, '① 只更新 position：升高', -0.021, 0.002, {})
draw(b, '② 只更新 style：换成竖直面 + 暖色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：长条面 + 朝向 + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：水平面 + 倾斜 + 青绿', 0.021, 0.002, {})

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.014, 340) })

// ② 只换 style：dimensions / normal 必填
map.entity.update(b, {
  style: {
    dimensions: { x: 520, y: 260 },
    normal: { x: 1, y: 0, z: 0 },
    color: '#ffcf7066',
    outline: true,
    outlineColor: '#ffe7b0',
    outlineWidth: 3,
  },
})

// ③ 三参类型重载：长条竖面 + 朝向 + meta
map.entity.update(c, 'entity:plane', {
  style: {
    dimensions: { x: 600, y: 140 },
    normal: { x: 0, y: 1, z: 0 },
    color: '#b47aff55',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
    orientation: { heading: 35, pitch: 0, roll: 0 },
  },
  meta: { revision: 2 },
})

// ④ 再次更新：恢复法向 (0,0,1) 并加倾斜
map.entity.update(d, {
  style: {
    dimensions: { x: 420, y: 220 },
    normal: { x: 0, y: 0, z: 1 },
    color: '#5df2b355',
    outline: true,
    outlineColor: '#e1fff5',
    outlineWidth: 2,
    orientation: { heading: 0, pitch: 35, roll: 0 },
  },
})

const info = map.entity.get(c, 'entity:plane')
log('update 后 normal=' + JSON.stringify(info.style.normal) + '，dimensions=' + JSON.stringify(info.style.dimensions))
log('meta=' + JSON.stringify(info.meta))
caption('atlas-plane-up-tag', 'style 整块替换：dimensions 与 normal 必填', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：升高位置、竖直面 + 暖色、长条面 + 朝向 + meta、再次恢复水平并倾斜。',
    updateScenarios: ['只更新 position', '整块替换 style', '带 entity:plane 的类型重载', 'normal 与 orientation', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.dimensions=' + JSON.stringify(typed.style.dimensions) + '，normal=' + JSON.stringify(typed.style.normal))
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
  },
]
