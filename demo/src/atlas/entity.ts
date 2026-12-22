import { CAPTION_HELPER, SHOWCASE_CAMERA, STAGE_FLOOR, param } from './core'
import type { EntityGroupSeed, MethodSeed, ParamDoc } from './types'

const HEX_COLOR = 'string（#RRGGBB / #RRGGBBAA）'
const HEIGHT_REFERENCE = "'none' | 'clampToGround' | 'relativeToGround'"
const NEAR_FAR = '{ nearValue: number; near: number; far: number; farValue: number }'
const DISTANCE = '{ near: number; far: number }'

const BASE_OPTIONS: ParamDoc[] = [
  param('options.id', 'string', '对象唯一 id；省略时由 SDK 生成。', false, '自动生成'),
  param('options.layerId', 'string', '要绑定的图层 id；省略时落入当前主图层。不存在的图层会在警告后回退到主图层。', false, '主图层'),
  param('options.selfVisible', 'boolean', '对象自身的显隐，与所属图层显隐独立。', false, 'true'),
  param('options.meta', 'JsonValue', '任意可 JSON 序列化的业务元数据；update / 快照会原样保留。', false, 'undefined'),
]

const positionParam = (): ParamDoc =>
  param('options.position', '[lng, lat, height?] | { lng, lat, height? }', '对象的定位点；数组和对象两种写法等价。', true)

const positionsParam = (description = '有序坐标序列；每条坐标均可写成数组或对象。'): ParamDoc =>
  param('options.positions', 'PositionInput[]', description, true)

const px = (name: string, description: string, required = false, defaultValue?: string): ParamDoc =>
  param(`options.style.${name}`, 'number', description, required, defaultValue)
const color = (name: string, description: string, required = false, defaultValue?: string): ParamDoc =>
  param(`options.style.${name}`, HEX_COLOR, description, required, defaultValue)
const bool = (name: string, description: string, required = false, defaultValue?: string): ParamDoc =>
  param(`options.style.${name}`, 'boolean', description, required, defaultValue)
const hr = (description = '高度参考方式：none 使用绝对高度；clampToGround 贴地；relativeToGround 相对地面。'): ParamDoc =>
  param('options.style.heightReference', HEIGHT_REFERENCE, description, false, "'none'")
const ddc = (): ParamDoc =>
  param('options.style.distanceDisplayCondition', DISTANCE, '相机到对象中心距离位于 [near, far]（米）时才渲染。')
const scale = (): ParamDoc =>
  param('options.style.scaleByDistance', NEAR_FAR, '随相机距离缩放：near/far 为距离阈值，nearValue/farValue 为对应缩放值。')
const orientation = (): ParamDoc =>
  param('options.style.orientation', '{ heading?: number; pitch?: number; roll?: number }', '姿态角，单位均为度；省略字段按 0。')

interface EntityAddSpec {
  key: string
  label: string
  summary: string
  geometryParam: ParamDoc
  styleRequired?: boolean
  extraOptions?: ParamDoc[]
  styleParams: ParamDoc[]
  scenarios: string[]
  body: string
  camera?: [number, number]
}

const ADD_SPECS: EntityAddSpec[] = [
  {
    key: 'polyline',
    label: '线',
    summary: '按有序坐标绘制发光轨迹，可独立配置线宽、深度失败颜色与层次。',
    geometryParam: positionsParam(),
    styleParams: [
      px('width', '线宽（像素）。', false, '3'),
      color('color', '主线颜色，支持带 Alpha 的 8 位十六进制。', false, "'#ffffff'"),
      bool('clampToGround', '是否贴地绘制；为 true 时会忽略坐标中的高度。', false, 'false'),
      color('depthFailMaterial', '被地形或建筑遮挡时使用的颜色；未设置则沿用被遮挡前的主题行为。'),
      px('zIndex', '同位置线的绘制层次，值越大越靠上。', false, '0'),
      ddc(),
    ],
    scenarios: ['折线轨迹', '发光线与遮挡色', 'zIndex 层级', '距离显隐'],
    body: `const id = map.entity.polyline({
  id: 'atlas-polyline',
  positions: [at(-0.018, -0.010, 80), at(-0.006, 0.011, 160), at(0.007, -0.008, 70), at(0.018, 0.009, 150)],
  style: {
    width: 8,
    color: '#5ee8ff',
    clampToGround: false,
    depthFailMaterial: '#ff6ec780',
    zIndex: 12,
    distanceDisplayCondition: { near: 0, far: 30000 },
  },
})
for (let i = 0; i < 4; i += 1) {
  const x = -0.018 + i * 0.012
  map.entity.point({ id: 'atlas-polyline-node-' + i, position: at(x, i % 2 ? 0.009 : -0.010, 150), style: { pixelSize: 16, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
}
caption('atlas-polyline-caption', 'POLYLINE / width 8 · depthFailMaterial', -0.008, -0.019, '#c9f7ff')
log('polyline 已创建：' + id + '，节点 4 个')`,
    camera: [5200, -48],
  },
  {
    key: 'polygon',
    label: '面',
    summary: '由闭合多边形、拉伸高度与轮廓组成的一块发光能量场。',
    geometryParam: positionsParam('多边形外环；首尾不必重复，SDK 会自动闭合。'),
    styleParams: [
      bool('fill', '是否显示填充。', false, 'true'),
      color('fillColor', '面填充色。', false, "'#ffffff66'"),
      bool('outline', '是否显示外轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#ffffff'"),
      px('outlineWidth', '轮廓宽度（像素）。', false, '2'),
      px('height', '底面高度（米）。', false, '0'),
      px('extrudedHeight', '拉伸后的顶面高度（米）；大于 height 时形成柱体。'),
      hr(),
      bool('perPositionHeight', 'true 时每个顶点使用自己的高度，而不是统一 height。', false, 'false'),
    ],
    scenarios: ['平面填充', '带厚度的拉伸体', '顶点独立高度', '轮廓颜色'],
    body: `const id = map.entity.polygon({
  id: 'atlas-polygon',
  positions: [at(-0.017, -0.011), at(0.017, -0.011), at(0.021, 0.003), at(0.007, 0.015), at(-0.013, 0.012)],
  style: {
    fill: true,
    fillColor: '#5ee8ff55',
    outline: true,
    outlineColor: '#d8fcff',
    outlineWidth: 4,
    height: 15,
    extrudedHeight: 210,
    heightReference: 'none',
    perPositionHeight: false,
  },
})
map.entity.polyline({ id: 'atlas-polygon-top', positions: [at(-0.017, -0.011, 212), at(0.017, -0.011, 212), at(0.021, 0.003, 212), at(0.007, 0.015, 212), at(-0.013, 0.012, 212)], style: { width: 5, color: '#ffcf70', clampToGround: false } })
caption('atlas-polygon-caption', 'POLYGON / height 15 → extrudedHeight 210', -0.006, -0.018, '#ffe7b0')
log('polygon 已创建：' + id + '，extrudedHeight=210')`,
    camera: [5400, -48],
  },
  {
    key: 'billboard',
    label: '图标',
    summary: '面向相机的发光星标，覆盖图片、缩放、旋转、原点与像素偏移。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      param('options.style.image', 'string', '图片 URL 或 data URL；SVG 建议转成 base64。', true),
      px('width', '图片宽度（像素）。'),
      px('height', '图片高度（像素）。'),
      px('scale', '整体缩放系数，与 width / height 叠加。', false, '1'),
      color('color', '与图片相乘的色调，可用于统一换色。', false, "'#ffffff'"),
      px('rotation', '绕锚点旋转的角度（弧度），逆时针为正。', false, '0'),
      param('options.style.horizontalOrigin', "'left' | 'center' | 'right'", '水平锚点。', false, "'center'"),
      param('options.style.verticalOrigin', "'bottom' | 'center' | 'top'", '垂直锚点。', false, "'center'"),
      param('options.style.pixelOffset', '{ x: number; y: number }', '屏幕像素偏移，在计算原点之后应用。', false, '{ x: 0, y: 0 }'),
      hr(),
      px('disableDepthTestDistance', '小于该距离时关闭深度测试，让图标穿透地球表面显示。'),
      bool('sizeInMeters', '是否按米而不是像素渲染尺寸。', false, 'false'),
      scale(),
      ddc(),
    ],
    scenarios: ['星标 billboard', '旋转与像素偏移', '按距离缩放', '始终置顶'],
    body: `const id = map.entity.billboard({
  id: 'atlas-billboard',
  position: at(0, 0, 180),
  style: {
    image: ICON_IMAGE,
    width: 92,
    height: 92,
    scale: 1.15,
    color: '#c8f6ff',
    rotation: 0.22,
    horizontalOrigin: 'center',
    verticalOrigin: 'center',
    pixelOffset: { x: 0, y: -14 },
    heightReference: 'none',
    disableDepthTestDistance: 50000000,
    sizeInMeters: false,
    scaleByDistance: { near: 1200, nearValue: 1.4, far: 9000, farValue: 0.55 },
    distanceDisplayCondition: { near: 0, far: 30000 },
  },
})
for (let i = 0; i < 12; i += 1) {
  const a = (Math.PI * 2 * i) / 12
  map.entity.point({ id: 'atlas-billboard-rune-' + i, position: at(Math.cos(a) * 0.012, Math.sin(a) * 0.012, 30 + (i % 3) * 50), style: { pixelSize: 10, color: i % 2 ? '#a78bfa' : '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 1 } })
}
caption('atlas-billboard-caption', 'BILLBOARD / scale 1.15 · rotation 0.22 rad', -0.004, -0.018, '#d9e8ff')
log('billboard 已创建：' + id)`,
    camera: [5400, -49],
  },
  {
    key: 'label',
    label: '标注',
    summary: '可读性完整的屏幕文字，覆盖字体、描边、胶囊背景与像素偏移。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      param('options.style.text', 'string', '显示的文本，支持多行。', true),
      param('options.style.font', 'string', 'CSS font 简写，例如 700 20px sans-serif。', false, "'16px sans-serif'"),
      color('fillColor', '文字填充色。', false, "'#ffffff'"),
      color('outlineColor', '文字描边色。', false, "'#000000'"),
      px('outlineWidth', '文字描边宽度。', false, '2'),
      param('options.style.style', "'fill' | 'outline' | 'fill_and_outline'", '文字绘制方式。', false, "'fill'"),
      param('options.style.horizontalOrigin', "'left' | 'center' | 'right'", '水平对齐。', false, "'center'"),
      param('options.style.verticalOrigin', "'bottom' | 'center' | 'top'", '垂直对齐。', false, "'baseline'"),
      param('options.style.pixelOffset', '{ x: number; y: number }', '屏幕像素偏移。', false, '{ x: 0, y: 0 }'),
      px('scale', '文字缩放系数。', false, '1'),
      bool('showBackground', '是否绘制胶囊底色。', false, 'false'),
      color('backgroundColor', '胶囊背景色。', false, "'#000000cc'"),
      param('options.style.backgroundPadding', '{ x: number; y: number }', '胶囊背景的内边距。', false, '{ x: 7, y: 5 }'),
      hr(),
      px('disableDepthTestDistance', '小于该距离时关闭深度测试。'),
      scale(),
      ddc(),
    ],
    scenarios: ['标题文字', '胶囊背景', '完整样式字段', '始终显示在顶层'],
    body: `const id = map.entity.label({
  id: 'atlas-label',
  position: at(0, 0, 260),
  style: {
    text: 'map.entity.label\\n全部入参 · 一次看清',
    font: '700 22px "Microsoft YaHei", sans-serif',
    fillColor: '#e5fbff',
    outlineColor: '#020712',
    outlineWidth: 4,
    style: 'fill_and_outline',
    horizontalOrigin: 'center',
    verticalOrigin: 'center',
    pixelOffset: { x: 0, y: 0 },
    scale: 1,
    showBackground: true,
    backgroundColor: '#07152bee',
    backgroundPadding: { x: 16, y: 10 },
    heightReference: 'none',
    disableDepthTestDistance: 50000000,
    scaleByDistance: { near: 1500, nearValue: 1.25, far: 9000, farValue: 0.65 },
    distanceDisplayCondition: { near: 0, far: 30000 },
  },
})
map.entity.cylinder({ id: 'atlas-label-stem', position: at(0, 0, 80), style: { length: 150, topRadius: 14, bottomRadius: 42, color: '#a78bfa', outline: true, outlineColor: '#efe8ff' } })
caption('atlas-label-caption', 'LABEL / font · outline · backgroundPadding', 0, -0.017, '#e8dcff')
log('label 已创建：' + id + '，文本长度=' + map.entity.get(id).style.text.length)`,
    camera: [5200, -48],
  },
  {
    key: 'model',
    label: '模型',
    summary: '加载本地 glTF 信标，验证缩放、混合模式和轮廓高光。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      param('options.style.uri', 'string', 'glTF / GLB 的 URL。', true),
      px('scale', '模型整体缩放。', false, '1'),
      px('minimumPixelSize', '模型最小渲染像素，拉远时仍保持可见。', false, '0'),
      px('maximumScale', 'minimumPixelSize 生效时的最大缩放上限。'),
      color('color', '与模型相乘的染色。', false, "'#ffffff'"),
      param('options.style.colorBlendMode', "'highlight' | 'replace' | 'mix'", '颜色混合模式：高亮、替换或按 amount 混合。', false, "'highlight'"),
      px('colorBlendAmount', 'mix 模式下颜色的混合比例（0–1）。', false, '0.5'),
      hr(),
      color('silhouetteColor', '轮廓高光颜色。'),
      px('silhouetteSize', '轮廓高光宽度（像素）。'),
      orientation(),
      ddc(),
    ],
    scenarios: ['glTF 信标', '颜色混合', '轮廓高光', '米制姿态'],
    body: `const id = map.entity.model({
  id: 'atlas-model',
  position: at(0, 0, 135),
  style: {
    uri: MODEL_URI,
    scale: 1.15,
    minimumPixelSize: 32,
    maximumScale: 128,
    color: '#9fe9ff',
    colorBlendMode: 'mix',
    colorBlendAmount: 0.32,
    heightReference: 'none',
    silhouetteColor: '#5ee8ff',
    silhouetteSize: 2,
    orientation: { heading: 22, pitch: 0, roll: 0 },
    distanceDisplayCondition: { near: 0, far: 30000 },
  },
})
map.entity.ellipse({ id: 'atlas-model-platform', position: at(0, 0, 4), style: { semiMajorAxis: 680, semiMinorAxis: 680, height: 4, extrudedHeight: 28, fill: true, fillColor: '#5ee8ff33', outline: true, outlineColor: '#7eeaff', outlineWidth: 3 } })
map.entity.point({ id: 'atlas-model-beacon', position: at(0, 0, 450), style: { pixelSize: 24, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2, disableDepthTestDistance: 50000000 } })
caption('atlas-model-caption', 'MODEL / colorBlendMode mix · silhouetteSize 2', 0, -0.018, '#c9f7ff')
log('model 已创建：' + id + '，uri=' + map.entity.get(id).style.uri)`,
    camera: [4000, -38],
  },
  {
    key: 'box',
    label: '盒体',
    summary: '有长宽高、姿态与描边的方盒，是搭建立方体装置的基础几何体。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      param('options.style.dimensions', '{ length: number; width: number; height: number }', '盒体三个方向的尺寸（米），三项都必填。', true),
      color('color', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否绘制轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
      orientation(),
    ],
    scenarios: ['立方体', '非等比尺寸', '姿态旋转', '发光描边'],
    body: `const id = map.entity.box({
  id: 'atlas-box',
  position: at(0, 0, 170),
  style: {
    dimensions: { length: 860, width: 620, height: 320 },
    color: '#328dffbb',
    outline: true,
    outlineColor: '#d6fcff',
    outlineWidth: 3,
    heightReference: 'none',
    orientation: { heading: 24, pitch: 0, roll: 0 },
  },
})
map.entity.point({ id: 'atlas-box-core', position: at(0, 0, 430), style: { pixelSize: 26, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2, disableDepthTestDistance: 50000000 } })
caption('atlas-box-caption', 'BOX / dimensions 860 × 620 × 320', 0, -0.016, '#d4f7ff')
log('box 已创建：' + id + '，dimensions=' + JSON.stringify(map.entity.get(id).style.dimensions))`,
    camera: [4300, -38],
  },
  {
    key: 'cylinder',
    label: '圆柱',
    summary: '上窄下宽或等径的圆柱，覆盖半径、长度、轮廓与高度参考。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      px('length', '圆柱高度（米）。', true),
      px('topRadius', '顶面半径（米）。', true),
      px('bottomRadius', '底面半径（米）。', true),
      color('color', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
      orientation(),
    ],
    scenarios: ['能量光柱', '收缩圆锥', '轮廓描边', '姿态控制'],
    body: `const id = map.entity.cylinder({
  id: 'atlas-cylinder',
  position: at(0, 0, 240),
  style: {
    length: 440,
    topRadius: 32,
    bottomRadius: 130,
    color: '#b47affbb',
    outline: true,
    outlineColor: '#f4ebff',
    outlineWidth: 3,
    heightReference: 'none',
    orientation: { heading: 0, pitch: 0, roll: 0 },
  },
})
for (let i = 0; i < 3; i += 1) {
  map.entity.ellipse({ id: 'atlas-cylinder-ring-' + i, position: at(0, 0, 5 + i * 3), style: { semiMajorAxis: 560 - i * 130, semiMinorAxis: 560 - i * 130, height: 5 + i * 3, fill: false, outline: true, outlineColor: i === 1 ? '#ffcf70' : '#5ee8ff', outlineWidth: 2 } })
}
caption('atlas-cylinder-caption', 'CYLINDER / topRadius 32 · bottomRadius 130 · length 440', 0, -0.017, '#ecdfff')
log('cylinder 已创建：' + id)`,
    camera: [4100, -40],
  },
  {
    key: 'ellipse',
    label: '椭圆',
    summary: '可拉伸的圆 / 椭圆环，常用于平台、能量环和区域底座。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      px('semiMajorAxis', '长半轴（米）。', true),
      px('semiMinorAxis', '短半轴（米）。', true),
      px('height', '底面高度（米）。', false, '0'),
      px('extrudedHeight', '拉伸顶面高度（米）。'),
      px('rotation', '旋转角度（弧度）。', false, '0'),
      bool('fill', '是否填充。', false, 'true'),
      color('fillColor', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
    ],
    scenarios: ['圆形平台', '椭圆环', '带高度拉伸', '旋转与透明填充'],
    body: `const id = map.entity.ellipse({
  id: 'atlas-ellipse',
  position: at(0, 0, 10),
  style: {
    semiMajorAxis: 900,
    semiMinorAxis: 580,
    height: 8,
    extrudedHeight: 90,
    rotation: 0.35,
    fill: true,
    fillColor: '#5ee8ff55',
    outline: true,
    outlineColor: '#d9fbff',
    outlineWidth: 4,
    heightReference: 'none',
  },
})
map.entity.ellipse({ id: 'atlas-ellipse-inner', position: at(0, 0, 100), style: { semiMajorAxis: 520, semiMinorAxis: 280, height: 100, rotation: 0.35, fill: false, outline: true, outlineColor: '#ffcf70', outlineWidth: 3 } })
caption('atlas-ellipse-caption', 'ELLIPSE / semiMajorAxis 900 · extrudedHeight 90', 0, -0.018, '#d9f7ff')
log('ellipse 已创建：' + id)`,
    camera: [4700, -43],
  },
  {
    key: 'ellipsoid',
    label: '椭球',
    summary: '三轴半径独立的椭球体，可表现能量核心或悬浮巨构。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      param('options.style.radii', '{ x: number; y: number; z: number }', 'x / y / z 三个轴向上的半径（米）。', true),
      color('color', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
      orientation(),
    ],
    scenarios: ['球状核心', '三轴椭球', '发光轮廓', '姿态旋转'],
    body: `const id = map.entity.ellipsoid({
  id: 'atlas-ellipsoid',
  position: at(0, 0, 280),
  style: {
    radii: { x: 420, y: 340, z: 280 },
    color: '#7b61ffbb',
    outline: true,
    outlineColor: '#eee8ff',
    outlineWidth: 3,
    heightReference: 'none',
    orientation: { heading: 28, pitch: 12, roll: 0 },
  },
})
map.entity.ellipsoid({ id: 'atlas-ellipsoid-halo', position: at(0, 0, 280), style: { radii: { x: 520, y: 440, z: 360 }, color: '#5ee8ff11', outline: true, outlineColor: '#5ee8ff', outlineWidth: 2 } })
caption('atlas-ellipsoid-caption', 'ELLIPSOID / radii 420 × 340 × 280', 0, -0.018, '#e2dbff')
log('ellipsoid 已创建：' + id)`,
    camera: [4200, -40],
  },
  {
    key: 'corridor',
    label: '廊道',
    summary: '沿中心线向两侧展开的带状区域，可贴地或拉伸成截面。',
    geometryParam: positionsParam('廊道中心线坐标序列。'),
    styleRequired: true,
    styleParams: [
      px('width', '廊道总宽度（米）。', true),
      px('height', '底面高度（米）。', false, '0'),
      px('extrudedHeight', '拉伸顶面高度（米）。'),
      bool('fill', '是否填充。', false, 'true'),
      color('fillColor', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
    ],
    scenarios: ['弧形廊道', '发光通道', '带高度拉伸', '轮廓强调'],
    body: `const id = map.entity.corridor({
  id: 'atlas-corridor',
  positions: [at(-0.021, -0.012), at(-0.010, 0.006), at(0.005, 0.013), at(0.021, 0.005)],
  style: {
    width: 300,
    height: 10,
    extrudedHeight: 150,
    fill: true,
    fillColor: '#35baff66',
    outline: true,
    outlineColor: '#d7fcff',
    outlineWidth: 3,
    heightReference: 'none',
  },
})
for (let i = 0; i < 5; i += 1) {
  map.entity.point({ id: 'atlas-corridor-node-' + i, position: at(-0.021 + i * 0.0105, -0.012 + i * 0.0055, 170), style: { pixelSize: 14, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
}
caption('atlas-corridor-caption', 'CORRIDOR / width 300 · extrudedHeight 150', 0, -0.018, '#d4f8ff')
log('corridor 已创建：' + id)`,
    camera: [5300, -48],
  },
  {
    key: 'rectangle',
    label: '矩形',
    summary: '按西 / 南 / 东 / 北四至坐标定义区域，适合底板、围栏和拉伸场。',
    geometryParam: param('options.style.coordinates', '{ west: number; south: number; east: number; north: number }', '矩形四至（经纬度，单位度），放在 style 中而不是 position。', true),
    styleRequired: true,
    styleParams: [
      px('height', '底面高度（米）。', false, '0'),
      px('extrudedHeight', '拉伸顶面高度（米）。'),
      px('rotation', '绕矩形中心的旋转角（弧度）。', false, '0'),
      bool('fill', '是否填充。', false, 'true'),
      color('fillColor', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
    ],
    scenarios: ['四至坐标', '拉伸围栏', '旋转区域', '透明底板'],
    body: `const id = map.entity.rectangle({
  id: 'atlas-rectangle',
  style: {
    coordinates: { west: ORIGIN.lng - 0.021, south: ORIGIN.lat - 0.016, east: ORIGIN.lng + 0.021, north: ORIGIN.lat + 0.016 },
    height: 10,
    extrudedHeight: 110,
    rotation: 0.08,
    fill: true,
    fillColor: '#735cff44',
    outline: true,
    outlineColor: '#c7dbff',
    outlineWidth: 4,
    heightReference: 'none',
  },
})
map.entity.polyline({ id: 'atlas-rectangle-beam', positions: [at(-0.012, -0.004, 330), at(0.012, 0.004, 330)], style: { width: 10, color: '#5ee8ff', clampToGround: false } })
caption('atlas-rectangle-caption', 'RECTANGLE / coordinates 四至 + extrudedHeight 110', 0, -0.019, '#e1dcff')
log('rectangle 已创建：' + id)`,
    camera: [4800, -46],
  },
  {
    key: 'wall',
    label: '墙',
    summary: '沿折线立起的可变高度墙幕，每个顶点可分别设置最小 / 最大高度。',
    geometryParam: positionsParam('墙体底部中心线坐标序列。'),
    styleRequired: true,
    styleParams: [
      param('options.style.maximumHeights', 'number[]', '每个顶点的墙顶高度（米）；长度可与 positions 对齐。'),
      param('options.style.minimumHeights', 'number[]', '每个顶点的墙底高度（米）；长度可与 positions 对齐。'),
      bool('fill', '是否填充。', false, 'true'),
      color('fillColor', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
    ],
    scenarios: ['等高墙幕', '每组顶点不同高度', '发光边线', '中心线定位'],
    body: `const heights = [140, 320, 460, 260, 180]
const id = map.entity.wall({
  id: 'atlas-wall',
  positions: [at(-0.020, -0.010), at(-0.011, 0.008), at(0, 0.013), at(0.011, 0.006), at(0.021, -0.011)],
  style: {
    minimumHeights: [0, 20, 40, 20, 0],
    maximumHeights: heights,
    fill: true,
    fillColor: '#4d74ff88',
    outline: true,
    outlineColor: '#d6f7ff',
    outlineWidth: 3,
  },
})
heights.forEach((height, i) => {
  map.entity.point({ id: 'atlas-wall-crest-' + i, position: at([-0.020, -0.011, 0, 0.011, 0.021][i], [-0.010, 0.008, 0.013, 0.006, -0.011][i], height + 10), style: { pixelSize: 14, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
})
caption('atlas-wall-caption', 'WALL / maximumHeights [140, 320, 460, 260, 180]', 0, -0.018, '#d9f8ff')
log('wall 已创建：' + id + '，最高点=' + Math.max(...heights))`,
    camera: [4700, -35],
  },
  {
    key: 'polylineVolume',
    label: '管线体',
    summary: '让圆形、矩形或多边形截面沿中心线扫掠，生成能量管道。',
    geometryParam: positionsParam('扫掠中心线坐标序列。'),
    styleRequired: true,
    styleParams: [
      param('options.style.shape', "{ type: 'circle'; radius: number } | { type: 'rectangle'; length: number; width: number } | { type: 'polygon'; points: Array<{ x: number; y: number }> }", '扫掠截面，三选一。', true),
      bool('fill', '是否填充。', false, 'true'),
      color('fillColor', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
    ],
    scenarios: ['圆形能量管', '矩形截面', '自定义多边形截面', '折线中心线'],
    body: `const id = map.entity.polylineVolume({
  id: 'atlas-tube',
  positions: [at(-0.020, -0.011, 80), at(-0.008, 0.006, 190), at(0.007, 0.010, 110), at(0.021, -0.005, 180)],
  style: {
    shape: { type: 'circle', radius: 78 },
    fill: true,
    fillColor: '#39c8ffaa',
    outline: true,
    outlineColor: '#e4fcff',
    outlineWidth: 3,
  },
})
for (let i = 0; i < 5; i += 1) {
  const a = (Math.PI * 2 * i) / 5
  map.entity.point({ id: 'atlas-tube-pulse-' + i, position: at(Math.cos(a) * 0.017, Math.sin(a) * 0.010, 230 + (i % 2) * 60), style: { pixelSize: 12, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
}
caption('atlas-tube-caption', 'POLYLINVOLUME / shape circle radius 78', 0, -0.018, '#d2f5ff')
log('polylineVolume 已创建：' + id)`,
    camera: [5200, -45],
  },
  {
    key: 'plane',
    label: '平面',
    summary: '带法向和米制尺寸的平面，适合光幕、广告牌与空间参考面。',
    geometryParam: positionParam(),
    styleRequired: true,
    styleParams: [
      param('options.style.dimensions', '{ x: number; y: number }', '平面自身坐标系的宽、高（米）。', true),
      param('options.style.normal', '{ x: number; y: number; z: number }', '平面外法向方向；决定朝向与左右手系。', true),
      color('color', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      orientation(),
    ],
    scenarios: ['悬浮光幕', '法向控制朝向', '旋转平面', '透明能量片'],
    body: `const id = map.entity.plane({
  id: 'atlas-plane',
  position: at(0, 0, 230),
  style: {
    dimensions: { x: 900, y: 520 },
    normal: { x: 0, y: 0, z: 1 },
    color: '#6e65ff66',
    outline: true,
    outlineColor: '#dfe4ff',
    outlineWidth: 3,
    orientation: { heading: 22, pitch: 58, roll: 0 },
  },
})
map.entity.point({ id: 'atlas-plane-anchor-a', position: at(-0.010, -0.004, 40), style: { pixelSize: 14, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })
map.entity.point({ id: 'atlas-plane-anchor-b', position: at(0.010, 0.004, 420), style: { pixelSize: 14, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
caption('atlas-plane-caption', 'PLANE / dimensions 900 × 520 · normal (0,0,1)', 0, -0.018, '#e4deff')
log('plane 已创建：' + id)`,
    camera: [4300, -43],
  },
  {
    key: 'path',
    label: '轨迹',
    summary: '由带时间的采样点驱动，可显示 leadTime / trailTime 时间窗和插值曲线。',
    geometryParam: param('options.samples', 'Array<{ time: string; position: PositionInput }>', '按时间排列的位置采样；time 接受 ISO 8601 字符串。', true),
    styleParams: [
      px('width', '轨迹线宽。', false, '3'),
      color('color', '轨迹颜色。', false, "'#ffffff'"),
      px('leadTime', '向未来显示的时间（秒）。', false, '0'),
      px('trailTime', '向过去保留的尾迹时间（秒）。', false, '0'),
      px('resolution', '每段插值的采样间隔（秒）。', false, '60'),
      ddc(),
      param('options.style.interpolation', "{ type: 'linear' | 'lagrange' | 'hermite'; degree?: number }", '采样点之间的插值方式；lagrange / hermite 可指定多项式阶数。', false, "{ type: 'linear' }"),
    ],
    scenarios: ['五秒轨迹', 'linear / lagrange / hermite', 'tailTime 时间窗', '时间时钟驱动'],
    body: `map.clock.set({
  startTime: '2026-01-01T00:00:00Z',
  stopTime: '2026-01-01T00:20:00Z',
  currentTime: '2026-01-01T00:16:00Z',
  multiplier: 1,
  shouldAnimate: false,
})
const id = map.entity.path({
  id: 'atlas-path',
  samples: [
    { time: '2026-01-01T00:10:00Z', position: at(-0.018, -0.011, 160) },
    { time: '2026-01-01T00:12:00Z', position: at(-0.009, 0.007, 320) },
    { time: '2026-01-01T00:14:00Z', position: at(0.002, 0.012, 180) },
    { time: '2026-01-01T00:16:00Z', position: at(0.010, -0.005, 360) },
    { time: '2026-01-01T00:18:00Z', position: at(0.020, 0.008, 240) },
  ],
  style: {
    width: 8,
    color: '#ffcf70',
    leadTime: 0,
    trailTime: 1200,
    resolution: 30,
    distanceDisplayCondition: { near: 0, far: 30000 },
    interpolation: { type: 'lagrange', degree: 4 },
  },
})
caption('atlas-path-caption', 'PATH / lagrange degree 4 · trailTime 1200 s', 0, -0.018, '#ffe6b1')
log('path 已创建：' + id + '，samples=' + map.entity.get(id).samples.length)`,
    camera: [5300, -47],
  },
  {
    key: 'particleSystem',
    label: '粒子系统',
    summary: '围绕发射器持续喷发的粒子场，开放颜色、寿命、速度、爆发与本地更新回调。',
    geometryParam: positionParam(),
    styleRequired: true,
    extraOptions: [
      param('options.updateCallback', '(particle: Cesium.Particle, dt: number) => void', '仅本端生效的逐帧粒子回调；不进入 descriptor、同步与快照。'),
    ],
    styleParams: [
      param('options.style.image', 'string', '粒子贴图 URL 或 data URL。', true),
      color('startColor', '粒子出生颜色。', false, "'#ffffff'"),
      color('endColor', '粒子消亡颜色。', false, "'#ffffff00'"),
      px('startScale', '初始缩放。', false, '1'),
      px('endScale', '结束缩放。', false, '1'),
      px('minimumParticleLife', '最短寿命（秒）。'),
      px('maximumParticleLife', '最长寿命（秒）。'),
      px('minimumSpeed', '最小初速度。'),
      px('maximumSpeed', '最大初速度。'),
      px('imageSize', '粒子统一像素尺寸；与 minimumImageSize / maximumImageSize 互斥，二选一。'),
      param('options.style.minimumImageSize', '{ x: number; y: number }', '粒子最小宽高（像素）。'),
      param('options.style.maximumImageSize', '{ x: number; y: number }', '粒子最大宽高（像素）。'),
      px('emissionRate', '每秒发射数量。'),
      px('lifetime', '系统存活时间（秒）；省略表示无限。'),
      bool('loop', 'lifetime 结束后是否循环。', false, 'true'),
      param('options.style.bursts', 'Array<{ time: number; minimum: number; maximum: number }>', '定时爆发粒子的配置。'),
      px('minimumMass', '粒子最小质量。'),
      px('maximumMass', '粒子最大质量。'),
      bool('sizeInMeters', '粒子尺寸是否使用米。', false, 'false'),
      param('options.style.emitter', "{ type: 'circle' | 'sphere' | 'cone' | 'box'; radius?: number; angle?: number; length?: number; width?: number; height?: number }", '发射器类型及其几何字段。', false, "{ type: 'circle', radius: 30 }"),
      orientation(),
    ],
    scenarios: ['发光粒子云', '颜色与缩放随寿命变化', 'emitter 发射器', 'updateCallback 本地回调'],
    body: `const id = map.entity.particleSystem({
  id: 'atlas-particles',
  position: at(0, 0, 200),
  updateCallback: (particle, dt) => {
    particle.velocity.x *= 0.999
  },
  style: {
    image: SPARK_IMAGE,
    startColor: '#7ef4ff',
    endColor: '#a978ff00',
    startScale: 0.7,
    endScale: 2.1,
    minimumParticleLife: 1.4,
    maximumParticleLife: 3.2,
    minimumSpeed: 24,
    maximumSpeed: 96,
    minimumImageSize: { x: 10, y: 10 },
    maximumImageSize: { x: 38, y: 38 },
    emissionRate: 56,
    lifetime: 16,
    loop: true,
    bursts: [{ time: 1, minimum: 14, maximum: 26 }],
    minimumMass: 0.4,
    maximumMass: 1.4,
    sizeInMeters: false,
    emitter: { type: 'sphere', radius: 70 },
    orientation: { heading: 0, pitch: 0, roll: 0 },
  },
})
map.entity.ellipse({ id: 'atlas-particles-base', position: at(0, 0, 5), style: { semiMajorAxis: 500, semiMinorAxis: 500, height: 5, extrudedHeight: 35, fill: true, fillColor: '#5df2b322', outline: true, outlineColor: '#5df2b3', outlineWidth: 3 } })
caption('atlas-particles-caption', 'PARTICLE SYSTEM / sphere emitter · emissionRate 56', 0, -0.018, '#c5ffef')
log('particleSystem 已创建：' + id + '，emitter=' + map.entity.get(id).style.emitter.type)`,
    camera: [4300, -36],
  },
]

function createAddMethod(spec: EntityAddSpec): MethodSeed {
  const id = `map.entity.${spec.key}.add`
  return {
    id,
    signature: `map.entity.${spec.key}(options): string`,
    title: `创建${spec.label}`,
    summary: spec.summary,
    description: `演示 map.entity.${spec.key} 的创建、坐标系、样式与图层归属。示例把几何体放到 ORIGIN 上方，并逐项打开下方列出的 Style 字段；所有字段名与 SDK 的 ${spec.key} 样式定义一一对应。`,
    returns: 'string — 新对象的唯一 id，可用于后续 get / update / remove。',
    params: [
      param('options', `${spec.key[0]!.toUpperCase()}${spec.key.slice(1)}CreateOptions`, '创建配置对象，以下字段全部位于 options 下。', true),
      ...BASE_OPTIONS,
      spec.geometryParam,
      param('options.style', `${spec.key[0]!.toUpperCase()}${spec.key.slice(1)}Style`, '对象样式；未填写的字段采用 SDK 默认值。', Boolean(spec.styleRequired)),
      ...spec.styleParams,
      ...(spec.extraOptions ?? []),
    ],
    scenarios: spec.scenarios,
    code: `${STAGE_FLOOR}\n\n${CAPTION_HELPER}\n\n${spec.body}\n\n${SHOWCASE_CAMERA.replace('5600', String(spec.camera?.[0] ?? 5200)).replace('-52', String(spec.camera?.[1] ?? -48))}`,
  }
}

export const ENTITY_ADD_METHODS: MethodSeed[] = ADD_SPECS.map(createAddMethod)

export const ENTITY_ADD_GROUPS: EntityGroupSeed[] = ADD_SPECS.map((spec, index) => ({
  id: `entity:${spec.key}`,
  access: `map.entity.${spec.key}`,
  label: spec.label,
  summary: spec.summary,
  methods: [ENTITY_ADD_METHODS[index]!],
}))

export const ENTITY_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  ADD_SPECS.map((spec) => [spec.key, spec.label]),
)
