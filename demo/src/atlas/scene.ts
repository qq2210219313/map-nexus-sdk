import { param, withNeonStage, withStage } from './core'
import type { MethodSeed } from './types'
import {
  DEMO_CONFIG,
  SAMPLE_TILE_PRIMARY,
  SAMPLE_TILE_PRIMARY_TEMPLATE,
  SAMPLE_TILE_ALTERNATE,
  SAMPLE_TILE_ALTERNATE_TEMPLATE,
  jsString,
} from '../map-config'

const CAMERA_ARGS = [
  param('options.lng', 'number', '相机所处经度（度）。', false, '保持当前值'),
  param('options.lat', 'number', '相机所处纬度（度）。', false, '保持当前值'),
  param('options.height', 'number', '相机海拔高度（米）。', false, '保持当前值'),
  param('options.heading', 'number', '偏航角（度），0 为正北。', false, '保持当前值'),
  param('options.pitch', 'number', '俯仰角（度），-90 为垂直向下。', false, '保持当前值'),
  param('options.roll', 'number', '翻滚角（度）。', false, '保持当前值'),
  param('options.duration', 'number', '飞行动画时长（秒）；setView 中只写 0 或省略时立即切换。', false, '0'),
]

const CAMERA_METHODS: MethodSeed[] = [
  {
    id: 'map.camera.get',
    signature: 'map.camera.get(): CameraInfo',
    title: '读取相机',
    summary: '读取当前经纬高与 heading / pitch / roll 六个姿态字段。',
    description: 'camera.get 返回当前相机位置和姿态的纯对象，可直接用于 setView 或序列化。示例打印相机六项数值，并用中文标注当前高度与俯仰角。',
    returns: 'CameraInfo — { lng, lat, height, heading, pitch, roll }。',
    params: [],
    scenarios: ['读取六项姿态', '纯对象可直接序列化', '与 setView 字段一一对应'],
    code: withStage(`const info = map.camera.get()
log('相机：lng=' + info.lng.toFixed(4) + '，lat=' + info.lat.toFixed(4) + '，height=' + info.height.toFixed(0))
log('姿态：heading=' + info.heading.toFixed(1) + '，pitch=' + info.pitch.toFixed(1) + '，roll=' + info.roll.toFixed(1))
caption('atlas-camera-get-tag', '当前相机：高度 ' + info.height.toFixed(0) + ' 米，俯仰 ' + info.pitch.toFixed(1) + '°', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.camera.setView',
    signature: 'map.camera.setView(options?): void',
    title: '立即设置视角',
    summary: '用 lng / lat / height / heading / pitch / roll 一次性切换视角，再读回校验。',
    description: 'setView 的所有字段可选，未提供的字段保持当前值。示例先设置一个斜俯视视角，再设置带 heading 的旋转视角，读回 get 验证。duration 可触发过渡，想指定飞行动画时优先用 flyTo。',
    returns: 'void。',
    params: CAMERA_ARGS,
    scenarios: ['完整六字段', '只改部分字段', '带 heading 旋转', 'get 读回校验'],
    code: `const id = map.entity.point({ id: 'atlas-camera-set-point', position: [0, 0, 80], style: { pixelSize: 30, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 3 } })
map.camera.setView({ lng: ORIGIN.lng, lat: ORIGIN.lat - 0.015, height: 3200, heading: 0, pitch: -45, roll: 0 })
const first = map.camera.get()
map.camera.setView({ heading: 28, height: 4200, pitch: -38 })
const second = map.camera.get()
log('首次 height=' + first.height.toFixed(0) + '，二次 height=' + second.height.toFixed(0) + '，heading=' + second.heading.toFixed(1))
log('部分更新时 lng / lat 保持：' + second.lng.toFixed(4) + ', ' + second.lat.toFixed(4))`,
  },
  {
    id: 'map.camera.flyTo',
    signature: 'map.camera.flyTo(options?): void',
    title: '飞行动画',
    summary: '带 duration 的相机飞行动画，await 后读取落点姿态。',
    description: 'flyTo 与 setView 接收相同的 CameraViewOptions，但按 duration 播放平滑运镜。示例从高空飞向目标点，等待 1.6 秒后输出实际相机数值。',
    returns: 'void。方法本身立即返回，动画在 Cesium 时钟中播放。',
    params: CAMERA_ARGS,
    scenarios: ['duration 控制动画时长', '起始高空 → 中心近景', 'heading / pitch 同步过渡', 'await sleep 后 get 验证'],
    code: withStage(`map.entity.point({ id: 'atlas-fly-target', position: at(0, -0.010, 80), style: { pixelSize: 32, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 3, disableDepthTestDistance: 50000000 } })
caption('atlas-fly-tag', '飞行终点：高度 3600 米', 0, -0.016, '#e1dcff')
map.camera.setView(targetView(ORIGIN.lng, ORIGIN.lat, 9500, -62))
map.camera.flyTo({ lng: ORIGIN.lng, lat: ORIGIN.lat - 0.010, height: 3600, heading: 22, pitch: -36, roll: 0, duration: 1.6 })
await sleep(1800)
const info = map.camera.get()
log('落点：height=' + info.height.toFixed(0) + '，heading=' + info.heading.toFixed(1) + '，pitch=' + info.pitch.toFixed(1))`),
  },
]

const clockParams = [
  param('patch.startTime', 'ISO 8601 string', '时钟起点。', false, '当前值'),
  param('patch.stopTime', 'ISO 8601 string', '时钟终点。', false, '当前值'),
  param('patch.currentTime', 'ISO 8601 string', '当前时间。', false, '当前值'),
  param('patch.multiplier', 'number', '时间倍速。', false, '1'),
  param('patch.shouldAnimate', 'boolean', '是否推进时间。', false, 'false'),
  param('patch.clockRange', "'UNBOUNDED' | 'CLAMPED' | 'LOOP_STOP'", '到达终点后的行为。', false, '当前值'),
  param('patch.clockStep', "'TICK_DEPENDENT' | 'SYSTEM_CLOCK_MULTIPLIER' | 'SYSTEM_CLOCK'", '时钟推进方式。', false, '当前值'),
]

const CLOCK_METHODS: MethodSeed[] = [
  {
    id: 'map.clock.get',
    signature: 'map.clock.get(): ClockInfo',
    title: '读取时钟',
    summary: '读回当前时间、起止范围、倍速与 clockRange / clockStep 两个枚举。',
    description: 'clock.get 返回 ClockInfo 纯对象。示例设置一个 15 秒区间并读取全部七个字段，并用中文标签说明当前时间。',
    returns: 'ClockInfo — { startTime, stopTime, currentTime, multiplier, shouldAnimate, clockRange, clockStep }。',
    params: [],
    scenarios: ['读取七个字段', 'start / stop / current 都为 ISO 字符串', '读取枚举值'],
    code: withStage(`map.clock.set({ startTime: '2026-01-01T00:00:00Z', stopTime: '2026-01-01T00:15:00Z', currentTime: '2026-01-01T00:04:00Z', multiplier: 2, shouldAnimate: false, clockRange: 'LOOP_STOP', clockStep: 'SYSTEM_CLOCK_MULTIPLIER' })
const info = map.clock.get()
log('时间=' + info.currentTime + ' → ' + info.stopTime + '，倍速=' + info.multiplier + '，animate=' + info.shouldAnimate)
log('range=' + info.clockRange + '，step=' + info.clockStep)
caption('atlas-clock-get-tag', '读取时钟：当前 ' + info.currentTime, 0, 0, '#ffe8ba')`),
  },
  {
    id: 'map.clock.set',
    signature: 'map.clock.set(patch): void',
    title: '设置时钟',
    summary: '一次写入 ClockInfo 的 7 个字段，覆盖起点、终点、当前时间、倍速与播放模式。',
    description: 'clock.set 接受 Partial<ClockInfo>，未提供的字段保留。示例设置 startTime / stopTime / currentTime / multiplier / shouldAnimate / clockRange / clockStep 全字段，读回校验。',
    returns: 'void。',
    params: clockParams,
    scenarios: ['完整七字段', '当前时间位于区间中', 'shouldAnimate:false 暂停', 'get 读回'],
    code: withStage(`map.clock.set({
  startTime: '2026-01-01T00:00:00Z',
  stopTime: '2026-01-01T00:20:00Z',
  currentTime: '2026-01-01T00:05:00Z',
  multiplier: 4,
  shouldAnimate: false,
  clockRange: 'CLAMPED',
  clockStep: 'SYSTEM_CLOCK_MULTIPLIER',
})
const info = map.clock.get()
log('current=' + info.currentTime + '，range=' + info.clockRange + '，step=' + info.clockStep)
caption('atlas-clock-set-tag', '时钟已设置：倍速 ' + info.multiplier + '，区间已锁定', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.clock.start',
    signature: 'map.clock.start(): void',
    title: '开始时钟',
    summary: '把 shouldAnimate 设为 true，推进 700ms 并读取 currentTime 变化。',
    description: 'start 无入参，打开时间推进。示例将倍速设为 60、打开动画，等待约 0.7 秒后比较前后 currentTime，验证时间实际向前。',
    returns: 'void。',
    params: [],
    scenarios: ['start 打开时间推进', 'multiplier 放大每秒推进量', 'before / after 时间对比', '中文标签说明开始状态'],
    code: withStage(`map.clock.set({ currentTime: '2026-01-01T00:00:00Z', stopTime: '2026-01-02T00:00:00Z', multiplier: 60, shouldAnimate: false })
const before = map.clock.get().currentTime
map.clock.start()
await sleep(700)
const after = map.clock.get()
log('start：' + before + ' → ' + after.currentTime + '，shouldAnimate=' + after.shouldAnimate)
caption('atlas-clock-start-tag', '时钟已开始：时间向前推进', 0, 0, '#c9ffe9')`),
  },
  {
    id: 'map.clock.pause',
    signature: 'map.clock.pause(): void',
    title: '暂停时钟',
    summary: '先播放再暂停，比较暂停前后 currentTime 确认时间不再推进。',
    description: '示例调用 start 播放约 0.4 秒，再 pause，记录冻结时刻；继续等待 0.4 秒后读取 sameTime，验证应完全相等且 shouldAnimate 为 false。',
    returns: 'void。',
    params: [],
    scenarios: ['start 后 pause', 'shouldAnimate 变为 false', '暂停后时间不再推进', '两次 currentTime 相等'],
    code: withStage(`map.clock.set({ currentTime: '2026-01-01T00:00:00Z', stopTime: '2026-01-02T00:00:00Z', multiplier: 60, shouldAnimate: false })
map.clock.start()
await sleep(400)
map.clock.pause()
const frozen = map.clock.get()
await sleep(400)
const after = map.clock.get()
log('pause 后 animate=' + frozen.shouldAnimate + '，冻结时刻=' + frozen.currentTime)
log('再等 400ms 仍相同：' + (frozen.currentTime === after.currentTime))
caption('atlas-clock-pause-tag', '时钟已暂停：currentTime 不再变化', 0, 0, '#e1dcff')`),
  },
]

const IMAGERY_ADD_PARAMS = [
  param('options.type', "'url' | 'osm' | 'wms' | 'wmts' | 'arcgis' | 'ion' | 'bing' | 'mapbox' | 'mapboxStyle' | 'tms' | 'singleTile'", '影像服务类型。示例使用本地 url 瓦片。', true),
  param('options.url', 'string', '服务地址；url 类型为模板前缀，其他类型为服务根地址。'),
  param('options.template', 'string', `url 类型的瓦片 URL 模板，来自 config.js，当前为 ${SAMPLE_TILE_PRIMARY_TEMPLATE}。`),
  param('options.layers', 'string', 'WMS 图层名。'),
  param('options.layer', 'string', 'WMTS 图层名。'),
  param('options.assetId', 'number', 'Ion 影像资产 id。'),
  param('options.key', 'string', "Bing Maps key，type='bing' 时必填。"),
  param('options.mapStyle', "'aerial' | 'aerialWithLabels' | 'aerialWithLabelsOnDemand' | 'road' | 'roadOnDemand' | 'canvasDark' | 'canvasLight' | 'canvasGray' | 'ordnanceSurvey' | 'collinsBart'", "Bing Maps 样式，映射 Cesium.BingMapsStyle；type='bing' 时可选。"),
  param('options.culture', 'string', 'Bing Maps 文化/语言参数。'),
  param('options.mapLayer', 'string', 'Bing Maps 图层参数。'),
  param('options.mapId', 'string', "Mapbox 地图 id，type='mapbox' 时必填。"),
  param('options.styleId', 'string', "Mapbox Style 样式 id，type='mapboxStyle' 时必填。"),
  param('options.username', 'string', 'Mapbox Style 用户名。'),
  param('options.tilesize', 'number', 'Mapbox Style 瓦片尺寸。'),
  param('options.scaleFactor', 'boolean', 'Mapbox Style 是否使用 scale factor。'),
  param('options.fileExtension', 'string', "TMS 瓦片扩展名，type='tms' 时可选。"),
  param('options.flipXY', 'boolean', "TMS 是否翻转 XY，type='tms' 时可选。"),
  param('options.token', 'string', 'ArcGIS token。'),
  param('options.accessToken', 'string', 'Ion / Mapbox / MapboxStyle accessToken。'),
  param('options.usePreCachedTilesIfAvailable', 'boolean', 'ArcGIS 是否优先使用缓存瓦片。'),
  param('options.enablePickFeatures', 'boolean', 'ArcGIS / WMS 是否启用要素拾取。'),
  param('options.style', 'string', 'WMTS 样式。', false, "'default'"),
  param('options.format', 'string', 'WMTS 图片格式。', false, "'image/jpeg'"),
  param('options.tileMatrixSetID', 'string', 'WMTS 矩阵集。', false, "'default'"),
  param('options.tileMatrixLabels', 'string[]', 'WMTS 矩阵标签列表。'),
  param('options.parameters', 'Record<string, JsonValue>', 'WMS 附加参数。'),
  param('options.dimensions', 'Record<string, JsonValue>', 'WMTS dimensions 参数。'),
  param('options.subdomains', 'string | string[]', '子域列表。'),
  param('options.rectangle', '{ west: number; south: number; east: number; north: number }', '影像覆盖范围。'),
  param('options.minimumLevel', 'number', '最小层级。'),
  param('options.maximumLevel', 'number', '最大层级。'),
  param('options.tileWidth', 'number', '瓦片宽度。'),
  param('options.tileHeight', 'number', '瓦片高度。'),
  param('options.credit', 'string', '版权声明文本。'),
  param('options.visible', 'boolean', '创建后的显隐。', false, 'true'),
  param('options.alpha', 'number', '图层透明度 0–1。', false, '1'),
  param('options.dayAlpha', 'number', '白天透明度 0–1，仅光照开启时生效。', false, '1'),
  param('options.nightAlpha', 'number', '夜间透明度 0–1，仅光照开启时生效。', false, '1'),
  param('options.brightness', 'number', '亮度，1 为原图。', false, '1'),
  param('options.contrast', 'number', '对比度，1 为原图。', false, '1'),
  param('options.saturation', 'number', '饱和度，1 为原图。', false, '1'),
  param('options.gamma', 'number', '伽马校正，大于 0，1 为原图。', false, '1'),
  param('options.hue', 'number', '色相（度）0–360；内部转为弧度写入 layer.hue。', false, '0'),
  param('options.splitDirection', "'left' | 'right' | 'none'", '分屏方向。', false, "'none'"),
  param('options.cutoutRectangle', '{ west: number; south: number; east: number; north: number }', '挖空影像的矩形范围（度）。'),
  param('options.colorToAlpha', 'string', '要设为透明的 CSS 颜色字符串。'),
  param('options.colorToAlphaThreshold', 'number', 'colorToAlpha 的阈值 0–1。', false, '0.004'),
]

const imagery = (name: string, title: string, summary: string, description: string, returns: string, params: MethodSeed['params'], scenarios: string[], action: string, addOptions: object = SAMPLE_TILE_PRIMARY): MethodSeed => ({
  id: `map.imagery.${name}`,
  signature: `map.imagery.${name}(${params.filter((item) => !item.name.includes('.') && item.required).map((item) => item.name).join(', ')}): ${returns}`,
  title,
  summary,
  description,
  returns,
  params,
  scenarios,
  code: withStage(`const url = ${jsString(SAMPLE_TILE_PRIMARY_TEMPLATE)}
const bounds = { west: -0.084, south: -0.084, east: 0.084, north: 0.084 }
const id = map.imagery.add(${JSON.stringify(addOptions)})
onCleanup(() => { if (map.imagery.get(id)) map.imagery.remove(id) })
${action}
caption('atlas-imagery-tag', ${jsString(`本地影像：${SAMPLE_TILE_PRIMARY_TEMPLATE}`)}, -0.005, -0.017, '#d5f8ff')`),
})

const IMAGERY_METHODS: MethodSeed[] = [
  imagery('add', '添加影像瓦片', '加载 config.js 中 primary 套影像瓦片，并同时演示 alpha / brightness 等显示参数；onCleanup 恢复。', `使用 config.js 的 sampleTiles.primary（当前 ${SAMPLE_TILE_PRIMARY_TEMPLATE}）新增影像瓦片，附带 alpha / brightness / contrast / saturation / gamma / hue 六个 ImageryLayer 显示参数；onCleanup 保证切换示例或重跑时移除该层，不污染基础底图。完整参数表覆盖 url / osm / wms / wmts / arcgis / ion / bing / mapbox / mapboxStyle / tms / singleTile 十一个分支以及显示参数。`, 'string — 新影像瓦片的 id。', IMAGERY_ADD_PARAMS, ['config.js 影像模板', '显示参数 alpha / brightness / hue', 'onCleanup 移除', '十一种 provider 字段全部列出'], `log('已添加影像：' + id + '，type=' + map.imagery.get(id).type)`, { ...SAMPLE_TILE_PRIMARY, alpha: 0.85, brightness: 1.06, contrast: 1.05, saturation: 1.1, gamma: 1.02, hue: 6 }),
  imagery('get', '读取影像瓦片', '按 id 读取影像配置，检查 template 与 visible，并读不存在的 id。', 'imagery.get(id) 返回 ImageryInfo（id 加完整创建选项）；不存在返回 null。示例在新增本地瓦片后读取 template 与 visible。', 'ImageryInfo | null', [param('id', 'string', '影像瓦片 id。', true)], ['读取 ImageryInfo', '检查 template / visible', '不存在的 id 返回 null'], `log('get → ' + JSON.stringify(map.imagery.get(id)))\nlog('missing → ' + map.imagery.get('atlas-missing-imagery'))`),
  imagery('list', '列出影像瓦片', '查看当前影像瓦片的完整列表，区分基础底图与新增影像。', 'imagery.list() 返回通过 ImageryManager.add 注册的影像列表；基础底图不在该列表里。示例添加一层后打印 list 长度与每个 id。', 'ImageryInfo[]', [], ['无参调用', '列出已注册影像', '不包含内置基础底图'], `log('已注册影像 ' + map.imagery.list().length + ' 个：' + map.imagery.list().map((item) => item.id).join(' / '))\nlog('基础底图与新增层可同时存在')`),
  imagery('update', '更新影像瓦片', '演示显示参数原地更新、visible 切换与 Provider 重建三条路径。', 'imagery.update(id, patch) 与旧配置浅合并并重新校验。只改 alpha / brightness 等显示参数或 visible 时原地修改现有 ImageryLayer，不重建 Provider；改 template 等 Provider 字段时重建并保留已设置的显示参数。示例依次演示这两类 patch。', 'void', [param('id', 'string', '影像瓦片 id。', true), param('patch', 'Partial<ImageryAddOptions>', '任意创建选项的子集，全部字段同上表。', true)], ['只更新显示参数（原地）', '更新 visible', '更新 provider 字段并重建', '重建后保留显示参数', 'get 读回'], `map.imagery.update(id, { alpha: 0.5, brightness: 1.25 })\nlog('只改显示参数 → alpha=' + map.imagery.get(id).alpha + '，brightness=' + map.imagery.get(id).brightness)\nmap.imagery.update(id, { visible: false })\nlog('visible=false → ' + map.imagery.get(id).visible)\nmap.imagery.update(id, { type: 'url', template: url, visible: true })\nlog('替换 provider → ' + map.imagery.get(id).template + '，visible=' + map.imagery.get(id).visible + '，alpha=' + map.imagery.get(id).alpha)`),
  imagery('setVisible', '切换影像瓦片显隐', '隐藏、再显示本地瓦片影像，并读回 visible；与 remove 不同，不重建 provider。', 'setVisible(id, visible) 直接设置底层显示并更新配置。示例两次切换并读回，同时确认该层仍存在于 list。', 'void', [param('id', 'string', '影像瓦片 id。', true), param('visible', 'boolean', 'true 显示，false 隐藏。', true)], ['隐藏', '重新显示', '仍存在于 list', '不重建 provider'], `map.imagery.setVisible(id, false)\nlog('隐藏 → visible=' + map.imagery.get(id).visible)\nmap.imagery.setVisible(id, true)\nlog('显示 → visible=' + map.imagery.get(id).visible + '，仍在 list=' + map.imagery.list().some((item) => item.id === id))`),
  imagery('remove', '移除影像瓦片', '移除本地影像瓦片并读回 get；list 长度减少，底层影像瓦片回收。', `remove(id) 会销毁 Cesium ImageryLayer 并删除注册记录。示例切到 config.js 中 alternate 套模板（当前 ${SAMPLE_TILE_ALTERNATE_TEMPLATE}）前先移除 primary，再读回 get 为 null，避免切换后残留。`, 'void', [param('id', 'string', '要移除的影像瓦片 id。', true)], ['移除影像', 'get → null', 'list 数量减一', '可重新 add 另一模板'], `map.imagery.remove(id)\nlog('remove 后 get=' + map.imagery.get(id) + '，list=' + map.imagery.list().length)\nconst next = map.imagery.add(${JSON.stringify(SAMPLE_TILE_ALTERNATE)})\nonCleanup(() => { if (map.imagery.get(next)) map.imagery.remove(next) })\nlog('重新 add 另一模板 → ' + next)`),
  {
    id: 'map.imagery.moveUp',
    signature: 'map.imagery.moveUp(id): void',
    title: '上移影像瓦片',
    summary: '添加两层本地影像并调用 moveUp，把第一层移到上层；list() 顺序随之变化。',
    description: 'imagery.list() 按底层 imageryLayers 的真实索引从下到上返回；moveUp(id) 对应 Cesium ImageryLayerCollection.raise，使该层更晚绘制、覆盖在上方。示例添加两层并输出移动前后的 list() 顺序，onCleanup 移除两层。',
    returns: 'void。',
    params: [param('id', 'string', '要上移的影像瓦片 id。', true)],
    scenarios: ['添加两层影像', 'moveUp 后 list() 顺序变化', '更晚绘制（更靠上）', 'onCleanup 移除两层'],
    code: withStage(`const first = map.imagery.add(${JSON.stringify(SAMPLE_TILE_PRIMARY)})
const second = map.imagery.add(${JSON.stringify(SAMPLE_TILE_ALTERNATE)})
onCleanup(() => {
  if (map.imagery.get(first)) map.imagery.remove(first)
  if (map.imagery.get(second)) map.imagery.remove(second)
})
log('moveUp 前：' + map.imagery.list().map((item) => item.id).join(' → '))
map.imagery.moveUp(first)
log('moveUp 后：' + map.imagery.list().map((item) => item.id).join(' → '))
caption('atlas-imagery-move-up-tag', '影像顺序已上移：' + first, -0.005, -0.017, '#d5f8ff')`),
  },
  {
    id: 'map.imagery.moveDown',
    signature: 'map.imagery.moveDown(id): void',
    title: '下移影像瓦片',
    summary: '添加两层本地影像并调用 moveDown，把最上层下移；list() 顺序随之变化。',
    description: 'moveDown(id) 对应 Cesium ImageryLayerCollection.lower，使该层更早绘制、被上层覆盖。示例添加 primary / alternate 两层，输出移动前后的 list() 顺序，onCleanup 移除两层。',
    returns: 'void。',
    params: [param('id', 'string', '要下移的影像瓦片 id。', true)],
    scenarios: ['添加两层影像', 'moveDown 后 list() 顺序变化', '更早绘制（更靠下）', 'onCleanup 移除两层'],
    code: withStage(`const first = map.imagery.add(${JSON.stringify(SAMPLE_TILE_PRIMARY)})
const second = map.imagery.add(${JSON.stringify(SAMPLE_TILE_ALTERNATE)})
onCleanup(() => {
  if (map.imagery.get(first)) map.imagery.remove(first)
  if (map.imagery.get(second)) map.imagery.remove(second)
})
log('moveDown 前：' + map.imagery.list().map((item) => item.id).join(' → '))
map.imagery.moveDown(second)
log('moveDown 后：' + map.imagery.list().map((item) => item.id).join(' → '))
caption('atlas-imagery-move-down-tag', '影像顺序已下移：' + second, -0.005, -0.017, '#d5f8ff')`),
  },
]
IMAGERY_METHODS.find((item) => item.id === 'map.imagery.add')!.signature = 'map.imagery.add(options): string'
IMAGERY_METHODS.find((item) => item.id === 'map.imagery.get')!.signature = 'map.imagery.get(id): ImageryInfo | null'
IMAGERY_METHODS.find((item) => item.id === 'map.imagery.list')!.signature = 'map.imagery.list(): ImageryInfo[]'
IMAGERY_METHODS.find((item) => item.id === 'map.imagery.update')!.signature = 'map.imagery.update(id, patch): void'
IMAGERY_METHODS.find((item) => item.id === 'map.imagery.setVisible')!.signature = 'map.imagery.setVisible(id, visible): void'
IMAGERY_METHODS.find((item) => item.id === 'map.imagery.remove')!.signature = 'map.imagery.remove(id): void'

const TERRAIN_METHODS: MethodSeed[] = [
  {
    id: 'map.terrain.get',
    signature: 'map.terrain.get(): TerrainSetOptions | null',
    title: '读取地形',
    summary: '读取当前地形 provider 配置；尚未设置时返回 null。',
    description: 'terrain.get 返回最近一次 set/update 使用的 TerrainSetOptions 快照。示例先读取当前值，再 set 为 ellipsoid 并输出读回对象。',
    returns: 'TerrainSetOptions | null',
    params: [],
    scenarios: ['读取已有地形', 'set 后读回', 'ellipsoid 的字段最简'],
    code: withStage(`const before = map.terrain.get()
onCleanup(async () => { if (before) await map.terrain.set(before) })
await map.terrain.set({ type: 'ellipsoid' })
log('当前地形：' + JSON.stringify(map.terrain.get()))
caption('atlas-terrain-get-tag', '当前地形：' + map.terrain.get()?.type, 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.terrain.set',
    signature: 'map.terrain.set(options): Promise<void>',
    title: '设置地形',
    summary: '异步设置 ellipsoid 地形并演示垂直夸张 / depthTest 字段，保存旧值并在 onCleanup 中恢复。',
    description: 'terrain.set 可切换 url / ellipsoid / ion / arcgis / 3dtiles 五类 provider，并接受 terrainExaggeration、terrainExaggerationRelativeHeight、depthTestAgainstTerrain 三个场景级字段。注意 verticalExaggeration 是 Scene 级参数，Globe、Model、3D Tiles 等走该管线的对象都会受影响，不是只缩放地形瓦片。示例使用离线的 ellipsoid，await 完成后读回；onCleanup 用 before 恢复，避免影响后续示例。',
    returns: 'Promise<void> — provider 切换完成。',
    params: [
      param('options', 'TerrainSetOptions', '地形配置。', true),
      param('options.type', "'url' | 'ellipsoid' | 'ion' | 'arcgis' | '3dtiles'", '地形类型。', true),
      param('options.url', 'string', 'type:url / arcgis 的地形服务地址；type:3dtiles 时可与 assetId 二选一。'),
      param('options.assetId', 'number', 'type:ion 的资产 id；type:3dtiles 时与 url 二选一。'),
      param('options.accessToken', 'string', 'Ion / 3dtiles 资产的 accessToken；会写入 Cesium 全局配置。'),
      param('options.token', 'string', 'ArcGIS 地形 token。'),
      param('options.requestVertexNormals', 'boolean', '是否请求顶点法线，用于光照。', false, 'false'),
      param('options.requestWaterMask', 'boolean', '是否请求水面掩膜。', false, 'false'),
      param('options.requestMetadata', 'boolean', 'url / ion 是否请求地形元数据。', false, 'false'),
      param('options.terrainExaggeration', 'number', '场景垂直夸张倍数，映射到 Scene.verticalExaggeration；不只缩放地形瓦片。', false, '1'),
      param('options.terrainExaggerationRelativeHeight', 'number', '垂直夸张参考高度（米），映射到 Scene.verticalExaggerationRelativeHeight。', false, '0'),
      param('options.depthTestAgainstTerrain', 'boolean', '是否开启地形深度测试。', false, 'false'),
    ],
    scenarios: ['ellipsoid 离线地形', 'await set 完成', '垂直夸张 / depthTest 写入', '旧状态保存', 'onCleanup 恢复'],
    code: withStage(`const before = map.terrain.get()
onCleanup(async () => { if (before) await map.terrain.set(before) })
await map.terrain.set({ type: 'ellipsoid', requestVertexNormals: false, requestWaterMask: false, terrainExaggeration: 1.15, terrainExaggerationRelativeHeight: 0, depthTestAgainstTerrain: true })
log('set 完成 → ' + JSON.stringify(map.terrain.get()))
caption('atlas-terrain-set-tag', '地形已设置为 ellipsoid（离线）', 0, 0, '#ffe8ba')`),
  },
  {
    id: 'map.terrain.update',
    signature: 'map.terrain.update(patch): Promise<void>',
    title: '更新地形选项',
    summary: '用 patch 更新 terrainExaggeration / depthTest；只改场景字段时 Provider 不重建，onCleanup 恢复。',
    description: '示例先设置 ellipsoid，再 update({ terrainExaggeration: 1.5, depthTestAgainstTerrain: true })；读回显示 type 仍为 ellipsoid 且场景字段已更新，并比较 scene.terrainProvider 引用确认未重建 Provider。修改 type / url / requestVertexNormals 等 Provider 字段才会走 set 重建。onCleanup 恢复执行前状态。',
    returns: 'Promise<void>',
    params: [
      param('patch', 'Partial<TerrainSetOptions>', '要修改的地形字段，含义同 set。'),
      param('patch.requestVertexNormals', 'boolean', '开启或关闭法线请求。'),
      param('patch.requestWaterMask', 'boolean', '开启或关闭水面掩膜。'),
      param('patch.requestMetadata', 'boolean', '开启或关闭地形元数据请求。'),
      param('patch.terrainExaggeration', 'number', '场景垂直夸张倍数，同时影响走该管线的 Globe、Model、3D Tiles。'),
      param('patch.terrainExaggerationRelativeHeight', 'number', '垂直夸张参考高度（米）。'),
      param('patch.depthTestAgainstTerrain', 'boolean', '是否开启地形深度测试。'),
    ],
    scenarios: ['先 set 再 update', '保留 type', '只改场景字段不重建 Provider', 'terrainExaggeration / depthTest 生效', 'get 读回'],
    code: withStage(`const before = map.terrain.get()
onCleanup(async () => { if (before) await map.terrain.set(before) })
await map.terrain.set({ type: 'ellipsoid' })
const providerBefore = map.getViewer().scene.terrainProvider
await map.terrain.update({ terrainExaggeration: 1.5, depthTestAgainstTerrain: true })
log('update 后：' + JSON.stringify(map.terrain.get()))
log('Provider 未重建：' + (map.getViewer().scene.terrainProvider === providerBefore))
caption('atlas-terrain-update-tag', '地形已更新：terrainExaggeration = 1.5', 0, 0, '#e1dcff')`),
  },
  {
    id: 'map.terrain.sampleHeight',
    signature: 'map.terrain.sampleHeight(position, options?): Promise<number | null>',
    title: '采样单点高程',
    summary: '用当前地形采样单点高程；ellipsoid 地形直接返回 0。',
    description: 'terrain.sampleHeight(position, options?) 接受 PositionInput，返回 Promise<number | null>。不传 options.level 时使用 sampleTerrainMostDetailed 取最详细层级；传入 level 时使用 sampleTerrain(level)。当前示例为 ellipsoid，因此返回 0；没有可用地形数据的点为 null，输入坐标不会被回写。',
    returns: 'Promise<number | null> — 高程（米），无数据时为 null。',
    params: [
      param('position', 'PositionInput', '经纬度坐标：[lng, lat, height?] 或 { lng, lat, height? }。', true),
      param('options', 'TerrainSampleOptions', '采样选项对象。'),
      param('options.level', 'number', '非负整数层级；不传使用 sampleTerrainMostDetailed。'),
    ],
    scenarios: ['ellipsoid 返回 0', '单点采样', 'await Promise<number | null>', '输入坐标不回写'],
    code: withStage(`const before = map.terrain.get()
onCleanup(async () => { if (before) await map.terrain.set(before) })
await map.terrain.set({ type: 'ellipsoid' })
const height = await map.terrain.sampleHeight({ lng: ORIGIN.lng, lat: ORIGIN.lat })
log('sampleHeight → ' + height + ' 米')
caption('atlas-terrain-sample-height-tag', '高程采样：' + height + ' 米', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.terrain.sampleHeights',
    signature: 'map.terrain.sampleHeights(positions, options?): Promise<Array<number | null>>',
    title: '批量采样高程',
    summary: '一次采样多个经纬度点，返回与入参等长、同顺序的高程数组。',
    description: 'terrain.sampleHeights(positions, options?) 接受 PositionInput[]，内部与 sampleHeight 使用同样的 ellipsoid / level 规则；返回数组与入参顺序一一对应。示例用数组和对象混合格式传入两个点，在当前 ellipsoid 地形下都返回 0。',
    returns: 'Promise<Array<number | null>> — 与入参等长同序的高程数组。',
    params: [
      param('positions', 'PositionInput[]', '非空经纬度坐标数组，元素格式同 position。', true),
      param('options', 'TerrainSampleOptions', '采样选项对象。'),
      param('options.level', 'number', '非负整数层级；不传使用 sampleTerrainMostDetailed。'),
    ],
    scenarios: ['批量采样', '数组 / 对象两种坐标格式', '返回顺序与入参一致', 'ellipsoid 返回 [0, 0]'],
    code: withStage(`const before = map.terrain.get()
onCleanup(async () => { if (before) await map.terrain.set(before) })
await map.terrain.set({ type: 'ellipsoid' })
const heights = await map.terrain.sampleHeights([
  [ORIGIN.lng, ORIGIN.lat],
  { lng: ORIGIN.lng + 0.01, lat: ORIGIN.lat + 0.01 },
])
log('sampleHeights → ' + JSON.stringify(heights))
caption('atlas-terrain-sample-heights-tag', '批量高程采样：' + JSON.stringify(heights), 0, 0, '#e1dcff')`),
  },
]

const SKY_PARAMS = [
  param('options.show', 'boolean', '是否显示天空盒。', false, 'true'),
  param('options.sources', '{ positiveX: string; negativeX: string; positiveY: string; negativeY: string; positiveZ: string; negativeZ: string }', '六个方向贴图 URL；全部必填。'),
]

const SKY_METHODS: MethodSeed[] = [
  {
    id: 'map.skybox.get',
    signature: 'map.skybox.get(): SkyboxSetOptions',
    title: '读取天空盒',
    summary: '读取 show 与六面贴图 sources 的当前配置。',
    description: 'skybox.get 返回当前 show 和 sources；示例读取后做一次 set({ show:false }) 再恢复，确认读回值随 set 改变。',
    returns: 'SkyboxSetOptions — { show, sources }。',
    params: [],
    scenarios: ['读取 show', '读取六面 sources', 'set 后验证'],
    code: withStage(`const before = map.skybox.get()
onCleanup(() => map.skybox.set(before))
log('初始 show=' + JSON.stringify(before.show) + '，sources keys=' + Object.keys(before.sources ?? {}).join(' / '))
map.skybox.set({ show: false })
log('set(false) 后 show=' + map.skybox.get().show)
caption('atlas-skybox-get-tag', '天空盒：读取 show 与六面 sources', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.skybox.set',
    signature: 'map.skybox.set(options): void',
    title: '设置天空盒',
    summary: '关闭天空盒展示 show 字段，再用自定义六面贴图还原并读回 sources。',
    description: 'set 接受 show 与六面 sources。示例关闭天空盒后再用 Cesium 自带 Skybox 贴图的六面路径恢复，完整覆盖 positiveX / negativeX / positiveY / negativeY / positiveZ / negativeZ。onCleanup 还原执行前设置。',
    returns: 'void。',
    params: SKY_PARAMS,
    scenarios: ['show:false 关闭', 'show:true 打开', 'sources 六面贴图全部必填', 'get 读回'],
    code: withStage(`const before = map.skybox.get()
onCleanup(() => map.skybox.set(before))
map.skybox.set({ show: false })
log('关闭 → show=' + map.skybox.get().show)
const base = ${jsString(DEMO_CONFIG.skyboxBaseUrl)}
map.skybox.set({ show: true, sources: { positiveX: base + 'px.jpg', negativeX: base + 'mx.jpg', positiveY: base + 'py.jpg', negativeY: base + 'my.jpg', positiveZ: base + 'pz.jpg', negativeZ: base + 'mz.jpg' } })
const info = map.skybox.get()
log('恢复 → show=' + info.show + '，正 X=' + info.sources.positiveX)
caption('atlas-skybox-set-tag', '天空盒：关闭后已用六面贴图恢复', 0, 0, '#ffe8ba')`),
  },
  {
    id: 'map.skybox.update',
    signature: 'map.skybox.update(patch): void',
    title: '更新天空盒',
    summary: '只切换 show，不必重复传入六面 sources；patch 语义与 set 的差异由示例说明。',
    description: 'skybox.update(patch) 与 set 接收同样形状，示例仅传 { show:false } 并读回，说明未提供 sources 时保留当前贴图。传入新 sources 时应六面齐全。',
    returns: 'void。',
    params: SKY_PARAMS,
    scenarios: ['只改 show', '保留原 sources', 'get 读回', 'onCleanup 还原'],
    code: withStage(`const before = map.skybox.get()
onCleanup(() => map.skybox.set(before))
map.skybox.update({ show: false })
log('update show=false → show=' + map.skybox.get().show)
map.skybox.update({ show: true })
log('update show=true → show=' + map.skybox.get().show + '，sources 仍存在=' + Boolean(map.skybox.get().sources))
caption('atlas-skybox-update-tag', '更新 show：sources 保留不变', 0, 0, '#e1dcff')`),
  },
]

const LIGHT_PARAMS = [
  param('options.enableLighting', 'boolean', '是否开启太阳光照。', false, '当前值'),
  param('options.showGroundAtmosphere', 'boolean', '是否显示地面大气。', false, '当前值'),
  param('options.globeShow', 'boolean', '是否显示地球本体。', false, '当前值'),
]

const LIGHT_METHODS: MethodSeed[] = [
  {
    id: 'map.lighting.get',
    signature: 'map.lighting.get(): LightingSetOptions',
    title: '读取光照配置',
    summary: '读取 enableLighting、showGroundAtmosphere、globeShow 三个布尔开关。',
    description: '示例读取当前三项布尔值，再 set 一组新值并再次读取，验证三个字段都被返回。',
    returns: 'LightingSetOptions — 三个布尔值。',
    params: [],
    scenarios: ['读取全部三个布尔值', 'set 后读回', '只切一个字段'],
    code: withStage(`const before = map.lighting.get()
onCleanup(() => map.lighting.set(before))
log('初始：' + JSON.stringify(before))
map.lighting.set({ enableLighting: true, showGroundAtmosphere: true, globeShow: true })
log('设置后：' + JSON.stringify(map.lighting.get()))
caption('atlas-light-get-tag', '光照：已读取三个开关', 0, 0, '#ffe8ba')`),
  },
  {
    id: 'map.lighting.set',
    signature: 'map.lighting.set(options): void',
    title: '设置光照与地球',
    summary: '一次切换全部三个开关，先关闭再打开，onCleanup 还原原始状态。',
    description: 'lighting.set 接受三个可选布尔字段。示例先关闭全部开关并读回，再恢复全部开启，输出两步结果；保存 before 并在离开示例时还原。',
    returns: 'void。',
    params: LIGHT_PARAMS,
    scenarios: ['全部关闭', '全部开启', 'get 读回', 'onCleanup 恢复'],
    code: withStage(`const before = map.lighting.get()
onCleanup(() => map.lighting.set(before))
map.lighting.set({ enableLighting: false, showGroundAtmosphere: false, globeShow: false })
log('全部关闭：' + JSON.stringify(map.lighting.get()))
map.lighting.set({ enableLighting: true, showGroundAtmosphere: true, globeShow: true })
log('全部开启：' + JSON.stringify(map.lighting.get()))
caption('atlas-light-set-tag', '光照与地球：三个开关已依次关闭再开启', 0, 0, '#d6f8ff')`),
  },
]

const POST_METHODS: MethodSeed[] = [
  {
    id: 'map.postProcess.add',
    signature: 'map.postProcess.add(options): string',
    title: '添加后处理',
    summary: '注入 GLSL 扫描线着色器，完整配置 fragmentShader / uniforms / textureScale / sampleMode。',
    description: 'add 将自定义 GLSL 作为全屏后处理 stage 注入。示例同时传入 fragmentShader、uniforms.amount、textureScale:1.0、sampleMode:"linear"，并注册 onCleanup 移除。着色器做径向色散、扫描线与暗角。',
    returns: 'string — 新后处理 stage 的 id。',
    params: [
      param('options.fragmentShader', 'string', 'GLSL 片元着色器源码，必须包含 main 并写入 out_FragColor。', true),
      param('options.uniforms', 'Record<string, JsonValue>', '传给着色器的 uniform 键值表。'),
      param('options.textureScale', 'number', '采样纹理缩放倍率，必须为正数。', false, '1'),
      param('options.sampleMode', "'nearest' | 'linear'", '纹理采样方式。', false, "'linear'"),
    ],
    scenarios: ['GLSL 径向色散', 'uniforms.amount', 'textureScale', 'sampleMode linear', 'onCleanup 移除'],
    code: withNeonStage(`log('已添加 stage：' + stageId + '，列表长度=' + map.postProcess.list().length)
caption('atlas-post-add-tag', '后处理：径向色散 · 扫描线 · 暗角', 0, -0.017, '#d6f8ff')`),
  },
  {
    id: 'map.postProcess.get',
    signature: 'map.postProcess.get(id): PostProcessInfo | null',
    title: '读取后处理',
    summary: '读取一个 stage 的着色器、uniforms、textureScale 与 sampleMode。',
    description: '示例创建示例 stage 后 get(stageId)，检查 uniforms.amount 和 sampleMode；对不存在的 id 返回 null。',
    returns: 'PostProcessInfo | null',
    params: [param('id', 'string', '后处理 stage id。', true)],
    scenarios: ['读取已添加 stage', '检查 uniforms / sampleMode', '不存在的 id 返回 null'],
    code: withNeonStage(`const info = map.postProcess.get(stageId)
log('get → id=' + info.id + '，uniforms=' + JSON.stringify(info.uniforms) + '，sampleMode=' + info.sampleMode)
log('missing → ' + map.postProcess.get('atlas-missing-stage'))`),
  },
  {
    id: 'map.postProcess.list',
    signature: 'map.postProcess.list(): PostProcessInfo[]',
    title: '列出后处理',
    summary: '查看当前会话注册的 stage 列表及数量，确认 stage id 与顺序。',
    description: 'list 无入参，返回所有已注册 stage 的完整信息。示例在添加本次 stage 后输出 list 长度与 id。',
    returns: 'PostProcessInfo[]',
    params: [],
    scenarios: ['无参调用', '列出 id 与配置', '添加 stage 后数量增加'],
    code: withNeonStage(`const stages = map.postProcess.list()
log('postProcess 列表 ' + stages.length + ' 个：' + stages.map((item) => item.id).join(' / '))
log('当前 stage 在列表中：' + stages.some((item) => item.id === stageId))`),
  },
  {
    id: 'map.postProcess.update',
    signature: 'map.postProcess.update(id, patch): void',
    title: '更新后处理',
    summary: '整体重建 stage，调整 uniforms.amount 并读回新配置。',
    description: 'update 会先移除旧 stage，再用合并后的选项重建一个，因此 id 保持不变但底层 stage 是新实例。示例把 amount 从 1.35 改为 2.1，并读回 uniforms。',
    returns: 'void。',
    params: [
      param('id', 'string', '要更新的 stage id。', true),
      param('patch', 'Partial<PostProcessAddOptions>', '任意选项子集，字段含义同 add。示例传完整的 fragmentShader 与 uniforms。', true),
    ],
    scenarios: ['修改 uniforms.amount', '保持同一 stage id', '整体重建', 'get 读回'],
    code: withNeonStage(`map.postProcess.update(stageId, { fragmentShader: SHADER, uniforms: { amount: 2.1 }, textureScale: 1.0, sampleMode: 'linear' })
log('update 后 amount=' + map.postProcess.get(stageId).uniforms.amount + '，id 不变=' + map.postProcess.get(stageId).id)`),
  },
  {
    id: 'map.postProcess.remove',
    signature: 'map.postProcess.remove(id): void',
    title: '移除后处理',
    summary: '移除 stage 并验证 get 为 null、list 不再包含该 id。',
    description: 'remove(id) 移除 Cesium PostProcessStage 并删除注册记录。示例移除本次添加的 stage 后立即读回，同时保留底层场景对象以观察效果变化。',
    returns: 'void。',
    params: [param('id', 'string', '要移除 stage 的 id。', true)],
    scenarios: ['remove 已注册 stage', 'get → null', 'list 数量减一', '可重新 add'],
    code: withNeonStage(`map.postProcess.remove(stageId)
log('remove 后 get=' + map.postProcess.get(stageId) + '，list=' + map.postProcess.list().length)
const again = map.postProcess.add({ fragmentShader: SHADER, uniforms: { amount: 0.8 }, textureScale: 1.0, sampleMode: 'linear' })
onCleanup(() => { if (map.postProcess.get(again)) map.postProcess.remove(again) })
log('重新 add → ' + again)`),
  },
]

const atmosphereParams = (prefix: 'options' | 'patch') => [
  param(`${prefix}.sky.show`, 'boolean', '是否显示天空边缘的大气散射。', false, 'true'),
  param(`${prefix}.sky.perFragment`, 'boolean', '是否逐片元计算天空大气，质量更高但略慢。', false, 'true'),
  param(`${prefix}.sky.lightIntensity`, 'number', '天空大气光照强度，对应 skyAtmosphere.atmosphereLightIntensity。', false, '42'),
  param(`${prefix}.sky.hueShift`, 'number', '天空大气色相偏移，按 Cesium 0–1 归一化色轮语义，不是角度。', false, '0.08'),
  param(`${prefix}.sky.saturationShift`, 'number', '天空大气饱和度偏移，-1 为灰度。', false, '0.05'),
  param(`${prefix}.sky.brightnessShift`, 'number', '天空大气亮度偏移，-1 为完全变暗。', false, '0'),
  param(`${prefix}.ground.lightIntensity`, 'number', '地球表面大气光照强度，对应 globe.atmosphereLightIntensity。', false, '13'),
  param(`${prefix}.ground.hueShift`, 'number', '地球表面大气色相偏移，沿用 Cesium 0–1 语义。', false, '0.06'),
  param(`${prefix}.ground.saturationShift`, 'number', '地球表面大气饱和度偏移。', false, '0.02'),
  param(`${prefix}.ground.brightnessShift`, 'number', '地球表面大气亮度偏移。', false, '0'),
  param(`${prefix}.content.lightIntensity`, 'number', '3D Tiles / Model 等内容的大气光照强度，对应 scene.atmosphere.lightIntensity。', false, '16'),
  param(`${prefix}.content.hueShift`, 'number', '内容大气色相偏移。', false, '0.05'),
  param(`${prefix}.content.saturationShift`, 'number', '内容大气饱和度偏移。', false, '0'),
  param(`${prefix}.content.brightnessShift`, 'number', '内容大气亮度偏移。', false, '0.04'),
  param(`${prefix}.content.dynamicLighting`, "'none' | 'scene' | 'sun'", '动态大气光照来源：none 不使用，scene 使用场景光源，sun 强制使用太阳方向。', false, "'sun'"),
]

const ATMOSPHERE_METHODS: MethodSeed[] = [
  {
    id: 'map.atmosphere.get',
    signature: 'map.atmosphere.get(): AtmosphereInfo',
    title: '读取大气配置',
    summary: '读取 sky / ground / content 三组有效值，确认它们分别来自三个 Cesium 对象。',
    description:
      'atmosphere.get 读取当前场景实际生效的大气配置：sky 对应 scene.skyAtmosphere，ground 对应 globe.atmosphere*，content 对应 scene.atmosphere。返回值是纯 JSON 深拷贝，可直接序列化。',
    returns: 'AtmosphereInfo — { sky, ground, content } 三组完整有效值。',
    params: [],
    scenarios: ['sky / ground / content 分组读回', '数值与动态光照枚举均为纯 JSON', '修改返回值不影响场景'],
    code: withStage(`const info = map.atmosphere.get()
log('sky: show=' + info.sky.show + '，perFragment=' + info.sky.perFragment + '，lightIntensity=' + info.sky.lightIntensity)
log('ground: lightIntensity=' + info.ground.lightIntensity + '，brightnessShift=' + info.ground.brightnessShift)
log('content: lightIntensity=' + info.content.lightIntensity + '，dynamicLighting=' + info.content.dynamicLighting)
caption('atlas-atmosphere-get-tag', '大气：sky / ground / content 三组有效值已读取', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.atmosphere.set',
    signature: 'map.atmosphere.set(options): void',
    title: '设置大气配置',
    summary: '一次调整天空、地表与内容三组大气；保存 before 并在 onCleanup 还原。',
    description:
      'set 的每组都可选、组内按字段合并。示例把所有常用字段写入 sky / ground / content 三组，并读回动态光照枚举，说明三个 Cesium 原生对象是分别映射而不是互相覆盖。',
    returns: 'void。',
    params: atmosphereParams('options'),
    scenarios: ['天空大气逐片元质量', '地表大气色相 / 饱和度', '内容大气 dynamicLighting=sun', 'get 读回', 'onCleanup 恢复'],
    code: withStage(`const before = map.atmosphere.get()
onCleanup(() => map.atmosphere.set(before))
map.atmosphere.set({
  sky: { show: true, perFragment: true, lightIntensity: 42, hueShift: 0.08, saturationShift: 0.05, brightnessShift: 0 },
  ground: { lightIntensity: 13, hueShift: 0.06, saturationShift: 0.02, brightnessShift: 0 },
  content: { lightIntensity: 16, hueShift: 0.05, saturationShift: 0, brightnessShift: 0.04, dynamicLighting: 'sun' },
})
const info = map.atmosphere.get()
log('sky.perFragment=' + info.sky.perFragment + '，ground.lightIntensity=' + info.ground.lightIntensity)
log('content.lightIntensity=' + info.content.lightIntensity + '，dynamicLighting=' + info.content.dynamicLighting)
caption('atlas-atmosphere-set-tag', '大气三组已设置：天空逐片元 · 地表与内容分别映射', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.atmosphere.update',
    signature: 'map.atmosphere.update(patch): void',
    title: '更新部分大气字段',
    summary: '只更新 sky 和 ground 的少数字段，验证 content 的其他值保持不变。',
    description:
      'update 与 set 相同，只修改传入的组和字段。示例先设置三组初值，再只更新 sky.brightnessShift 与 ground.lightIntensity，读回 content.lightIntensity 确认没有变化。',
    returns: 'void。',
    params: atmosphereParams('patch'),
    scenarios: ['只更新 sky / ground 的部分字段', 'content 分组保持不变', '嵌套字段按组局部更新', 'onCleanup 恢复'],
    code: withStage(`const before = map.atmosphere.get()
onCleanup(() => map.atmosphere.set(before))
map.atmosphere.set({
  sky: { show: true, perFragment: true, lightIntensity: 42, saturationShift: 0.05 },
  ground: { lightIntensity: 13, saturationShift: 0.02 },
  content: { lightIntensity: 16, saturationShift: 0.03, dynamicLighting: 'sun' },
})
const contentBefore = map.atmosphere.get().content.lightIntensity
map.atmosphere.update({ sky: { brightnessShift: 0.08 }, ground: { lightIntensity: 12 } })
const info = map.atmosphere.get()
log('sky.brightnessShift=' + info.sky.brightnessShift + '，ground.lightIntensity=' + info.ground.lightIntensity)
log('content.lightIntensity 保持=' + info.content.lightIntensity + '（更新前 ' + contentBefore + '）')
caption('atlas-atmosphere-update-tag', '局部更新：只改 sky / ground，content 保持原值', 0, 0, '#e1dcff')`),
  },
]

const FOG_PARAMS = [
  param('options.enabled', 'boolean', '是否启用 Cesium 原生大气距离雾。', false, 'true'),
  param('options.renderable', 'boolean', '是否在着色器中真正渲染雾；false 时仍可保留雾的瓦片剔除策略。', false, 'true'),
  param('options.density', 'number', '雾密度标量；与 heightScalar、heightFalloff 共同决定可见范围。', false, '0.0014'),
  param('options.heightScalar', 'number', '随相机高度调整密度的倍率，不能小于 0。', false, '0.002'),
  param('options.heightFalloff', 'number', '相机高度对密度影响的指数，必须大于 0。', false, '0.55'),
  param('options.maxHeight', 'number', '应用雾的相机最大高度（米）；高于该值自动关闭。', false, '60000'),
  param('options.visualDensityScalar', 'number', '只影响视觉浓度的倍率，不改变瓦片剔除强度。', false, '0.35'),
  param('options.screenSpaceErrorFactor', 'number', '雾中地形的屏幕空间误差放大系数；0 关闭该剔除优化。', false, '0'),
  param('options.minimumBrightness', 'number', '雾色最低亮度，取值 0–1。', false, '0.05'),
]

const FOG_METHODS: MethodSeed[] = [
  {
    id: 'map.fog.get',
    signature: 'map.fog.get(): FogInfo',
    title: '读取雾配置',
    summary: '读取 scene.fog 的全部九个有效字段，区分视觉浓度与瓦片剔除系数。',
    description:
      'fog.get 返回 Cesium 当前实际生效的原生雾配置。density 和 screenSpaceErrorFactor 除视觉外还会影响地形瓦片剔除，visualDensityScalar 只影响画面浓度。',
    returns: 'FogInfo — enabled / renderable / density / heightScalar / heightFalloff / maxHeight / visualDensityScalar / screenSpaceErrorFactor / minimumBrightness。',
    params: [],
    scenarios: ['读取九个雾字段', 'enabled 反映 Cesium 当前状态', '纯对象可序列化'],
    code: withStage(`const fog = map.fog.get()
log('enabled=' + fog.enabled + '，renderable=' + fog.renderable + '，density=' + fog.density)
log('heightScalar=' + fog.heightScalar + '，heightFalloff=' + fog.heightFalloff + '，maxHeight=' + fog.maxHeight)
log('visualDensityScalar=' + fog.visualDensityScalar + '，screenSpaceErrorFactor=' + fog.screenSpaceErrorFactor + '，minimumBrightness=' + fog.minimumBrightness)
caption('atlas-fog-get-tag', '雾：已读取视觉浓度与瓦片剔除两类参数', 0, 0, '#d6f8ff')`, 4200, -18),
  },
  {
    id: 'map.fog.set',
    signature: 'map.fog.set(options): void',
    title: '设置原生大气雾',
    summary: '在接近地平线的视角设置九个雾字段，区分视觉浓度与瓦片剔除强度。',
    description:
      'fog.set 映射到 scene.fog。示例打开雾并设置全部字段：density=0.0014 加强视觉和剔除，visualDensityScalar=0.35 只加强画面，screenSpaceErrorFactor=0 关闭雾相关的额外剔除。onCleanup 恢复原值。',
    returns: 'void。',
    params: FOG_PARAMS,
    scenarios: ['九个字段全部写入', '视觉浓度与剔除强度分开调', '接近地平线观察雾', 'onCleanup 恢复'],
    code: withStage(`const before = map.fog.get()
onCleanup(() => map.fog.set(before))
map.fog.set({
  enabled: true,
  renderable: true,
  density: 0.0014,
  heightScalar: 0.002,
  heightFalloff: 0.55,
  maxHeight: 60000,
  visualDensityScalar: 0.35,
  screenSpaceErrorFactor: 0,
  minimumBrightness: 0.05,
})
const fog = map.fog.get()
log('enabled=' + fog.enabled + '，density=' + fog.density + '，visualDensityScalar=' + fog.visualDensityScalar)
log('screenSpaceErrorFactor=' + fog.screenSpaceErrorFactor + '（关闭雾相关额外剔除）')
caption('atlas-fog-set-tag', '大气距离雾已开启：密度 0.0014，视觉倍率 0.35', 0, 0, '#ffe8ba')`, 4200, -18),
  },
  {
    id: 'map.fog.update',
    signature: 'map.fog.update(patch): void',
    title: '更新雾的局部字段',
    summary: '设置一组雾参数后只更新 density 和 visualDensityScalar，验证其他字段保留。',
    description:
      'fog.update 与 set 一样是局部配置：未传字段保持当前值。示例先写入 enabled / heightFalloff / maxHeight / screenSpaceErrorFactor，再只改密度和视觉倍率，并读回 heightFalloff 确认没有被重置。',
    returns: 'void。',
    params: FOG_PARAMS,
    scenarios: ['局部更新 density / visualDensityScalar', 'heightFalloff / maxHeight 保留', 'get 读回', 'onCleanup 恢复'],
    code: withStage(`const before = map.fog.get()
onCleanup(() => map.fog.set(before))
map.fog.set({ enabled: true, heightFalloff: 0.6, maxHeight: 50000, screenSpaceErrorFactor: 1.2 })
map.fog.update({ density: 0.0008, visualDensityScalar: 0.5 })
const fog = map.fog.get()
log('更新后 density=' + fog.density + '，visualDensityScalar=' + fog.visualDensityScalar)
log('仍保留 heightFalloff=' + fog.heightFalloff + '，maxHeight=' + fog.maxHeight + '，screenSpaceErrorFactor=' + fog.screenSpaceErrorFactor)
caption('atlas-fog-update-tag', '更新密度与视觉倍率，其他雾字段保持不变', 0, 0, '#e1dcff')`, 4200, -18),
  },
]

const SHADOW_PARAMS = [
  param('options.enabled', 'boolean', '场景阴影总开关，对应 scene.shadowMap.enabled。', false, 'true'),
  param('options.darkness', 'number', '阴影暗度，取值 0–1；越大阴影越暗。', false, '0.55'),
  param('options.size', 'number', '单张阴影贴图边长（像素），正整数；越大越清晰也越耗性能。', false, '1024'),
  param('options.softShadows', 'boolean', '是否启用 PCF 柔和阴影，会增加纹理采样开销。', false, 'true'),
  param('options.normalOffset', 'boolean', '是否启用沿法线偏移的深度偏差修正。', false, 'true'),
  param('options.fadingEnabled', 'boolean', '太阳接近地平线时是否让阴影逐渐淡出。', false, 'false'),
  param('options.maximumDistance', 'number', '级联阴影的最大距离（米），必须大于 0。', false, '8000'),
]

const SHADOW_METHODS: MethodSeed[] = [
  {
    id: 'map.shadow.get',
    signature: 'map.shadow.get(): ShadowInfo',
    title: '读取场景阴影配置',
    summary: '读取 scene.shadowMap 的七个字段；不读取或改写任何内容对象的阴影模式。',
    description:
      'shadow.get 返回场景级阴影地图当前值。Cesium 默认下 3D Tiles 与 Model 参与投影和接收阴影，Globe 默认只接收，Entity 几何体与普通 Primitive 默认不投影；该管理器不自动修改对象模式。',
    returns: 'ShadowInfo — enabled / darkness / size / softShadows / normalOffset / fadingEnabled / maximumDistance。',
    params: [],
    scenarios: ['读取七个场景阴影字段', '包含默认最大距离和尺寸', '不改变对象模式'],
    code: withStage(`const shadow = map.shadow.get()
log('enabled=' + shadow.enabled + '，darkness=' + shadow.darkness + '，size=' + shadow.size)
log('softShadows=' + shadow.softShadows + '，normalOffset=' + shadow.normalOffset + '，fadingEnabled=' + shadow.fadingEnabled)
log('maximumDistance=' + shadow.maximumDistance + ' 米')
caption('atlas-shadow-get-tag', '场景阴影：已读取 shadowMap 七个字段', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.shadow.set',
    signature: 'map.shadow.set(options): void',
    title: '设置场景阴影',
    summary: '写入阴影开关、暗度、分辨率、柔化、法线偏移、地平线淡出与最大距离。',
    description:
      'shadow.set 只映射 scene.shadowMap。示例设为 1024 像素、softShadows=true、maximumDistance=8000，并关闭地平线淡出，便于对比边界。保存 before 并在 onCleanup 还原。',
    returns: 'void。',
    params: SHADOW_PARAMS,
    scenarios: ['七个字段全部写入', '柔和阴影与分辨率', '关闭地平线淡出', 'onCleanup 恢复'],
    code: withStage(`const before = map.shadow.get()
onCleanup(() => map.shadow.set(before))
map.shadow.set({
  enabled: true,
  darkness: 0.55,
  size: 1024,
  softShadows: true,
  normalOffset: true,
  fadingEnabled: false,
  maximumDistance: 8000,
})
const shadow = map.shadow.get()
log('enabled=' + shadow.enabled + '，size=' + shadow.size + '，softShadows=' + shadow.softShadows)
log('darkness=' + shadow.darkness + '，maximumDistance=' + shadow.maximumDistance + ' 米')
caption('atlas-shadow-set-tag', '场景阴影已开启：1024 像素 · 柔和阴影 · 8 km', 0, 0, '#ffe8ba')`),
  },
  {
    id: 'map.shadow.update',
    signature: 'map.shadow.update(patch): void',
    title: '更新场景阴影参数',
    summary: '只改暗度与最大距离，验证分辨率和柔和阴影开关保持原值。',
    description:
      'shadow.update 只修改传入字段。示例先设置 enabled / size / softShadows / maximumDistance，再仅更新 darkness 和 maximumDistance，并读回 size、softShadows 确认没有被重置。',
    returns: 'void。',
    params: SHADOW_PARAMS,
    scenarios: ['只更新 darkness / maximumDistance', 'size 与 softShadows 保留', 'get 读回', 'onCleanup 恢复'],
    code: withStage(`const before = map.shadow.get()
onCleanup(() => map.shadow.set(before))
map.shadow.set({ enabled: true, size: 512, softShadows: true, normalOffset: true, maximumDistance: 6000 })
map.shadow.update({ darkness: 0.4, maximumDistance: 9000 })
const shadow = map.shadow.get()
log('更新后 darkness=' + shadow.darkness + '，maximumDistance=' + shadow.maximumDistance + ' 米')
log('保留 size=' + shadow.size + '，softShadows=' + shadow.softShadows + '，normalOffset=' + shadow.normalOffset)
caption('atlas-shadow-update-tag', '局部更新阴影暗度与距离，分辨率与柔化保持不变', 0, 0, '#e1dcff')`),
  },
]

const BUILTIN_POST_PARAMS = [
  param('options.hdr', 'boolean', '是否开启 scene.highDynamicRange；只有开启后 tonemapper 与 exposure 才生效。', false, 'true'),
  param('options.tonemapper', "'pbrNeutral' | 'aces' | 'filmic' | 'reinhard' | 'modifiedReinhard'", 'HDR 色调映射算法。', false, "'filmic'"),
  param('options.exposure', 'number', 'HDR 曝光倍率，必须大于 0。', false, '1.15'),
  param('options.fxaa', 'boolean', '是否启用 Cesium 原生 FXAA，执行在所有其他后处理之后。', false, 'true'),
  param('options.bloom.enabled', 'boolean', '是否启用原生 Bloom。', false, 'true'),
  param('options.bloom.contrast', 'number', 'Bloom 对比度，默认 128。', false, '128'),
  param('options.bloom.brightness', 'number', 'Bloom 亮度偏移，默认 -0.3。', false, '-0.25'),
  param('options.bloom.delta', 'number', '模糊步长，必须大于 0。', false, '1'),
  param('options.bloom.sigma', 'number', '模糊标准差，必须大于 0。', false, '2'),
  param('options.bloom.stepSize', 'number', '模糊采样步进，必须大于 0。', false, '5'),
  param('options.bloom.glowOnly', 'boolean', '是否只输出发光层，便于调试。', false, 'false'),
  param('options.ambientOcclusion.enabled', 'boolean', '是否启用 Cesium 原生 HBAO 环境光遮蔽。', false, 'true'),
  param('options.ambientOcclusion.intensity', 'number', 'HBAO 强度，越大遮蔽越明显。', false, '2.2'),
  param('options.ambientOcclusion.bias', 'number', 'HBAO 法线夹角偏差，不能小于 0。', false, '0.1'),
  param('options.ambientOcclusion.lengthCap', 'number', 'HBAO 最大采样距离（米），必须大于 0。', false, '0.26'),
  param('options.ambientOcclusion.directionCount', 'number', 'HBAO 方向数量，正整数。', false, '4'),
  param('options.ambientOcclusion.stepCount', 'number', 'HBAO 每方向步数，正整数。', false, '12'),
  param('options.ambientOcclusion.ambientOcclusionOnly', 'boolean', '是否只输出遮蔽结果，便于调试。', false, 'false'),
]

const BUILTIN_POST_METHODS: MethodSeed[] = [
  {
    id: 'map.postProcess.getBuiltin',
    signature: 'map.postProcess.getBuiltin(): PostProcessBuiltinInfo',
    title: '读取原生内置后处理',
    summary: '读取 FXAA、Bloom、HBAO、HDR、tonemapper、exposure 的当前有效配置。',
    description:
      'getBuiltin 单独读取 Cesium 原生后处理集合上的固定单例；这些内置效果不进入 add / remove / list 管理的自定义 stage 列表。返回值是纯 JSON 深拷贝。',
    returns: 'PostProcessBuiltinInfo — { hdr, tonemapper, exposure, fxaa, bloom, ambientOcclusion }。',
    params: [],
    scenarios: ['读取 HDR / 色调映射 / 曝光', '读取 Bloom 与 HBAO 子项', '与自定义 stage 列表分开'],
    code: withStage(`const info = map.postProcess.getBuiltin()
log('hdr=' + info.hdr + '，tonemapper=' + info.tonemapper + '，exposure=' + info.exposure + '，fxaa=' + info.fxaa)
log('bloom: enabled=' + info.bloom.enabled + '，contrast=' + info.bloom.contrast + '，sigma=' + info.bloom.sigma)
log('HBAO: enabled=' + info.ambientOcclusion.enabled + '，intensity=' + info.ambientOcclusion.intensity + '，steps=' + info.ambientOcclusion.stepCount)
caption('atlas-post-builtin-get-tag', '内置后处理：HDR / 色调映射 / FXAA / Bloom / HBAO 已读取', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.postProcess.setBuiltin',
    signature: 'map.postProcess.setBuiltin(options): void',
    title: '设置原生内置后处理',
    summary: '开启 FXAA、Bloom、HBAO，并按当前上下文能力启用 HDR、filmic 色调映射与曝光。',
    description:
      'setBuiltin 只改传入字段，内置效果固定按 HBAO → Bloom → HDR 色调映射 → 自定义 stages → FXAA 执行。示例先读取上下文是否支持 highDynamicRange；不支持时保持 hdr=false，但仍配置其他效果。onCleanup 恢复完整配置。',
    returns: 'void。',
    params: BUILTIN_POST_PARAMS,
    scenarios: ['FXAA + Bloom + HBAO', '按能力启用 HDR', 'filmic 色调映射与曝光', 'onCleanup 恢复'],
    code: withStage(`const before = map.postProcess.getBuiltin()
onCleanup(() => map.postProcess.setBuiltin(before))
const hdrSupported = map.getViewer().scene.highDynamicRangeSupported
map.postProcess.setBuiltin({
  hdr: hdrSupported,
  tonemapper: 'filmic',
  exposure: 1.15,
  fxaa: true,
  bloom: { enabled: true, contrast: 128, brightness: -0.25, delta: 1, sigma: 2, stepSize: 5, glowOnly: false },
  ambientOcclusion: { enabled: true, intensity: 2.2, bias: 0.1, lengthCap: 0.26, directionCount: 4, stepCount: 12, ambientOcclusionOnly: false },
})
const info = map.postProcess.getBuiltin()
log('HDR=' + info.hdr + '（当前上下文支持=' + hdrSupported + '），tonemapper=' + info.tonemapper + '，exposure=' + info.exposure)
log('FXAA=' + info.fxaa + '，Bloom=' + info.bloom.enabled + '，HBAO=' + info.ambientOcclusion.enabled)
caption('atlas-post-builtin-set-tag', '内置后处理已设置：FXAA · Bloom · HBAO' + (hdrSupported ? ' · HDR filmic' : ' · HDR 不可用'), 0, 0, '#c9ffe9')`),
  },
]

const SCENE_EVENT_METHODS: MethodSeed[] = [
  {
    id: 'map.sceneEvent.on',
    signature: 'map.sceneEvent.on(type, cb): string',
    title: '订阅场景事件',
    summary: '订阅 preRender 与 cameraMoveEnd，拿到 token 并在 onCleanup 退订。',
    description: 'sceneEvent.on 支持 preRender、tileLoadProgress、cameraMoveStart、cameraMoveEnd 等场景事件。示例用 preRender 累计帧数，用 cameraMoveEnd 在 flyTo 完成后打印相机高度；每个 token 都交给 onCleanup 退订。',
    returns: 'string — 可用于 off(token) 的订阅令牌。',
    params: [
      param('type', 'string', '事件类型，如 preRender / tileLoadProgress / cameraMoveStart / cameraMoveEnd。', true),
      param('cb', '(event: unknown) => void', '事件回调；参数形状取决于事件类型。', true),
    ],
    scenarios: ['preRender 帧回调', 'cameraMoveEnd 飞行动画结束', '返回 token', 'onCleanup 退订'],
    code: withStage(`let frames = 0
let lastHeight = 0
const frameToken = map.sceneEvent.on('preRender', () => { frames += 1 })
const moveToken = map.sceneEvent.on('cameraMoveEnd', () => { lastHeight = map.camera.get().height })
onCleanup(() => { map.sceneEvent.off(frameToken); map.sceneEvent.off(moveToken) })
map.camera.flyTo({ lng: 0, lat: 0, height: 3200, heading: 0, pitch: -45, roll: 0, duration: 0.6 })
await sleep(900)
log('preRender 已触发 ' + frames + ' 帧；cameraMoveEnd height=' + lastHeight.toFixed(0))
caption('atlas-event-on-tag', 'preRender 已累计 ' + frames + ' 帧', 0, 0, '#d6f8ff')`),
  },
  {
    id: 'map.sceneEvent.off',
    signature: 'map.sceneEvent.off(token): void',
    title: '退订场景事件',
    summary: '先订阅 cameraMoveStart，再 off(token)，飞行动画时确认不再收到回调。',
    description: 'off(token) 用 on 返回的 token 精确取消订阅。示例先订阅 cameraMoveStart，再调用 off，随后 flyTo；回调执行次数应为 0。之后可再次 on 得到新 token。',
    returns: 'void。',
    params: [param('token', 'string', 'on(type, cb) 返回的订阅令牌。', true)],
    scenarios: ['on 得 token', 'off 取消', '后续事件不再回调', '重复 off 安全'],
    code: withStage(`let calls = 0
const token = map.sceneEvent.on('cameraMoveStart', () => { calls += 1 })
map.sceneEvent.off(token)
map.camera.flyTo({ lng: 0, lat: 0, height: 3000, heading: 0, pitch: -45, roll: 0, duration: 0.5 })
await sleep(800)
log('off 后 cameraMoveStart 回调次数=' + calls)
caption('atlas-event-off-tag', '已退订 cameraMoveStart：回调次数 ' + calls, 0, 0, '#ffe8ba')`),
  },
]

export const SCENE_MODULES = {
  camera: CAMERA_METHODS,
  clock: CLOCK_METHODS,
  imagery: IMAGERY_METHODS,
  terrain: TERRAIN_METHODS,
  skybox: SKY_METHODS,
  lighting: LIGHT_METHODS,
  atmosphere: ATMOSPHERE_METHODS,
  fog: FOG_METHODS,
  shadow: SHADOW_METHODS,
  postProcess: [...POST_METHODS, ...BUILTIN_POST_METHODS],
  sceneEvent: SCENE_EVENT_METHODS,
}
