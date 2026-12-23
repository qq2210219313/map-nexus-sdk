import type { EntityOpsKit } from './entity-ops'

export const KITS_B: EntityOpsKit[] = [
  {
    key: 'model',
    label: '模型',
    styleName: 'ModelStyle',
    geometry: 'position',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.model({
    id,
    position: at(dx, dy, 170),
    style: { uri: MODEL_URI, scale: 0.9, minimumPixelSize: 56, ...style },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'scale', note: '缩放 scale 1.6', style: '{ scale: 1.6 }' },
      { key: 'minpixel', note: '最小 80px\nmaxScale 120', style: '{ scale: 0.25, minimumPixelSize: 80, maximumScale: 120 }' },
      { key: 'highlight', note: '混合 highlight', style: "{ color: '#ffcf70', colorBlendMode: 'highlight' }" },
      { key: 'replace', note: '混合 replace', style: "{ color: '#ff6ec7', colorBlendMode: 'replace' }" },
      { key: 'mix', note: '混合 mix\namount 0.5', style: "{ color: '#5ee8ff', colorBlendMode: 'mix', colorBlendAmount: 0.5 }" },
      { key: 'silhouette', note: '轮廓高光\nsilhouetteSize 3', style: "{ silhouetteColor: '#ffcf70', silhouetteSize: 3 }" },
      { key: 'orientation', note: '朝向 heading 90°', style: '{ orientation: { heading: 90, pitch: 0, roll: 0 } }' },
    ],
    hiddenStyle: "{ color: '#ff6ec7' }",
    updateBody: `const a = 'atlas-model-up-a'
const b = 'atlas-model-up-b'
const c = 'atlas-model-up-c'
const d = 'atlas-model-up-d'

draw(a, '① 只更新 position：升高', -0.021, 0.002, { scale: 0.9 })
draw(b, '② 只更新 style：放大 + 暖色高亮', -0.007, 0.002, { scale: 0.9 })
draw(c, '③ 三参类型重载：mix + 轮廓 + 朝向', 0.007, 0.002, { scale: 0.9 })
draw(d, '④ 再次 update：粉红 replace', 0.021, 0.002, { scale: 0.9 })

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.014, 300) })

// ② 只换 style：uri 是必填字段
map.entity.update(b, {
  style: { uri: MODEL_URI, scale: 1.8, minimumPixelSize: 40, color: '#ffcf70', colorBlendMode: 'highlight' },
})

// ③ 三参类型重载：mix 混合 + 轮廓高光 + 米制姿态 + meta
map.entity.update(c, 'entity:model', {
  style: {
    uri: MODEL_URI,
    scale: 1.4,
    color: '#5ee8ff',
    colorBlendMode: 'mix',
    colorBlendAmount: 0.5,
    silhouetteColor: '#ffcf70',
    silhouetteSize: 3,
    orientation: { heading: 90, pitch: 0, roll: 0 },
  },
  meta: { revision: 2 },
})

// ④ 再次更新：replace 混合模式
map.entity.update(d, {
  style: { uri: MODEL_URI, scale: 1.2, color: '#ff6ec7', colorBlendMode: 'replace', minimumPixelSize: 30 },
})

const info = map.entity.get(c, 'entity:model')
log('update 后 scale=' + info.style.scale + '，colorBlendMode=' + info.style.colorBlendMode)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-model-up-tag', 'style 整块替换：uri 必填；orientation 的角度单位为度', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：升高位置、放大高亮、mix + 轮廓高光 + 姿态 + meta、再次切 replace 配色。',
    updateScenarios: ['只更新 position', '整块替换 style', '带 entity:model 的类型重载', 'mix 混合与轮廓高光', '姿态与 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.scale=' + typed.style.scale + '，colorBlendMode=' + typed.style.colorBlendMode)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'box',
    label: '盒体',
    styleName: 'BoxStyle',
    geometry: 'position',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.box({
    id,
    position: at(dx, dy, 150),
    style: {
      dimensions: { length: 260, width: 220, height: 240 },
      color: '#328dffbb',
      outline: true,
      outlineColor: '#d6fcff',
      outlineWidth: 2,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'long', note: '长条盒：520 × 300 × 220', style: '{ dimensions: { length: 520, width: 300, height: 220 } }' },
      { key: 'tall', note: '高塔：180 × 180 × 520', style: '{ dimensions: { length: 180, width: 180, height: 520 } }' },
      { key: 'alpha', note: '半透明：color #ff6ec766', style: "{ color: '#ff6ec766' }" },
      { key: 'nooutline', note: '无轮廓：outline false', style: "{ outline: false, color: '#5df2b3aa' }" },
      { key: 'outlinestyle', note: '描边宽 5 + 金边', style: "{ color: '#a78bfaaa', outlineColor: '#ffcf70', outlineWidth: 5 }" },
      { key: 'heading', note: '绕轴旋转：heading 45°', style: '{ orientation: { heading: 45, pitch: 0, roll: 0 } }' },
      { key: 'pitch', note: '俯仰姿态：pitch 20°', style: '{ orientation: { heading: 0, pitch: 20, roll: 0 } }' },
    ],
    hiddenStyle: "{ color: '#ff6ec7' }",
    updateBody: `const a = 'atlas-box-up-a'
const b = 'atlas-box-up-b'
const c = 'atlas-box-up-c'
const d = 'atlas-box-up-d'

draw(a, '① 只更新 position：升高', -0.021, 0.002, {})
draw(b, '② 只更新 style：横向拉伸 + 暖色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：高塔 + 旋转 + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：正方体 + 青绿', 0.021, 0.002, {})

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.012, 280) })

// ② 只换 style：dimensions 必填，整块替换
map.entity.update(b, {
  style: {
    dimensions: { length: 520, width: 260, height: 180 },
    color: '#ffcf70bb',
    outline: true,
    outlineColor: '#fff3d0',
    outlineWidth: 4,
  },
})

// ③ 三参类型重载：高塔 + 旋转 + meta
map.entity.update(c, 'entity:box', {
  style: {
    dimensions: { length: 240, width: 240, height: 420 },
    color: '#b47affaa',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
    orientation: { heading: 45, pitch: 0, roll: 0 },
  },
  meta: { revision: 2 },
})

// ④ 再次更新：正方体
map.entity.update(d, {
  style: {
    dimensions: { length: 300, width: 300, height: 300 },
    color: '#5df2b388',
    outline: true,
    outlineColor: '#e1fff5',
    outlineWidth: 2,
  },
})

const info = map.entity.get(c, 'entity:box')
log('update 后 dimensions=' + JSON.stringify(info.style.dimensions) + '，heading=' + info.style.orientation.heading)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-box-up-tag', 'style 整块替换：dimensions 必填；未写的 orientation 会回默认', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：升高位置、横向拉伸换色、高塔 + 旋转 + meta、再次变正方体。',
    updateScenarios: ['只更新 position', '整块替换 style', '带 entity:box 的类型重载', 'dimensions 与 orientation', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.dimensions=' + JSON.stringify(typed.style.dimensions) + '，color=' + typed.style.color)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'cylinder',
    label: '圆柱',
    styleName: 'CylinderStyle',
    geometry: 'position',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.cylinder({
    id,
    position: at(dx, dy, 240),
    style: {
      length: 360,
      topRadius: 70,
      bottomRadius: 70,
      color: '#b47affbb',
      outline: true,
      outlineColor: '#f4ebff',
      outlineWidth: 2,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'cone', note: '圆锥：topRadius 0', style: '{ topRadius: 0, bottomRadius: 150, length: 420 }' },
      { key: 'inverted', note: '上宽下窄：150 → 20', style: '{ topRadius: 150, bottomRadius: 20, length: 420 }' },
      { key: 'pole', note: '细光柱：半径 24', style: '{ topRadius: 24, bottomRadius: 24, length: 520 }' },
      { key: 'alpha', note: '半透明：color #5ee8ff55', style: "{ color: '#5ee8ff55' }" },
      { key: 'nooutline', note: '关闭描边：outline false', style: "{ outline: false, color: '#ffcf70cc' }" },
      { key: 'tilt', note: '倾斜：pitch 25°', style: '{ orientation: { heading: 0, pitch: 25, roll: 0 } }' },
      { key: 'outlinestyle', note: '粗描边 5 + 金色', style: "{ color: '#5ee8ffaa', outlineColor: '#ffcf70', outlineWidth: 5 }" },
    ],
    hiddenStyle: "{ color: '#ff6ec7' }",
    updateBody: `const a = 'atlas-cylinder-up-a'
const b = 'atlas-cylinder-up-b'
const c = 'atlas-cylinder-up-c'
const d = 'atlas-cylinder-up-d'

draw(a, '① 只更新 position：升高', -0.021, 0.002, {})
draw(b, '② 只更新 style：圆锥 + 暖色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：上宽下窄 + 倾斜 + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：矮圆鼓 + 青绿', 0.021, 0.002, {})

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.012, 320) })

// ② 只换 style：length / topRadius / bottomRadius 必填
map.entity.update(b, {
  style: {
    length: 520,
    topRadius: 0,
    bottomRadius: 150,
    color: '#ffcf70bb',
    outline: true,
    outlineColor: '#fff3d0',
    outlineWidth: 4,
  },
})

// ③ 三参类型重载：上宽下窄 + 倾斜 + meta
map.entity.update(c, 'entity:cylinder', {
  style: {
    length: 420,
    topRadius: 140,
    bottomRadius: 40,
    color: '#b47affbb',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
    orientation: { heading: 0, pitch: 25, roll: 0 },
  },
  meta: { revision: 2 },
})

// ④ 再次更新：矮圆鼓
map.entity.update(d, {
  style: {
    length: 260,
    topRadius: 110,
    bottomRadius: 110,
    color: '#5df2b3aa',
    outline: true,
    outlineColor: '#e1fff5',
    outlineWidth: 2,
  },
})

const info = map.entity.get(c, 'entity:cylinder')
log('update 后 length=' + info.style.length + '，topRadius=' + info.style.topRadius + '，pitch=' + info.style.orientation.pitch)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-cylinder-up-tag', 'style 整块替换：length / topRadius / bottomRadius 必填', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：升高位置、圆锥 + 暖色、上宽下窄 + 倾斜 + meta、再次变矮圆鼓。',
    updateScenarios: ['只更新 position', '整块替换 style', '带 entity:cylinder 的类型重载', '三半径与 orientation', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.topRadius=' + typed.style.topRadius + '，bottomRadius=' + typed.style.bottomRadius + '，length=' + typed.style.length)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'ellipse',
    label: '椭圆',
    styleName: 'EllipseStyle',
    geometry: 'position',
    helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.ellipse({
    id,
    position: at(dx, dy, 120),
    style: {
      semiMajorAxis: 420,
      semiMinorAxis: 280,
      outline: true,
      outlineColor: '#d9fbff',
      outlineWidth: 2,
      fill: true,
      fillColor: '#5ee8ff55',
      height: 20,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'circle', note: '正圆：380 / 380', style: '{ semiMajorAxis: 380, semiMinorAxis: 380 }' },
      { key: 'flat', note: '扁椭圆：560 / 240', style: '{ semiMajorAxis: 560, semiMinorAxis: 240 }' },
      { key: 'rotated', note: '旋转 35°：rotation', style: '{ rotation: 35 }' },
      { key: 'extruded', note: '拉伸：extrudedHeight 220', style: '{ extrudedHeight: 220 }' },
      { key: 'alpha', note: '低透明粉 + 粗描边', style: "{ fillColor: '#ff6ec733', outlineColor: '#ff6ec7', outlineWidth: 5 }" },
      { key: 'outline', note: '只描边：fill false', style: "{ fill: false, outlineColor: '#ffcf70', outlineWidth: 5 }" },
      { key: 'floating', note: '悬空拉伸：160 → 340', style: "{ height: 160, extrudedHeight: 340, fillColor: '#a78bfa66', outlineColor: '#eee8ff' }" },
    ],
    hiddenStyle: "{ fillColor: '#ff6ec755' }",
    updateBody: `const a = 'atlas-ellipse-up-a'
const b = 'atlas-ellipse-up-b'
const c = 'atlas-ellipse-up-c'
const d = 'atlas-ellipse-up-d'

draw(a, '① 只更新 position：整体抬高', -0.021, 0.002, {})
draw(b, '② 只更新 style：旋转 + 暖色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：正圆 + 拉伸 + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：只留青绿轮廓', 0.021, 0.002, {})

// ① 只改 position
map.entity.update(a, { position: at(-0.021, 0.012, 220) })

// ② 只换 style：semiMajorAxis / semiMinorAxis 必填；rotation 单位为度
map.entity.update(b, {
  style: {
    semiMajorAxis: 560,
    semiMinorAxis: 220,
    rotation: 30,
    fill: true,
    fillColor: '#ffcf7055',
    outline: true,
    outlineColor: '#ffe7b0',
    outlineWidth: 3,
    height: 20,
  },
})

// ③ 三参类型重载：正圆 + 拉伸 + meta
map.entity.update(c, 'entity:ellipse', {
  style: {
    semiMajorAxis: 360,
    semiMinorAxis: 360,
    fill: true,
    fillColor: '#b47aff55',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
    extrudedHeight: 200,
  },
  meta: { revision: 2 },
})

// ④ 再次更新：只留轮廓
map.entity.update(d, {
  style: {
    semiMajorAxis: 420,
    semiMinorAxis: 240,
    fill: false,
    outline: true,
    outlineColor: '#5df2b3',
    outlineWidth: 5,
  },
})

const info = map.entity.get(c, 'entity:ellipse')
log('update 后 semiMajorAxis=' + info.style.semiMajorAxis + '，extrudedHeight=' + info.style.extrudedHeight)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-ellipse-up-tag', 'style 整块替换：semiMajorAxis / semiMinorAxis 必填；rotation 单位为度', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：抬高位置、旋转 + 暖色、正圆 + 拉伸 + meta、再次变为只描边。',
    updateScenarios: ['只更新 position', '整块替换 style', '带 entity:ellipse 的类型重载', 'rotation 与 extrudedHeight', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.semiMajorAxis=' + typed.style.semiMajorAxis + '，semiMinorAxis=' + typed.style.semiMinorAxis + '，rotation=' + typed.style.rotation)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
  },
]
