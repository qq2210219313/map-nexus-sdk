import { param, withStage } from './core'
import type { EntityGroupSeed, MethodSeed, ParamDoc } from './types'
import { addBodyFromKit, buildEntityOpsMethods, type EntityOpsKit } from './entity-ops'
import { getOpsKit } from './entity-kits'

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
      px('rotation', '绕锚点旋转的角度（单位为度），逆时针为正。', false, '0'),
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
      px('rotation', '旋转角度（单位为度）。', false, '0'),
      bool('fill', '是否填充。', false, 'true'),
      color('fillColor', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
    ],
    scenarios: ['圆形平台', '椭圆环', '带高度拉伸', '旋转与透明填充'],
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
      px('rotation', '绕矩形中心的旋转角（单位为度）。', false, '0'),
      bool('fill', '是否填充。', false, 'true'),
      color('fillColor', '填充色。', false, "'#ffffff'"),
      bool('outline', '是否显示轮廓。', false, 'true'),
      color('outlineColor', '轮廓颜色。', false, "'#000000'"),
      px('outlineWidth', '轮廓宽度。', false, '1'),
      hr(),
    ],
    scenarios: ['四至坐标', '拉伸围栏', '旋转区域', '透明底板'],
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
  },
]

function createAddMethod(spec: EntityAddSpec, kit: EntityOpsKit): MethodSeed {
  const id = `map.entity.${spec.key}.add`
  return {
    id,
    signature: `map.entity.${spec.key}(options): string`,
    title: `创建${spec.label}`,
    summary: `${spec.summary} 同屏绘制 7 种不同样式的${spec.label}与 1 个隐藏对照。`,
    description: `一次创建 7 个不同样式的 ${spec.key} 与 1 个隐藏对照（selfVisible:false），排列在 ORIGIN 附近的 4×2 网格上；每个对象旁的中文标签说明它突出的参数，Style 字段与创建入口都在下方参数表中逐项列出。示例还会通过 log 读回首个变体的 style 与隐藏对象的 selfVisible，验证创建结果。`,
    returns: 'string — 新对象的唯一 id，可用于后续 get / update / remove。',
    params: [
      param('options', `${spec.key[0]!.toUpperCase()}${spec.key.slice(1)}CreateOptions`, '创建配置对象，以下字段全部位于 options 下。', true),
      ...BASE_OPTIONS,
      spec.geometryParam,
      param('options.style', `${spec.key[0]!.toUpperCase()}${spec.key.slice(1)}Style`, '对象样式；未填写的字段采用 SDK 默认值。', Boolean(spec.styleRequired)),
      ...spec.styleParams,
      ...(spec.extraOptions ?? []),
    ],
    scenarios: ['多样式同屏对比', '7 个可见变体 + 1 个隐藏对照', ...spec.scenarios],
    code: withStage(addBodyFromKit(kit), 6000, -52),
  }
}

export const ENTITY_ADD_METHODS: MethodSeed[] = ADD_SPECS.map((spec) => createAddMethod(spec, getOpsKit(spec.key)))

/** particleSystem 独有的本端逐帧回调入口。 */
export const PARTICLE_CALLBACK_METHOD: MethodSeed = {
  id: 'map.entity.particleSystem.setParticleUpdateCallback',
  signature: 'map.entity.setParticleUpdateCallback(id, callback): void',
  title: '设置粒子逐帧回调',
  summary: '给粒子系统设置只在本地生效的逐帧回调，再传 undefined 清除回调并验证对象仍存在。',
  description:
    'setParticleUpdateCallback 是 particleSystem 独有的额外入口：回调在每帧对每个粒子调用，可修改速度、颜色等运行时属性。它只在本端生效，不进入 descriptor、同步与快照；传 undefined 可清除回调，粒子系统对象本身仍保留。示例在同屏创建两个锥形 / 球形粒子系统，只给左侧设置旋转回调，方便对照。',
  returns: 'void。回调保存在注册表本地，get / exportState 不会返回该函数。',
  params: [
    param('id', 'string', 'particleSystem 对象的 id；不可用于其他类型。', true),
    param('callback', '(particle: Cesium.Particle, dt: number) => void | undefined', '逐帧回调；传 undefined 清除已有回调。', true),
  ],
  scenarios: ['设置逐帧回调', '修改粒子速度', '不进入 descriptor / 快照', '传 undefined 清除回调', '两个粒子系统同屏对照'],
  code: withStage(`map.clock.set({ shouldAnimate: true, multiplier: 1 })

const base = {
  image: SPARK_IMAGE,
  startScale: 0.6,
  endScale: 1.8,
  minimumParticleLife: 1.2,
  maximumParticleLife: 2.8,
  minimumSpeed: 26,
  maximumSpeed: 72,
  minimumImageSize: { x: 6, y: 6 },
  maximumImageSize: { x: 26, y: 26 },
  emissionRate: 24,
}

const withCallback = map.entity.particleSystem({
  id: 'atlas-particle-callback',
  position: at(-0.011, 0, 230),
  style: { ...base, startColor: '#ffcf70', endColor: '#ff6ec700', emitter: { type: 'cone', angle: 24 } },
})
const plain = map.entity.particleSystem({
  id: 'atlas-particle-callback-plain',
  position: at(0.011, 0, 230),
  style: { ...base, startColor: '#7ef4ff', endColor: '#a978ff00', emitter: { type: 'sphere', radius: 30 } },
})

// 只对本端的这个粒子系统生效：让粒子绕原点缓慢旋转并减速
map.entity.setParticleUpdateCallback(withCallback, (particle) => {
  particle.velocity.x += -particle.position.y * 0.0003
  particle.velocity.y += particle.position.x * 0.0003
  particle.velocity.z *= 0.995
})

log('已设置本端回调：' + withCallback + '；descriptor 里不含回调字段=' + !('updateCallback' in map.entity.get(withCallback)))
caption('atlas-particle-callback-note', '左侧：逐帧回调改变粒子速度；右侧：未设置回调', 0, -0.014, '#ffe7b0')

map.entity.setParticleUpdateCallback(withCallback, undefined)
log('已传 undefined 清除回调；粒子系统仍存在=' + map.entity.has(withCallback))`),
}

/** 17 个实体类型（含 point）的方法全集：每个类型都统一提供 8 个通用方法。 */
export const ENTITY_GROUPS: EntityGroupSeed[] = ADD_SPECS.map((spec, index) => {
  const methods = [ENTITY_ADD_METHODS[index]!, ...buildEntityOpsMethods(getOpsKit(spec.key))]
  if (spec.key === 'particleSystem') methods.push(PARTICLE_CALLBACK_METHOD)
  return {
    id: `entity:${spec.key}`,
    access: `map.entity.${spec.key}`,
    label: spec.label,
    summary: `${spec.label}类型的方法全集：add 一次看 7 种不同样式与全部入参，update / get / has / listByLayer / setSelfVisible / changeLayer / remove 与点类型逐一对应。`,
    methods,
  }
})
