import { param, withStage } from './core'
import type { MethodSeed, ParamDoc } from './types'

const styleParam = (name: string, description: string, type = 'number'): ParamDoc =>
  param(`options.style.${name}`, type, description)

const MOUSE_METHODS: MethodSeed[] = [
  {
    id: 'map.mouseEvent.leftClick',
    signature: 'map.mouseEvent.leftClick(cb): string',
    title: '监听地图左键点击',
    summary: '注册左键回调，读取屏幕坐标、经纬高、笛卡尔坐标与原生事件；onCleanup 退订。',
    description:
      'leftClick(cb) 在用户点击地球时触发，回调参数 MouseEventPayload 同时给出 screen、lngLat、cartesian 与 nativeEvent。示例在中心放一个发光点，注册监听并在 RUN OUTPUT 打印点击结果；onCleanup 使用 unLeftClick(token) 防止泄漏。',
    returns: 'string — 订阅 token，用于 unLeftClick(token) 或 off(token)。',
    params: [param('cb', '(event: MouseEventPayload) => void', '点击回调，示例读取 event.lngLat 与 event.screen。', true)],
    scenarios: ['注册左键回调', '读取 lngLat', '读取 screen', 'onCleanup 自动退订', '请在舞台左键点击体验'],
    code: withStage(`const id = 'atlas-left-click-point'
map.entity.point({ id, position: at(0, 0, 60), style: { pixelSize: 34, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 3, disableDepthTestDistance: 50000000 } })
caption('atlas-click-hint', '左键点击地图，查看 RUN OUTPUT', 0, -0.012, '#d6f8ff')
const token = map.mouseEvent.leftClick((event) => {
  log('leftClick：screen=' + event.screen.x.toFixed(0) + ',' + event.screen.y.toFixed(0) + '，lng=' + event.lngLat.lng.toFixed(5) + '，lat=' + event.lngLat.lat.toFixed(5))
})
onCleanup(() => map.mouseEvent.unLeftClick(token))
log('已注册左键监听，token=' + token + '。点击地图后输出坐标。')`),
  },
  {
    id: 'map.mouseEvent.rightClick',
    signature: 'map.mouseEvent.rightClick(cb): string',
    title: '监听地图右键点击',
    summary: '注册右键回调并返回 token，右键点击时读取地理坐标，onCleanup 退订。',
    description:
      'rightClick 与 leftClick 参数形状一致，但由鼠标右键触发。示例注册回调、打印返回值 token，并用 onCleanup → unRightClick 释放。',
    returns: 'string — 订阅 token，用于 unRightClick(token) 或 off(token)。',
    params: [param('cb', '(event: MouseEventPayload) => void', '右键回调；读取 event.lngLat 与 event.screen。', true)],
    scenarios: ['注册右键回调', '获取 token', '读取右键位置', 'onCleanup 自动退订'],
    code: withStage(`map.entity.point({ id: 'atlas-right-click-point', position: at(0, 0, 60), style: { pixelSize: 34, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 3, disableDepthTestDistance: 50000000 } })
caption('atlas-rightclick-hint', '右键点击地图，查看 RUN OUTPUT', 0, -0.012, '#ffe8ba')
const token = map.mouseEvent.rightClick((event) => {
  log('rightClick：lng=' + event.lngLat.lng.toFixed(5) + '，lat=' + event.lngLat.lat.toFixed(5) + '，screen=' + event.screen.x.toFixed(0) + ',' + event.screen.y.toFixed(0))
})
onCleanup(() => map.mouseEvent.unRightClick(token))
log('已注册右键监听，token=' + token)`),
  },
  {
    id: 'map.mouseEvent.move',
    signature: 'map.mouseEvent.move(cb): string',
    title: '监听鼠标移动',
    summary: '注册 move 回调，用 240ms 节流输出鼠标经纬高，避免高频日志淹没面板。',
    description:
      'move(cb) 在指针移动时持续触发。示例在内层按时间节流（约 240ms 最多一条日志），记录自上次打印以来的移动次数，再输出当前 pointer 的地理坐标；onCleanup 用 unMove 退订。',
    returns: 'string — 订阅 token。',
    params: [param('cb', '(event: MouseEventPayload) => void', '移动回调；event.lngLat 可能为空，应先判断。', true)],
    scenarios: ['注册 move 回调', '节流输出经纬高', '安全处理空 lngLat', 'onCleanup 退订'],
    code: withStage(`map.entity.ellipse({ id: 'atlas-move-platform', position: at(0, 0, 20), style: { semiMajorAxis: 900, semiMinorAxis: 900, height: 20, fill: true, fillColor: '#5ee8ff22', outline: true, outlineColor: '#5ee8ff', outlineWidth: 2 } })
let last = 0
let count = 0
let skipped = 0
const token = map.mouseEvent.move((event) => {
  count += 1
  const now = performance.now()
  if (now - last < 240) return
  last = now
  if (!event.lngLat) { skipped += 1; return }
  log('move #' + count + '：lng=' + event.lngLat.lng.toFixed(5) + '，lat=' + event.lngLat.lat.toFixed(5) + '，screen=' + event.screen.x.toFixed(0) + ',' + event.screen.y.toFixed(0))
})
onCleanup(() => map.mouseEvent.unMove(token))
log('已注册 move 监听，token=' + token + '，节流 240ms')`),
  },
  {
    id: 'map.mouseEvent.pick',
    signature: 'map.mouseEvent.pick(screen): PickResult[]',
    title: '按屏幕坐标拾取',
    summary: '把点的世界坐标投影为屏幕坐标，再交给 pick 读取完整 PickResult。',
    description:
      'pick(screen) 不需要真实鼠标事件：传入 { x, y } 像素坐标即可。示例创建带 meta 的点，用 utils.worldToScreen 定位它，再调用 pick，输出首条结果的 type / id / meta。普通点击舞台底部也会用同一 API 更新拾取结果。',
    returns: 'PickResult[] — 命中的对象列表，含 EntityInfo、screen、mouse、world。',
    params: [param('screen', '{ x: number; y: number }', '相对 Cesium 画布左上角的屏幕坐标（像素）。', true)],
    scenarios: ['屏幕坐标输入', '读取 type / id / meta', '读取 world 世界坐标', '支持多对象命中数组'],
    code: withStage(`const id = map.entity.point({ id: 'atlas-pick-target', position: at(0, 0, 80), style: { pixelSize: 38, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 3, disableDepthTestDistance: 50000000 }, meta: { pickable: true } })
const world = map.utils.lngLatToCartesian(ORIGIN.lng, ORIGIN.lat, 80)
const screen = map.utils.worldToScreen(world)
if (screen) {
  const hits = map.mouseEvent.pick(screen)
  log('screen=' + screen.x.toFixed(1) + ',' + screen.y.toFixed(1) + ' → ' + hits.length + ' 个命中')
  if (hits[0]) log('first：type=' + hits[0].type + '，id=' + hits[0].id + '，meta=' + JSON.stringify(hits[0].meta))
} else {
  log('目标点在屏幕外，无法拾取')
}
map.entity.point({ id: 'atlas-pick-companion', position: at(-0.011, 0, 80), style: { pixelSize: 22, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })`),
  },
  {
    id: 'map.mouseEvent.unLeftClick',
    signature: 'map.mouseEvent.unLeftClick(token): void',
    title: '取消左键监听',
    summary: '注册一个只触发一次的监听，立即 unLeftClick(token)，点击时不再输出日志。',
    description:
      'unLeftClick 只能取消 leftClick 返回的 token。示例先注册一个标记 armed=true 的回调，取消后把 armed 设为 false 再点击地图；回调不应执行。onCleanup 中再次调用 unLeftClick 是安全的。',
    returns: 'void。',
    params: [param('token', 'string', 'leftClick 返回的订阅令牌。', true)],
    scenarios: ['leftClick 返回 token', 'unLeftClick(token) 取消', '取消后回调不执行', '重复取消安全'],
    code: withStage(`let armed = true
let called = 0
const token = map.mouseEvent.leftClick(() => { if (armed) called += 1 })
map.mouseEvent.unLeftClick(token)
onCleanup(() => map.mouseEvent.unLeftClick(token))
armed = false
log('unLeftClick 后 armed=' + armed + '，token=' + token + '；现在左键点击地图不应增加 called')
map.entity.point({ id: 'atlas-unleft-point', position: at(0, 0, 70), style: { pixelSize: 30, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 2 } })
caption('atlas-unleft-hint', '监听已取消 · 左键点击不会输出 click 日志', 0, -0.012, '#e1dcff')`),
  },
  {
    id: 'map.mouseEvent.off',
    signature: 'map.mouseEvent.off(token): void',
    title: '通过 token 退订任意鼠标事件',
    summary: '用 off 统一退订 leftClick / rightClick / move 返回的 token。',
    description:
      'off(token) 是 MouseEventManager 的统一退订入口，适用于任意鼠标事件 token。示例从 move 拿到 token 后直接 off，打印 token 并保持一个中心点供交互。',
    returns: 'void。',
    params: [param('token', 'string', '任意鼠标订阅方法返回的 token。', true)],
    scenarios: ['取得 move token', 'off(token) 统一退订', '不必记住具体事件类型'],
    code: withStage(`const token = map.mouseEvent.move(() => {})
map.mouseEvent.off(token)
log('off(token) 已执行，token=' + token)
map.entity.point({ id: 'atlas-mouse-off-point', position: at(0, 0, 70), style: { pixelSize: 30, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })
caption('atlas-mouse-off-hint', 'off(token) 已退订', 0, -0.012, '#d6f8ff')`),
  },
]

const rawSeed = (
  name: string,
  title: string,
  summary: string,
  description: string,
  params: ParamDoc[],
  scenarios: string[],
  optionsCode: string,
  caption: string,
): MethodSeed => ({
  id: `map.raw.${name}`,
  signature: `map.raw.${name}(options): RawDrawResult`,
  title,
  summary,
  description,
  returns: 'RawDrawResult — { id, type, entity, raw, layerId: undefined }；entity / raw 是 Cesium 原生 Entity。',
  params,
  scenarios,
  code: withStage(`const result = map.raw.${name}(${optionsCode})
onCleanup(() => map.getViewer().entities.remove(result.entity))
log('raw 返回：id=' + result.id + '，type=' + result.type + '，layerId=' + result.layerId)
log('进入注册表=' + map.entity.has(result.id) + '，进入图层=' + map.layer.getEntities(map.layer.getMain()).some((item) => item.id === result.id))
caption('atlas-raw-tag', ${JSON.stringify(caption)}, 0, -0.012, '#d6f8ff')`),
})

const RAW_METHODS: MethodSeed[] = [
  rawSeed(
    'point',
    '原生绘制点',
    '绕过注册表与图层，直接用原始点创建 Cesium Entity，并登记 onCleanup 移除。',
    'raw.point 只接受 position 与 PointStyle，不含 id / layerId / meta。返回原生 Entity；它不在注册表、不参与图层与同步，适合作为逃生通道。',
    [
      param('options.position', '[lng, lat, height?] | { lng, lat, height? }', '点的定位。', true),
      styleParam('pixelSize', '像素直径。'),
      styleParam('color', '填充色。', 'string'),
      styleParam('outlineColor', '描边色。', 'string'),
      styleParam('outlineWidth', '描边宽度。'),
      styleParam('heightReference', '高度参考方式。', "'none' | 'clampToGround' | 'relativeToGround'"),
      styleParam('disableDepthTestDistance', '穿透显示距离。'),
      styleParam('scaleByDistance', '随距离缩放。', '{ nearValue,near,far,farValue }'),
      styleParam('distanceDisplayCondition', '距离显示区间。', '{ near,far }'),
    ],
    ['直接创建原生 Entity', '返回 RawDrawResult', '不进注册表与图层', 'onCleanup 移除'],
    `{ position: at(0, 0, 90), style: { pixelSize: 38, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 4, disableDepthTestDistance: 50000000 } }`,
    'raw.point → Cesium.Entity · 不进入注册表',
  ),
  rawSeed(
    'polyline',
    '原生绘制线',
    '绕过图层与同步，直接按坐标序列创建 Cesium 折线，并返回原生对象。',
    'raw.polyline（别名 raw.line）只接受 positions 与 PolylineStyle，不进入注册表。示例画出带节点标记的发光折线，演示它不会出现在 map.layer.getEntities 中。',
    [
      param('options.positions', 'PositionInput[]', '有序坐标序列。', true),
      styleParam('width', '线宽。'),
      styleParam('color', '线颜色。', 'string'),
      styleParam('clampToGround', '是否贴地。', 'boolean'),
      styleParam('depthFailMaterial', '遮挡时颜色。', 'string'),
      styleParam('zIndex', '绘制层次。'),
      styleParam('distanceDisplayCondition', '距离显示区间。', '{ near,far }'),
    ],
    ['直接创建原生折线', 'RawDrawResult.entity', '不参与图层管理', 'onCleanup 移除'],
    `{ positions: [at(-0.017, -0.010, 80), at(-0.006, 0.008, 220), at(0.006, -0.006, 130), at(0.018, 0.010, 200)], style: { width: 10, color: '#ffcf70', depthFailMaterial: '#ff6ec780', zIndex: 6, distanceDisplayCondition: { near: 0, far: 30000 } } }`,
    'raw.polyline → 原生折线 · 不参与图层',
  ),
  rawSeed(
    'polygon',
    '原生绘制面',
    '直接创建带填充、拉伸与轮廓的多边形，返回 Cesium Entity 供自由控制。',
    'raw.polygon 只接受 positions 与 PolygonStyle。示例画出六边形能量场，开启 fill / outline / height / extrudedHeight；由于不进注册表，map.entity.has 返回 false，但原生实体已加入 viewer.entities。',
    [
      param('options.positions', 'PositionInput[]', '多边形外环坐标。', true),
      styleParam('fill', '是否填充。', 'boolean'),
      styleParam('fillColor', '填充色。', 'string'),
      styleParam('outline', '是否显示轮廓。', 'boolean'),
      styleParam('outlineColor', '轮廓颜色。', 'string'),
      styleParam('outlineWidth', '轮廓宽度。'),
      styleParam('height', '底面高度。'),
      styleParam('extrudedHeight', '拉伸顶面高度。'),
      styleParam('heightReference', '高度参考。', "'none' | 'clampToGround' | 'relativeToGround'"),
      styleParam('perPositionHeight', '逐顶点高度。', 'boolean'),
    ],
    ['直接创建原生多边形', '完整 PolygonStyle', '不进同步与图层', 'onCleanup 移除'],
    `{ positions: [at(-0.016, -0.009), at(0.016, -0.009), at(0.021, 0.003), at(0.007, 0.014), at(-0.012, 0.010)], style: { fill: true, fillColor: '#6d66ff66', outline: true, outlineColor: '#e4e0ff', outlineWidth: 4, height: 20, extrudedHeight: 200, heightReference: 'none', perPositionHeight: false } }`,
    'raw.polygon → 原生多边形 · 不进注册表',
  ),
  rawSeed(
    'box',
    '原生绘制盒体',
    '用 RawDrawers 直接创建带姿态与描边的盒体，并在 onCleanup 清理原生实体。',
    'raw.box 只需要 position 与 BoxStyle。返回的 entity 可直接读写 Cesium 属性；该对象独立于 SDK 注册表、图层、事件与快照。',
    [
      param('options.position', 'PositionInput', '盒体中心位置。', true),
      styleParam('dimensions', '{ length, width, height }', 'object'),
      styleParam('color', '填充色。', 'string'),
      styleParam('outline', '是否显示轮廓。', 'boolean'),
      styleParam('outlineColor', '轮廓颜色。', 'string'),
      styleParam('outlineWidth', '轮廓宽度。'),
      styleParam('heightReference', '高度参考。', "'none' | 'clampToGround' | 'relativeToGround'"),
      styleParam('orientation', '{ heading?, pitch?, roll? }', 'object'),
    ],
    ['直接创建原生盒体', 'dimensions 必填', 'orientation 姿态', 'onCleanup 移除'],
    `{ position: at(0, 0, 170), style: { dimensions: { length: 600, width: 420, height: 320 }, color: '#3d91ffbb', outline: true, outlineColor: '#defcff', outlineWidth: 3, orientation: { heading: 20, pitch: 0, roll: 0 } } }`,
    'raw.box → Cesium.Entity · 不进入注册表',
  ),
  rawSeed(
    'label',
    '原生绘制标注',
    '直接在 Cesium.Entity 上创建标签，覆盖字体、颜色、描边、背景与偏移。',
    'raw.label 只接受 position 与 LabelStyle，不支持 id / layerId / meta。示例创建带胶囊背景的原生文本，再把 result.entity 交给 onCleanup 移除。',
    [
      param('options.position', 'PositionInput', '文字锚点。', true),
      styleParam('text', '显示的文本。', 'string'),
      styleParam('font', 'CSS font 字符串。', 'string'),
      styleParam('fillColor', '文字颜色。', 'string'),
      styleParam('outlineColor', '描边颜色。', 'string'),
      styleParam('outlineWidth', '描边宽度。'),
      styleParam('style', '文字绘制模式。', "'fill' | 'outline' | 'fill_and_outline'"),
      styleParam('showBackground', '是否显示背景。', 'boolean'),
      styleParam('backgroundColor', '背景色。', 'string'),
      styleParam('backgroundPadding', '背景内边距。', '{ x, y }'),
      styleParam('pixelOffset', '像素偏移。', '{ x, y }'),
      styleParam('scale', '缩放。'),
      styleParam('heightReference', '高度参考。', "'none' | 'clampToGround' | 'relativeToGround'"),
      styleParam('disableDepthTestDistance', '穿透显示距离。'),
      styleParam('scaleByDistance', '随距离缩放。', '{ nearValue,near,far,farValue }'),
      styleParam('distanceDisplayCondition', '距离显示区间。', '{ near,far }'),
    ],
    ['直接创建原生 label', '字体 / 描边 / 背景全部覆盖', '显示在 Cesium.Entity 上', 'onCleanup 移除'],
    `{ position: at(0, 0, 180), style: { text: 'RAW.LABEL / native Cesium.Entity', font: '700 22px "Microsoft YaHei", sans-serif', fillColor: '#e9fbff', outlineColor: '#020712', outlineWidth: 4, style: 'fill_and_outline', showBackground: true, backgroundColor: '#07152bee', backgroundPadding: { x: 14, y: 9 }, pixelOffset: { x: 0, y: 0 }, scale: 1, heightReference: 'none', disableDepthTestDistance: 50000000, scaleByDistance: { near: 1500, nearValue: 1.2, far: 9000, farValue: 0.65 }, distanceDisplayCondition: { near: 0, far: 30000 } } }`,
    'raw.label → 原生 Cesium.Entity · 不在注册表',
  ),
]

const UTILS_METHODS: MethodSeed[] = [
  {
    id: 'map.utils.lngLatToCartesian',
    signature: 'map.utils.lngLatToCartesian(lng, lat, height = 0): Cartesian3Like',
    title: '经纬高转笛卡尔',
    summary: '把经度、纬度、高度转换为地心地固坐标 { x, y, z }，再参与 Cesium 原生计算。',
    description: 'lng / lat 使用度，height 使用米，省略时 default 0。示例转换 ORIGIN 与一个抬高 120m 的点，输出结果并用它作为投影与拾取的输入。',
    returns: 'Cartesian3Like — { x, y, z }，地球质心为原点的 ECEF 坐标（米）。',
    params: [
      param('lng', 'number', '经度（度），东经为正。', true),
      param('lat', 'number', '纬度（度），北纬为正。', true),
      param('height', 'number', '高度（米）。', false, '0'),
    ],
    scenarios: ['默认 height=0', '自定义高度 120m', '返回 {x,y,z}', '作为 worldToScreen 输入'],
    code: `const a = map.utils.lngLatToCartesian(ORIGIN.lng, ORIGIN.lat)
const b = map.utils.lngLatToCartesian(0.01, -0.005, 120)
log('height=0 → x=' + a.x.toFixed(1) + '，y=' + a.y.toFixed(1) + '，z=' + a.z.toFixed(1) + '，keys=' + Object.keys(a).join('/'))
log('height=120 → x=' + b.x.toFixed(1) + '，y=' + b.y.toFixed(1) + '，z=' + b.z.toFixed(1))
const back = map.utils.cartesianToLngLat(b)
log('往返校验：lng=' + back.lng.toFixed(6) + '，lat=' + back.lat.toFixed(6) + '，height=' + back.height.toFixed(2))`,
  },
  {
    id: 'map.utils.cartesianToLngLat',
    signature: 'map.utils.cartesianToLngLat(cartesian): LngLatHeight',
    title: '笛卡尔转经纬高',
    summary: '把 ECEF 的 { x, y, z } 还原为 { lng, lat, height }，验证与正向转换一致。',
    description: '接受笛卡尔对象或任意带 x / y / z 的对象，返回度数制的经纬高。示例先用 lngLatToCartesian 生成真值，再逆向转换并比较。',
    returns: 'LngLatHeight — { lng, lat, height }，lng / lat 为度，height 为米。',
    params: [param('cartesian', '{ x: number; y: number; z: number }', '地心地固坐标（米）。', true)],
    scenarios: ['还原经度', '还原纬度', '还原高度', '与正向转换往返一致'],
    code: `const source = { lng: 118.8, lat: 32.06, height: 86 }
const cartesian = map.utils.lngLatToCartesian(source.lng, source.lat, source.height)
const result = map.utils.cartesianToLngLat(cartesian)
log('输入 ' + JSON.stringify(source))
log('还原 ' + JSON.stringify({ lng: Number(result.lng.toFixed(6)), lat: Number(result.lat.toFixed(6)), height: Number(result.height.toFixed(3)) }))`,
  },
  {
    id: 'map.utils.worldToScreen',
    signature: 'map.utils.worldToScreen(cartesian): { x: number; y: number } | null',
    title: '世界坐标转屏幕',
    summary: '将地心坐标投影到当前画布像素；目标在屏幕外或相机背后时返回 null。',
    description: 'worldToScreen 依赖当前相机与画布。示例创建可见点，转换它的世界坐标并输出屏幕像素；随后把结果交给 screenToWorld 与 mouseEvent.pick。',
    returns: '{ x: number; y: number } | null — 画布像素坐标，越界或不可见时为 null。',
    params: [param('cartesian', '{ x: number; y: number; z: number }', '要投影的 ECEF 世界坐标。', true)],
    scenarios: ['投影 ORIGIN 上方的点', '读取 x / y 像素', '屏幕外返回 null', '与 pick / screenToWorld 联动'],
    code: withStage(`map.entity.point({ id: 'atlas-screen-point', position: at(0, 0, 100), style: { pixelSize: 30, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 3, disableDepthTestDistance: 50000000 } })
const cartesian = map.utils.lngLatToCartesian(ORIGIN.lng, ORIGIN.lat, 100)
const screen = map.utils.worldToScreen(cartesian)
log('worldToScreen → ' + (screen ? screen.x.toFixed(1) + ', ' + screen.y.toFixed(1) : 'null（目标不在视口）'))
const farOutside = map.utils.worldToScreen({ x: 1, y: 2, z: 3 })
log('屏幕外 → ' + farOutside)`),
  },
  {
    id: 'map.utils.screenToWorld',
    signature: 'map.utils.screenToWorld(position): { x: number; y: number; z: number } | null',
    title: '屏幕坐标转世界',
    summary: '从画布像素反查场景深度，得到对应地表或对象的 ECEF 坐标；空白处返回 null。',
    description: 'screenToWorld({ x, y }) 使用场景拾取深度，不是简单椭球射线。示例取画布中心像素，转换后输出世界坐标，再转回经纬高验证。',
    returns: 'Cartesian3Like | null — 没有命中场景时返回 null。',
    params: [param('position', '{ x: number; y: number }', '相对画布左上角的像素坐标。', true)],
    scenarios: ['画布中心拾取', '得到世界坐标', '转回经纬高验证', '空白或天空返回 null'],
    code: withStage(`const canvas = map.getViewer().canvas
const screen = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 }
map.entity.ellipse({ id: 'atlas-world-target', position: at(0, 0, 20), style: { semiMajorAxis: 1300, semiMinorAxis: 1300, height: 20, fill: true, fillColor: '#2ed7ff33', outline: true, outlineColor: '#5ee8ff', outlineWidth: 3 } })
const world = map.utils.screenToWorld(screen)
if (world) {
  const geo = map.utils.cartesianToLngLat(world)
  log('screenToWorld(' + screen.x.toFixed(0) + ',' + screen.y.toFixed(0) + ') → x=' + world.x.toFixed(1) + '，y=' + world.y.toFixed(1))
  log('对应经纬高：lng=' + geo.lng.toFixed(6) + '，lat=' + geo.lat.toFixed(6) + '，height=' + geo.height.toFixed(2))
} else {
  log('画布中心没有可拾取的世界坐标')
}`),
  },
]

const MAP_CORE_METHODS: MethodSeed[] = [
  {
    id: 'map.on',
    signature: 'map.on(event, handler): string',
    title: '订阅全局事件',
    summary: '在 map 门面上订阅 entity:add，创建点时收集事件并在 onCleanup 释放 token。',
    description:
      'map.on 接收 "module:action" 形式的事件名，如 entity:add / layer:visibilityChange。示例先订阅 entity:add，再创建两个点，打印收到的 id 与 layerId；onCleanup 中调用 map.off(token)。',
    returns: 'string — 可用于 map.off(token) 的订阅令牌。',
    params: [
      param('event', 'string', '事件名，格式 module:action，例如 entity:add、layer:remove。', true),
      param('handler', '(payload: EventPayload) => void', '事件回调，payload 含 module、action、id、snapshot、timestamp 等。', true),
    ],
    scenarios: ['订阅 entity:add', '连续创建两个点', '读取 payload.id / layerId', 'onCleanup 中 off'],
    code: withStage(`const received = []
const token = map.on('entity:add', (event) => {
  if (event.type === 'entity:point' && String(event.id).startsWith('atlas-event-')) received.push(event.id)
  log('entity:add → ' + event.id + '，layerId=' + event.layerId)
})
onCleanup(() => map.off(token))
map.entity.point({ id: 'atlas-event-1', position: at(-0.009, 0, 70), style: { pixelSize: 24, color: '#5ee8ff' } })
map.entity.point({ id: 'atlas-event-2', position: at(0.009, 0, 70), style: { pixelSize: 24, color: '#ffcf70' } })
log('收到 entity:add 共 ' + received.length + ' 条：' + received.join(' / '))`),
  },
  {
    id: 'map.off',
    signature: 'map.off(token): void',
    title: '退订全局事件',
    summary: '订阅 entity:add 后立即 off(token)，之后再创建对象，回调不再触发。',
    description: 'map.off 只接受 map.on 返回的 token。示例先注册后立刻退订，再创建一个点；将回调计数打印为 0，证明不会泄漏。',
    returns: 'void。',
    params: [param('token', 'string', 'map.on(event, handler) 返回的订阅令牌。', true)],
    scenarios: ['map.on 返回 token', 'off 取消订阅', '之后创建对象不触发回调', '重复 off 安全'],
    code: withStage(`let calls = 0
const token = map.on('entity:add', () => { calls += 1 })
map.off(token)
map.off(token)
map.entity.point({ id: 'atlas-off-after', position: at(0, 0, 80), style: { pixelSize: 28, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 2 } })
log('off 后创建对象，entity:add 回调次数=' + calls)
caption('atlas-map-off-tag', 'off(token) → 回调次数 0', 0, -0.012, '#e1dcff')`),
  },
  {
    id: 'map.onChange',
    signature: 'map.onChange(handler): string',
    title: '监听同步变更消息',
    summary: '注册 onChange 后创建、更新、删除点，收集带 action / snapshot 的 ChangeMessage。',
    description:
      'onChange 订阅 add / update / remove 等变更消息，适合接入协作同步。示例在一条 try/finally 中注册并记录 action；每次操作后打印消息数量与最新 action，最后 offChange。',
    returns: 'string — 可用于 map.offChange(token) 的令牌。',
    params: [param('handler', '(message: ChangeMessage) => void', '收到带 schemaVersion、source、module、action、snapshot 的消息。', true)],
    scenarios: ['onChange 订阅', 'add / update / remove 三种 action', 'ChangeMessage 包含 snapshot', 'offChange 释放'],
    code: withStage(`const actions = []
const token = map.onChange((message) => {
  if (message.module === 'entity' && String(message.id).startsWith('atlas-change-')) actions.push(message.action)
})
map.entity.point({ id: 'atlas-change-point', position: at(0, 0, 80), style: { pixelSize: 24, color: '#5ee8ff' } })
map.entity.update('atlas-change-point', { style: { pixelSize: 38, color: '#ff6ec7', outlineColor: '#ffffff', outlineWidth: 3 } })
map.entity.remove('atlas-change-point')
map.entity.point({ id: 'atlas-change-keep', position: at(0.010, 0, 80), style: { pixelSize: 24, color: '#ffcf70' } })
map.offChange(token)
log('捕获 action：' + actions.join(' → ') + '（共 ' + actions.length + ' 条）')
caption('atlas-onchange-tag', 'onChange · ' + actions.slice(0, 3).join(' / '), 0, -0.012, '#d6f8ff')`),
  },
  {
    id: 'map.offChange',
    signature: 'map.offChange(token): void',
    title: '停止接收变更消息',
    summary: '调用 offChange 后继续执行 add / remove，消息数量不再增加。',
    description: '示例先订阅 onChange，创建一个点得到一条消息；调用 offChange 后再创建与删除点，打印消息总数仍为第一条的数量。',
    returns: 'void。',
    params: [param('token', 'string', 'onChange 返回的订阅令牌。', true)],
    scenarios: ['订阅并收到第一条', 'offChange 后不再收到', '后续 add / remove 不影响计数'],
    code: withStage(`const messages = []
const token = map.onChange((message) => { if (String(message.id).startsWith('atlas-offchange-')) messages.push(message.action) })
map.entity.point({ id: 'atlas-offchange-1', position: at(-0.008, 0, 80), style: { pixelSize: 24, color: '#5ee8ff' } })
const countBefore = messages.length
map.offChange(token)
map.entity.point({ id: 'atlas-offchange-2', position: at(0.008, 0, 80), style: { pixelSize: 24, color: '#ffcf70' } })
map.entity.remove('atlas-offchange-2')
log('offChange 前=' + countBefore + ' 条，之后仍=' + messages.length + ' 条')`),
  },
  {
    id: 'map.exportState',
    signature: 'map.exportState(): ExportState',
    title: '导出场景快照',
    summary: '导出包含图层、聚合、对象和主图层 id 的全量 JSON 快照。',
    description:
      'exportState 生成可 JSON 序列化的场景状态：schemaVersion、clientId、mainLayerId、layers[{ record, clustering, objects }]、exportedAt。示例建立附加图层与点、线后导出，并打印图层数、对象数与序列化长度。',
    returns: 'ExportState — 完整场景快照，可直接 JSON.stringify。',
    params: [],
    scenarios: ['创建多图层与对象', '导出完整 ExportState', 'JSON.stringify 验证可序列化', '包含 order / meta'],
    code: withStage(`const extra = map.layer.add({ id: 'atlas-export-extra', name: '快照附加层', meta: { exported: true } })
map.entity.point({ id: 'atlas-export-point', position: at(-0.010, 0, 100), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 }, meta: { tag: 'snapshot' } })
map.entity.polyline({ id: 'atlas-export-line', layerId: extra, positions: [at(0.004, -0.008), at(0.014, 0.008)], style: { width: 8, color: '#ffcf70' } })
const state = map.exportState()
log('schema=' + state.schemaVersion + '，clientId=' + state.clientId + '，main=' + state.mainLayerId)
log('layers=' + state.layers.length + '，objects=' + state.layers.reduce((n, layer) => n + layer.objects.length, 0) + '，JSON 长度=' + JSON.stringify(state).length)`),
  },
  {
    id: 'map.importState',
    signature: 'map.importState(state): void',
    title: '恢复场景快照',
    summary: '先导出，再清空图层与附加层，最后 importState 恢复对象、图层与主图层。',
    description:
      'importState 接受 exportState 的完整快照，先校验再替换内容。示例先创建点、线、附加层并导出，随后 clear 与 remove 清空，再导入；比较导入前后的对象数和图层 id，证明完整恢复。',
    returns: 'void。快照不合法会抛错，且不会留下半导入状态。',
    params: [param('state', 'ExportState', 'exportState 返回或经过 JSON 往返的完整快照。', true)],
    scenarios: ['导出快照', '清空对象与图层', 'importState 恢复', '主图层与 meta 回到原样'],
    code: withStage(`const extra = map.layer.add({ id: 'atlas-import-extra', name: '可恢复附加层', meta: { restored: true } })
map.entity.point({ id: 'atlas-import-point', position: at(-0.009, 0, 100), style: { pixelSize: 28, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 }, meta: { tag: 'restore-me' } })
map.entity.polyline({ id: 'atlas-import-line', layerId: extra, positions: [at(0.003, -0.008), at(0.014, 0.009)], style: { width: 8, color: '#ffcf70' } })
const snapshot = JSON.parse(JSON.stringify(map.exportState()))
map.layer.clear(map.layer.getMain())
map.layer.remove(extra)
log('清空后：layers=' + map.layer.list().length + '，has(point)=' + map.entity.has('atlas-import-point'))
map.importState(snapshot)
log('导入后：layers=' + map.layer.list().length + '，has(point)=' + map.entity.has('atlas-import-point') + '，has(line)=' + map.entity.has('atlas-import-line'))
log('meta 恢复=' + JSON.stringify(map.entity.get('atlas-import-point').meta))`),
  },
  {
    id: 'map.getConfig',
    signature: 'map.getConfig(): MapConfig',
    title: '读取地图配置',
    summary: '读取四个运行时限制：单层对象、图层数量、显隐阈值节流与相机事件节流。',
    description: 'getConfig 返回 MapConfig 的克隆，包含 maxEntitiesPerLayer、maxLayers、visibilitySwitchThresholdMs、cameraChangeThrottleMs、clockChangeThrottleMs。示例打印默认配置并创建一个点作为参照。',
    returns: 'MapConfig — 当前五个配置字段。',
    params: [],
    scenarios: ['读取五个配置字段', '纯对象可序列化', '创建对象不受影响'],
    code: withStage(`const config = map.getConfig()
log('当前配置：' + JSON.stringify(config))
map.entity.point({ id: 'atlas-config-get-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })`),
  },
  {
    id: 'map.setConfig',
    signature: 'map.setConfig(config): void',
    title: '更新地图配置',
    summary: '局部修改 maxEntitiesPerLayer 和相机节流，读回后 onCleanup 恢复原配置。',
    description: 'setConfig 接收 Partial<MapConfig>，未传字段保持。示例将 maxEntitiesPerLayer 调为 500、cameraChangeThrottleMs 调为 120，读回验证，并用 onCleanup 恢复 before。',
    returns: 'void。',
    params: [
      param('config', 'Partial<MapConfig>', '局部配置，五个字段均可省略。', true),
      param('config.maxEntitiesPerLayer', 'number', '单图层业务对象数上限。'),
      param('config.maxLayers', 'number', '图层数量上限。'),
      param('config.visibilitySwitchThresholdMs', 'number', '显隐耗时告警阈值（毫秒，0 表示关闭）。'),
      param('config.cameraChangeThrottleMs', 'number', '相机变化事件节流（毫秒）。'),
      param('config.clockChangeThrottleMs', 'number', '时钟变化事件节流（毫秒）。'),
    ],
    scenarios: ['读取 before', '局部 setConfig', '只改两个字段', 'getConfig 读回', 'onCleanup 恢复'],
    code: withStage(`const before = map.getConfig()
onCleanup(() => map.setConfig(before))
map.setConfig({ maxEntitiesPerLayer: 500, cameraChangeThrottleMs: 120 })
const after = map.getConfig()
log('before：maxEntitiesPerLayer=' + before.maxEntitiesPerLayer + '，cameraThrottle=' + before.cameraChangeThrottleMs)
log('after：maxEntitiesPerLayer=' + after.maxEntitiesPerLayer + '，cameraThrottle=' + after.cameraChangeThrottleMs)
log('未改的 maxLayers=' + after.maxLayers)
map.entity.point({ id: 'atlas-config-set-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })`),
  },
]

export const INPUT_MODULES = {
  mouseEvent: MOUSE_METHODS,
  raw: RAW_METHODS,
  utils: UTILS_METHODS,
}

export const CORE_METHODS = MAP_CORE_METHODS
