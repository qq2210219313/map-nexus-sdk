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
    description: 'camera.get 返回当前相机位置和姿态的纯对象，可直接用于 setView 或序列化。示例先放置一个中心光束作为参照，再打印相机六项数值。',
    returns: 'CameraInfo — { lng, lat, height, heading, pitch, roll }。',
    params: [],
    scenarios: ['读取六项姿态', '纯对象可直接序列化', '与 setView 字段一一对应'],
    code: withStage(`const info = map.camera.get()
log('相机：lng=' + info.lng.toFixed(4) + '，lat=' + info.lat.toFixed(4) + '，height=' + info.height.toFixed(0))
log('姿态：heading=' + info.heading.toFixed(1) + '，pitch=' + info.pitch.toFixed(1) + '，roll=' + info.roll.toFixed(1))
map.entity.cylinder({ id: 'atlas-camera-marker', position: at(0, 0, 150), style: { length: 300, topRadius: 18, bottomRadius: 82, color: '#5ee8ffbb', outline: true, outlineColor: '#e3fcff', outlineWidth: 2 } })`),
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
    description: 'flyTo 与 setView 接收相同的 CameraViewOptions，但按 duration 播放平滑运镜。示例从高空俯冲到中心光环附近，等待 1.6 秒后输出实际相机数值。',
    returns: 'void。方法本身立即返回，动画在 Cesium 时钟中播放。',
    params: CAMERA_ARGS,
    scenarios: ['duration 控制动画时长', '起始高空 → 中心近景', 'heading / pitch 同步过渡', 'await sleep 后 get 验证'],
    code: withStage(`map.entity.cylinder({ id: 'atlas-fly-core', position: at(0, 0, 180), style: { length: 360, topRadius: 24, bottomRadius: 90, color: '#a78bfabb', outline: true, outlineColor: '#f4edff', outlineWidth: 3 } })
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
    description: 'clock.get 返回 ClockInfo 纯对象。示例设置一个 15 秒区间并读取全部七个字段，随后创建一个点作为视觉参照。',
    returns: 'ClockInfo — { startTime, stopTime, currentTime, multiplier, shouldAnimate, clockRange, clockStep }。',
    params: [],
    scenarios: ['读取七个字段', 'start / stop / current 都为 ISO 字符串', '读取枚举值'],
    code: withStage(`map.clock.set({ startTime: '2026-01-01T00:00:00Z', stopTime: '2026-01-01T00:15:00Z', currentTime: '2026-01-01T00:04:00Z', multiplier: 2, shouldAnimate: false, clockRange: 'LOOP_STOP', clockStep: 'SYSTEM_CLOCK_MULTIPLIER' })
const info = map.clock.get()
log('时间=' + info.currentTime + ' → ' + info.stopTime + '，倍速=' + info.multiplier + '，animate=' + info.shouldAnimate)
log('range=' + info.clockRange + '，step=' + info.clockStep)
map.entity.point({ id: 'atlas-clock-get-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-clock-set-point', position: at(0, 0, 80), style: { pixelSize: 28, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })`),
  },
  {
    id: 'map.clock.start',
    signature: 'map.clock.start(): void',
    title: '开始时钟',
    summary: '把 shouldAnimate 设为 true，推进 700ms 并读取 currentTime 变化。',
    description: 'start 无入参，打开时间推进。示例将倍速设为 60、打开动画，等待约 0.7 秒后比较前后 currentTime，验证时间实际向前。',
    returns: 'void。',
    params: [],
    scenarios: ['start 打开时间推进', 'multiplier 放大每秒推进量', 'before / after 时间对比', '点作为视觉参照'],
    code: withStage(`map.clock.set({ currentTime: '2026-01-01T00:00:00Z', stopTime: '2026-01-02T00:00:00Z', multiplier: 60, shouldAnimate: false })
const before = map.clock.get().currentTime
map.clock.start()
await sleep(700)
const after = map.clock.get()
log('start：' + before + ' → ' + after.currentTime + '，shouldAnimate=' + after.shouldAnimate)
map.entity.point({ id: 'atlas-clock-start-point', position: at(0, 0, 80), style: { pixelSize: 28, color: '#5df2b3', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-clock-pause-point', position: at(0, 0, 80), style: { pixelSize: 28, color: '#a78bfa', outlineColor: '#ffffff' } })`),
  },
]

const IMAGERY_ADD_PARAMS = [
  param('options.type', "'url' | 'osm' | 'wms' | 'wmts' | 'arcgis' | 'ion'", '影像服务类型。示例使用本地 url 瓦片。', true),
  param('options.url', 'string', '服务地址；url 类型为模板前缀，其他类型为服务根地址。'),
  param('options.template', 'string', `url 类型的瓦片 URL 模板，来自 config.js，当前为 ${SAMPLE_TILE_PRIMARY_TEMPLATE}。`),
  param('options.layers', 'string', 'WMS 图层名。'),
  param('options.layer', 'string', 'WMTS 图层名。'),
  param('options.assetId', 'number', 'Ion 影像资产 id。'),
  param('options.token', 'string', 'ArcGIS token。'),
  param('options.accessToken', 'string', 'Ion accessToken。'),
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
]

const imagery = (name: string, title: string, summary: string, description: string, returns: string, params: MethodSeed['params'], scenarios: string[], action: string): MethodSeed => ({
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
const id = map.imagery.add(${JSON.stringify(SAMPLE_TILE_PRIMARY)})
onCleanup(() => { if (map.imagery.get(id)) map.imagery.remove(id) })
${action}
for (let i = 0; i < 24; i += 1) {
  const a = (Math.PI * 2 * i) / 24
  map.entity.point({ id: 'atlas-imagery-star-' + i, position: at(Math.cos(a) * 0.018, Math.sin(a) * 0.018, 70), style: { pixelSize: 10 + (i % 3) * 4, color: i % 2 ? '#5ee8ff' : '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
}
caption('atlas-imagery-tag', ${jsString(`IMAGERY / ${SAMPLE_TILE_PRIMARY_TEMPLATE}`)}, -0.005, -0.017, '#d5f8ff')`),
})

const IMAGERY_METHODS: MethodSeed[] = [
  imagery('add', '添加影像', '加载 config.js 中 primary 套影像瓦片，覆盖 type / template / visible 与 onCleanup 恢复。', `使用 config.js 的 sampleTiles.primary（当前 ${SAMPLE_TILE_PRIMARY_TEMPLATE}）新增影像层；onCleanup 保证切换示例或重跑时移除该层，不污染基础底图。完整参数表覆盖 url / wms / wmts / arcgis / ion 六个分支的字段。`, 'string — 新影像层的 id。', IMAGERY_ADD_PARAMS, ['config.js 影像模板', 'visible:true', 'onCleanup 移除', '六种 provider 字段全部列出'], `log('已添加影像：' + id + '，type=' + map.imagery.get(id).type)`),
  imagery('get', '读取影像', '按 id 读取影像配置，检查 template 与 visible，并读不存在的 id。', 'imagery.get(id) 返回 ImageryInfo（id 加完整创建选项）；不存在返回 null。示例在新增本地瓦片后读取 template 与 visible。', 'ImageryInfo | null', [param('id', 'string', '影像层 id。', true)], ['读取 ImageryInfo', '检查 template / visible', '不存在的 id 返回 null'], `log('get → ' + JSON.stringify(map.imagery.get(id)))\nlog('missing → ' + map.imagery.get('atlas-missing-imagery'))`),
  imagery('list', '列出影像', '查看当前影像层的完整列表，区分基础底图与新增影像。', 'imagery.list() 返回通过 ImageryManager.add 注册的影像列表；基础底图不在该列表里。示例添加一层后打印 list 长度与每个 id。', 'ImageryInfo[]', [], ['无参调用', '列出已注册影像', '不包含内置基础底图'], `log('已注册影像 ' + map.imagery.list().length + ' 个：' + map.imagery.list().map((item) => item.id).join(' / '))\nlog('基础底图与新增层可同时存在')`),
  imagery('update', '更新影像', '先用同一模板重建 provider，再仅切换 visible；两类 patch 都演示。', 'imagery.update(id, patch) 会与旧配置合并。provider 相关字段变化时重建 Cesium ImageryLayer，仅 visible 变化时直接显示或隐藏。示例更新 visible:false，再更新 type / template / visible:true。', 'void', [param('id', 'string', '影像层 id。', true), param('patch', 'Partial<ImageryAddOptions>', '任意创建选项的子集，全部字段同上表。', true)], ['只更新 visible', '更新 provider 字段并重建', '未传字段保持', 'get 读回'], `map.imagery.update(id, { visible: false })\nlog('visible=false → ' + map.imagery.get(id).visible)\nmap.imagery.update(id, { type: 'url', template: url, visible: true })\nlog('替换 provider → ' + map.imagery.get(id).template + '，visible=' + map.imagery.get(id).visible)`),
  imagery('setVisible', '切换影像显隐', '隐藏、再显示本地瓦片影像，并读回 visible；与 remove 不同，不重建 provider。', 'setVisible(id, visible) 直接设置底层显示并更新配置。示例两次切换并读回，同时确认该层仍存在于 list。', 'void', [param('id', 'string', '影像层 id。', true), param('visible', 'boolean', 'true 显示，false 隐藏。', true)], ['隐藏', '重新显示', '仍存在于 list', '不重建 provider'], `map.imagery.setVisible(id, false)\nlog('隐藏 → visible=' + map.imagery.get(id).visible)\nmap.imagery.setVisible(id, true)\nlog('显示 → visible=' + map.imagery.get(id).visible + '，仍在 list=' + map.imagery.list().some((item) => item.id === id))`),
  imagery('remove', '移除影像', '移除本地影像层并读回 get；list 长度减少，底层影像层回收。', `remove(id) 会销毁 Cesium ImageryLayer 并删除注册记录。示例切到 config.js 中 alternate 套模板（当前 ${SAMPLE_TILE_ALTERNATE_TEMPLATE}）前先移除 primary，再读回 get 为 null，避免切换后残留。`, 'void', [param('id', 'string', '要移除的影像层 id。', true)], ['移除影像', 'get → null', 'list 数量减一', '可重新 add 另一模板'], `map.imagery.remove(id)\nlog('remove 后 get=' + map.imagery.get(id) + '，list=' + map.imagery.list().length)\nconst next = map.imagery.add(${JSON.stringify(SAMPLE_TILE_ALTERNATE)})\nonCleanup(() => { if (map.imagery.get(next)) map.imagery.remove(next) })\nlog('重新 add 另一模板 → ' + next)`),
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
map.entity.point({ id: 'atlas-terrain-get-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })`),
  },
  {
    id: 'map.terrain.set',
    signature: 'map.terrain.set(options): Promise<void>',
    title: '设置地形',
    summary: '异步设置 ellipsoid 地形，保存旧值并在 onCleanup 中恢复。',
    description: 'terrain.set 可切换 url / ellipsoid / ion / arcgis 四类 provider。示例使用离线的 ellipsoid，await 完成后读回；onCleanup 用 before 恢复，避免影响后续示例。',
    returns: 'Promise<void> — provider 切换完成。',
    params: [
      param('options', 'TerrainSetOptions', '地形配置。', true),
      param('options.type', "'url' | 'ellipsoid' | 'ion' | 'arcgis'", '地形类型。', true),
      param('options.url', 'string', 'type:url 时的地形服务地址。'),
      param('options.assetId', 'number', 'type:ion 时的资产 id。'),
      param('options.accessToken', 'string', 'Ion accessToken；会写入 Cesium 全局配置。'),
      param('options.token', 'string', 'ArcGIS 地形 token。'),
      param('options.requestVertexNormals', 'boolean', '是否请求顶点法线，用于光照。', false, 'false'),
      param('options.requestWaterMask', 'boolean', '是否请求水面掩膜。', false, 'false'),
    ],
    scenarios: ['ellipsoid 离线地形', 'await set 完成', '旧状态保存', 'onCleanup 恢复'],
    code: withStage(`const before = map.terrain.get()
onCleanup(async () => { if (before) await map.terrain.set(before) })
await map.terrain.set({ type: 'ellipsoid', requestVertexNormals: false, requestWaterMask: false })
log('set 完成 → ' + JSON.stringify(map.terrain.get()))
map.entity.point({ id: 'atlas-terrain-set-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })`),
  },
  {
    id: 'map.terrain.update',
    signature: 'map.terrain.update(patch): Promise<void>',
    title: '更新地形选项',
    summary: '用 patch 更新 requestVertexNormals，其余地形配置保留。',
    description: '示例先设置 ellipsoid，再 update({ requestVertexNormals: true })；读回显示 type 仍为 ellipsoid 且法线开关已更新。onCleanup 恢复执行前状态。',
    returns: 'Promise<void>',
    params: [
      param('patch', 'Partial<TerrainSetOptions>', '要修改的地形字段，含义同 set。'),
      param('patch.requestVertexNormals', 'boolean', '开启或关闭法线请求。'),
      param('patch.requestWaterMask', 'boolean', '开启或关闭水面掩膜。'),
    ],
    scenarios: ['先 set 再 update', '保留 type', '打开 requestVertexNormals', 'get 读回'],
    code: withStage(`const before = map.terrain.get()
onCleanup(async () => { if (before) await map.terrain.set(before) })
await map.terrain.set({ type: 'ellipsoid' })
await map.terrain.update({ requestVertexNormals: true })
log('update 后：' + JSON.stringify(map.terrain.get()))
map.entity.point({ id: 'atlas-terrain-update-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-skybox-get-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-skybox-set-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-skybox-update-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-light-get-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-light-set-point', position: at(0, 0, 80), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
caption('atlas-post-add-tag', 'POSTPROCESS / radial split · scanline · vignette', 0, -0.017, '#d6f8ff')`),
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
map.entity.point({ id: 'atlas-event-on-tag', position: at(0, 0, 80), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })`),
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
map.entity.point({ id: 'atlas-event-off-tag', position: at(0, 0, 80), style: { pixelSize: 26, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })`),
  },
]

export const SCENE_MODULES = {
  camera: CAMERA_METHODS,
  clock: CLOCK_METHODS,
  imagery: IMAGERY_METHODS,
  terrain: TERRAIN_METHODS,
  skybox: SKY_METHODS,
  lighting: LIGHT_METHODS,
  postProcess: POST_METHODS,
  sceneEvent: SCENE_EVENT_METHODS,
}
