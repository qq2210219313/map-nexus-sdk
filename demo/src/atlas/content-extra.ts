import { param, withStage } from './core'
import type { MethodSeed } from './types'
import { DEMO_CONFIG, jsString } from '../map-config'

function seed(id: string, title: string, summary: string, description: string, returns: string, params: MethodSeed['params'], scenarios: string[], code: string): MethodSeed {
  return { id, title, summary, description, returns, params, scenarios, code, signature: '' }
}

const TILESET_ADD_PARAMS = [
  param('options', 'TilesetAddOptions', '3D Tiles 的加载配置。', true),
  param('options.url', 'string', 'tileset.json 的 URL；示例使用项目内置离线资源。', true),
  param('options.id', 'string', '对象唯一 id；省略时由 SDK 自动生成。', false, '自动生成'),
  param('options.layerId', 'string', '绑定图层 id；省略进入主图层。', false, '主图层'),
  param('options.selfVisible', 'boolean', '对象自身显隐。', false, 'true'),
  param('options.meta', 'JsonValue', '可序列化的业务元数据。', false, 'undefined'),
  param('options.tilesetOptions', 'Record<string, unknown>', '原样透传给 Cesium3DTileset.fromUrl 的构造选项。', false, '{}'),
  param('options.tileStyle', 'TilesetStyle | null', '3D Tiles 声明式样式（Cesium3DTileStyle JSON），与 customShader 互斥。'),
  param('options.customShader', 'TilesetCustomShader | null', '纯 JSON 的 CustomShader 配置，与 tileStyle 互斥。'),
  param('options.clippingPlanes', 'TilesetClippingPlanes | null', '相对 3D Tiles 根节点的裁剪平面集合。'),
]

const GEO_DATA = `{
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: 'atlas-area' }, geometry: { type: 'Polygon', coordinates: [[[-0.018, -0.010], [0.018, -0.010], [0.018, 0.012], [-0.018, 0.012], [-0.018, -0.010]]] } },
    { type: 'Feature', properties: { name: 'atlas-line' }, geometry: { type: 'LineString', coordinates: [[-0.018, -0.012], [-0.006, 0.004], [0.006, -0.006], [0.018, 0.010]] } },
    { type: 'Feature', properties: { name: 'atlas-star-a' }, geometry: { type: 'Point', coordinates: [-0.009, 0.004] } },
    { type: 'Feature', properties: { name: 'atlas-star-b' }, geometry: { type: 'Point', coordinates: [0.011, -0.004] } },
  ],
}`

const tilesetLoader = (action: string) => `const id = 'atlas-tileset'
const ready = waitEvent('tileset:ready', (event) => event.id === id, 15000)
map.tileset.add({ id, url: ${jsString(DEMO_CONFIG.tilesetUrl)}, layerId: map.layer.getMain(), selfVisible: true, meta: { atlas: true }, tilesetOptions: { maximumScreenSpaceError: 16 } })
map.camera.setView(targetView(-75.6121, 40.0425, 820, -64))
await ready
await sleep(350)
${action}`

const TILESET_DEMO_STYLE = `{
  color: {
    conditions: [
      ['\${Height} > 40', 'color("orange")'],
      ['true', 'color("deepskyblue")'],
    ],
  },
  show: '\${Height} > 0',
}`

const TILESET_DEMO_SHADER = `{
  lightingModel: 'unlit',
  uniforms: { u_color: { type: 'vec4', value: [0.2, 0.7, 0.95, 1] } },
  fragmentShaderText: 'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) { material.diffuse = u_color.rgb; }',
}`

const TILESET_DEMO_CLIPPING = `{
  planes: [{ normal: { x: 0, y: 0, z: -1 }, distance: 40 }],
  unionClippingRegions: true,
  edgeColor: '#00e5ff',
  edgeWidth: 2,
}`

export const TILESET_METHODS: MethodSeed[] = [
  {
    id: 'map.tileset.add',
    signature: 'map.tileset.add(options): string',
    title: '加载 3D Tiles 瓦片',
    summary: '用 waitEvent 等本地 3D Tiles 瓦片就绪后再读回，覆盖全部创建选项。',
    description:
      `先注册 tileset:ready 的等待，再调用 add 加载 config.js 的 tilesetUrl（当前 ${DEMO_CONFIG.tilesetUrl}）。url、id、layerId、selfVisible、meta、tilesetOptions 都在示例里给出；await 就绪后输出 get 读回的 id 与 type。`,
    returns: 'string — 3D Tiles 瓦片对象 id，可用于 get / update / remove。',
    params: TILESET_ADD_PARAMS,
    scenarios: ['本地 tileset.json', 'await tileset:ready', '自定义 id / layerId', 'meta 与 tilesetOptions'],
    code: tilesetLoader(`const info = map.tileset.get(id)
log('tileset:ready → ' + info.id + '，type=' + info.type + '，meta=' + JSON.stringify(info.meta))`),
  },
  {
    id: 'map.tileset.get',
    signature: 'map.tileset.get(id): EntityInfo | null',
    title: '读取 3D Tiles 瓦片',
    summary: '加载本地 3D Tiles 瓦片后读取描述模型与图层归属。',
    description:
      'tileset.get(id) 返回 3D Tiles 瓦片的 EntityInfo；不存在或不是 tileset 时返回 null。示例加载后读取 style.url、layerId、selfVisible 与 meta。',
    returns: 'EntityInfo | null — 命中时是克隆后的描述对象。',
    params: [param('id', 'string', 'tileset 对象 id。', true)],
    scenarios: ['读取已加载 tileset', '查看 url / layerId / meta', '不存在的 id 返回 null'],
    code: tilesetLoader(`const info = map.tileset.get(id)
log('get → ' + info.id + '，url=' + info.style.url + '，layerId=' + info.layerId)
log('missing → ' + map.tileset.get('atlas-missing-tileset'))`),
  },
  {
    id: 'map.tileset.update',
    signature: 'map.tileset.update(id, patch): void',
    title: '更新 3D Tiles 瓦片',
    summary: '更新 meta 与 tilesetOptions，验证 update 保留 url 与图层归属。',
    description:
      'tileset.update(id, patch) 支持 url、tilesetOptions、meta。示例在就绪后更新 meta 并设置 maximumScreenSpaceError，随后用 get 读回新的 meta；未传的 url、layerId 保持不变。',
    returns: 'void。patch 必须为对象。',
    params: [
      param('id', 'string', '要更新的 tileset id。', true),
      param('patch', 'TilesetUpdateOptions', '要更新的字段。', true),
      param('patch.url', 'string', '新的 tileset.json URL；会触发重新加载。'),
      param('patch.tilesetOptions', 'Record<string, unknown>', '透传给 Cesium3DTileset 的选项；与原值合并。'),
      param('patch.meta', 'JsonValue', '新的业务元数据。'),
      param('patch.tileStyle', 'TilesetStyle | null', '替换或清除 3D Tiles 样式；传 null 清除。'),
      param('patch.customShader', 'TilesetCustomShader | null', '替换或清除 CustomShader；传 null 清除。'),
      param('patch.clippingPlanes', 'TilesetClippingPlanes | null', '替换或清除裁剪平面；传 null 清除。'),
    ],
    scenarios: ['更新 meta', '更新 tilesetOptions', '保留 url', 'get 读回验证'],
    code: tilesetLoader(`map.tileset.update(id, { meta: { revision: 2 }, tilesetOptions: { maximumScreenSpaceError: 8 } })
const info = map.tileset.get(id)
log('update 后 meta=' + JSON.stringify(info.meta) + '，url 仍=' + info.style.url)`),
  },
  {
    id: 'map.tileset.remove',
    signature: 'map.tileset.remove(id): void',
    title: '移除 3D Tiles 瓦片',
    summary: '移除已加载的 3D Tiles 瓦片并验证 get / has，之后仍可重新 add。',
    description:
      '示例加载本地 tileset，读取一次 id，然后 remove；get 变为 null，has 变为 false。tileset 的 URL 再次 add 可重新创建，不受已删除对象影响。',
    returns: 'void。id 不存在时抛错。',
    params: [param('id', 'string', '要移除的 tileset id。', true)],
    scenarios: ['remove 已加载对象', 'get → null', 'has → false', '移除后可重新 add'],
    code: tilesetLoader(`map.tileset.remove(id)
log('remove 后 get=' + map.tileset.get(id) + '，has=' + map.entity.has(id))
const again = map.tileset.add({ id: 'atlas-tileset-again', url: ${jsString(DEMO_CONFIG.tilesetUrl)} })
log('重新 add → ' + again + '，type=' + map.tileset.get(again).type)`),
  },
  {
    id: 'map.tileset.setStyle',
    signature: 'map.tileset.setStyle(id, style): void',
    title: '设置 3D Tiles 样式',
    summary: '等待本地 3D Tiles 就绪后应用声明式样式，原地更新且不重新加载数据。',
    description:
      'setStyle(id, style) 接收 Cesium3DTileStyle 的纯 JSON，示例按 Height 属性给不同建筑着色并隐藏 Height 不大于 0 的要素。修改样式只触发 tileset:update，不会再次触发 tileset:ready，也不会重建原生 tileset。',
    returns: 'void。样式非法、包含未知字段或与 customShader 冲突时抛错，原配置不变。',
    params: [
      param('id', 'string', 'tileset 对象 id。', true),
      param('style', 'TilesetStyle | null', 'Cesium3DTileStyle JSON；传 null 清除样式。', true),
      param('style.color', 'JsonValue', '颜色表达式或 conditions 条件数组。'),
      param('style.show', 'JsonValue', '要素显隐表达式，结果转换为布尔值。'),
    ],
    scenarios: ['声明式颜色表达式', '条件着色', '原地更新', '不触发 ready'],
    code: tilesetLoader(`const style = ${TILESET_DEMO_STYLE}
map.tileset.setStyle(id, style)
const saved = map.tileset.getStyle(id)
log('setStyle → color=' + JSON.stringify(saved.color) + '，show=' + saved.show)`),
  },
  {
    id: 'map.tileset.getStyle',
    signature: 'map.tileset.getStyle(id): TilesetStyle | null',
    title: '读取 3D Tiles 样式',
    summary: '设置样式后读回克隆后的 JSON，验证 getStyle 与 setStyle 往返一致。',
    description:
      'getStyle(id) 从描述模型读取 tileStyle；尚未设置或已清除时返回 null。示例先 setStyle，再读回 color 与 show，返回值是纯 JSON。',
    returns: 'TilesetStyle | null。',
    params: [param('id', 'string', 'tileset 对象 id。', true)],
    scenarios: ['读取已设置样式', '确认纯 JSON 往返', '未设置返回 null'],
    code: tilesetLoader(`map.tileset.setStyle(id, ${TILESET_DEMO_STYLE})
const style = map.tileset.getStyle(id)
log('getStyle → ' + JSON.stringify(style))
map.tileset.setStyle(id, null)
log('清除后 → ' + map.tileset.getStyle(id))`),
  },
  {
    id: 'map.tileset.setCustomShader',
    signature: 'map.tileset.setCustomShader(id, shader): void',
    title: '设置 CustomShader',
    summary: '应用纯 JSON 描述的 GLSL CustomShader，通过 vec4 uniform 修改 model 材质颜色。',
    description:
      'setCustomShader(id, shader) 把 uniforms、lightingModel 与 GLSL 源码转换为 Cesium.CustomShader。示例使用 unlit 光照模型和 u_color，在 fragmentMain 中修改 material.diffuse。tileStyle 与 customShader 不能同时存在，需要先清除样式。',
    returns: 'void。缺少 fragmentMain/vertexMain、uniform 形状错误或样式冲突时抛错。',
    params: [
      param('id', 'string', 'tileset 对象 id。', true),
      param('shader', 'TilesetCustomShader | null', 'CustomShader JSON；传 null 清除。', true),
      param('shader.lightingModel', "'unlit' | 'pbr'", '光照模型。'),
      param('shader.uniforms', 'Record<string, TilesetShaderUniform>', 'uniform 名到 { type, value } 的映射。'),
      param('shader.fragmentShaderText', 'string', '包含 void fragmentMain(...) 的 GLSL 片段。'),
    ],
    scenarios: ['纯 JSON CustomShader', 'vec4 uniform', 'unlit 材质', '原地更新不重载'],
    code: tilesetLoader(`const shader = ${TILESET_DEMO_SHADER}
map.tileset.setCustomShader(id, shader)
log('setCustomShader → ' + JSON.stringify(map.tileset.getCustomShader(id).uniforms))`),
  },
  {
    id: 'map.tileset.getCustomShader',
    signature: 'map.tileset.getCustomShader(id): TilesetCustomShader | null',
    title: '读取 CustomShader',
    summary: '设置后读回 CustomShader 的 JSON 配置，验证 uniform 与 GLSL 已保存到描述模型。',
    description:
      'getCustomShader(id) 返回当前 CustomShader 的纯 JSON 配置；未设置或已清除时返回 null。示例读取 uniform、光照模型与 fragmentShaderText，并演示清除。',
    returns: 'TilesetCustomShader | null。',
    params: [param('id', 'string', 'tileset 对象 id。', true)],
    scenarios: ['读取 uniforms', '读取 lightingModel', '清除返回 null'],
    code: tilesetLoader(`map.tileset.setCustomShader(id, ${TILESET_DEMO_SHADER})
const shader = map.tileset.getCustomShader(id)
log('getCustomShader → lighting=' + shader.lightingModel + '，uniforms=' + Object.keys(shader.uniforms).join(','))
map.tileset.setCustomShader(id, null)
log('清除后 → ' + map.tileset.getCustomShader(id))`),
  },
  {
    id: 'map.tileset.setClippingPlanes',
    signature: 'map.tileset.setClippingPlanes(id, clippingPlanes): void',
    title: '设置 3D Tiles 裁剪平面',
    summary: '在 3D Tiles 裁剪坐标系中设置一个水平裁剪面，并显示裁剪边缘。',
    description:
      'setClippingPlanes(id, config) 接收 planes、edgeColor、edgeWidth 等 JSON。示例用 normal=(0,0,-1)、distance=40 裁掉局部坐标 z 大于 40 的部分。裁剪坐标系来自 tileset 根节点的 transform；不是经纬度。修改只触发 tileset:update，不触发 ready。',
    returns: 'void。平面数组、法线、颜色或矩阵非法时抛错，原裁剪集合不变。',
    params: [
      param('id', 'string', 'tileset 对象 id。', true),
      param('clippingPlanes', 'TilesetClippingPlanes | null', '裁剪平面集合；传 null 清除。', true),
      param('clippingPlanes.planes', 'TilesetClippingPlane[]', '每个平面含 normal 与 distance。'),
      param('clippingPlanes.edgeColor', 'string', '裁剪边缘颜色（CSS 颜色）。'),
      param('clippingPlanes.edgeWidth', 'number', '裁剪边缘宽度（像素）。'),
      param('clippingPlanes.unionClippingRegions', 'boolean', '多平面时是否任一平面外侧即裁剪。'),
    ],
    scenarios: ['局部坐标裁剪平面', '裁剪边缘', '原生属性读回', '原地更新不重载'],
    code: tilesetLoader(`map.tileset.setClippingPlanes(id, ${TILESET_DEMO_CLIPPING})
const saved = map.tileset.getClippingPlanes(id)
log('setClippingPlanes → planes=' + saved.planes.length + '，edgeWidth=' + saved.edgeWidth)`),
  },
  {
    id: 'map.tileset.getClippingPlanes',
    signature: 'map.tileset.getClippingPlanes(id): TilesetClippingPlanes | null',
    title: '读取裁剪平面',
    summary: '设置水平裁剪面后读回归一化后的法线与距离，再清除裁剪。',
    description:
      'getClippingPlanes(id) 返回当前 JSON 配置；法线会归一化并按比例修正 distance，示例输入法线长度 2、distance 20，读取结果为法线长度 1、distance 10。',
    returns: 'TilesetClippingPlanes | null。',
    params: [param('id', 'string', 'tileset 对象 id。', true)],
    scenarios: ['读回平面参数', '法线归一化', '清除返回 null'],
    code: tilesetLoader(`map.tileset.setClippingPlanes(id, ${TILESET_DEMO_CLIPPING})
const clipping = map.tileset.getClippingPlanes(id)
log('getClippingPlanes → ' + JSON.stringify(clipping.planes[0]))
map.tileset.setClippingPlanes(id, null)
log('清除后 → ' + map.tileset.getClippingPlanes(id))`),
  },
  {
    id: 'map.tileset.pick',
    signature: 'map.tileset.pick(screen, options?): TilesetFeaturePickResult[]',
    title: '拾取 3D Tiles 内容要素',
    summary: '在真实建筑群画面上扫描像素，返回 tilesetId、featureId 与纯 JSON 属性快照。',
    description:
      'pick(screen, options?) 只返回 3D Tiles 内容要素，不包含 Entity 或数据源要素；统一拾取请用 mouseEvent.pick。示例遍历画布像素寻找真实命中，读取首条结果的 tilesetId、featureId、properties，并验证 tilesetId 过滤。',
    returns: 'TilesetFeaturePickResult[] — 从前往后排列的只读 JSON 快照；无命中返回空数组。',
    params: [
      param('screen', '{ x: number; y: number }', '相对 Cesium 画布左上角的屏幕坐标（像素）。', true),
      param('options.limit', 'number', 'drillPick 最大命中数，正整数，默认 10。'),
      param('options.tilesetId', 'string', '只返回指定 3D Tiles 对象的要素。'),
    ],
    scenarios: ['真实 b3dm 要素拾取', 'featureId 与属性快照', 'tilesetId 过滤', '纯 JSON 结果'],
    code: tilesetLoader(`await sleep(700)
const primitives = map.getViewer().scene.primitives
let nativeTileset
for (let i = 0; i < primitives.length; i++) {
  const candidate = primitives.get(i)
  if (candidate && candidate.root && candidate.boundingSphere) nativeTileset = candidate
}
let hit
let screen
const center = nativeTileset ? map.utils.worldToScreen(nativeTileset.boundingSphere.center) : undefined
const offsets = [[0, 0], [0, 20], [20, 0], [-20, 0], [0, -20], [0, 40], [40, 0], [-40, 0], [0, -40], [20, 20], [-20, 20], [20, -20], [-20, -20]]
if (center) {
  for (const [dx, dy] of offsets) {
    const point = { x: center.x + dx, y: center.y + dy }
    const picks = map.tileset.pick(point, { limit: 6, tilesetId: id })
    if (picks.length > 0) {
      hit = picks[0]
      screen = point
      break
    }
  }
}
if (hit) {
  log('pick @' + screen.x + ',' + screen.y + ' → tilesetId=' + hit.tilesetId + '，featureId=' + hit.featureId)
  log('properties=' + JSON.stringify(hit.properties))
} else {
  log('包围球中心附近未命中 3D Tiles 内容要素，请调整 tilesetUrl 与示例视角')
}`),
  },
]

const dataSourceLoader = (action: string) => withStage(`const id = 'atlas-geojson'
const ready = waitEvent('dataSource:ready', (event) => event.id === id, 15000)
map.dataSource.add({
  id,
  type: 'geojson',
  data: ${GEO_DATA},
  layerId: map.layer.getMain(),
  meta: { atlas: true },
  options: { strokeWidth: 5, markerSize: 22, clampToGround: false },
})
await ready
${action}
`, 5600, -52)

export const DATASOURCE_METHODS: MethodSeed[] = [
  {
    id: 'map.dataSource.add',
    signature: 'map.dataSource.add(options): string',
    title: '加载数据源',
    summary: '以内联 GeoJSON 覆盖 geojson / data / options / meta 等创建参数，并等待 ready。',
    description:
      '示例通过 add 加载内联 FeatureCollection（包含 Polygon、LineString、两个 Point），options 给出 strokeWidth、markerSize、clampToGround，等待 dataSource:ready 后用 listFeatures 读取 4 个要素。',
    returns: 'string — 数据源注册对象 id，可用于查询要素、更新与删除。',
    params: [
      param('options', 'DataSourceAddOptions', '数据源创建配置。', true),
      param('options.type', "'geojson' | 'czml' | 'kml'", '数据格式。', true),
      param('options.data', 'unknown', '内联数据；与 url 二选一。示例使用内联 GeoJSON。'),
      param('options.url', 'string', '远程数据地址；与 data 二选一。'),
      param('options.id', 'string', '数据源对象 id。', false, '自动生成'),
      param('options.layerId', 'string', '绑定图层 id。', false, '主图层'),
      param('options.selfVisible', 'boolean', '对象自身显隐。', false, 'true'),
      param('options.meta', 'JsonValue', '可序列化的元数据。'),
      param('options.options', 'Record<string, unknown>', '透传给 Cesium GeoJsonDataSource.load 的选项，如 strokeWidth、markerSize、clampToGround。'),
    ],
    scenarios: ['内联 GeoJSON', 'await dataSource:ready', 'LoadOptions 透传', 'listFeatures 读回 4 个要素'],
    code: dataSourceLoader(`const features = map.dataSource.listFeatures(id)
log('ready → ' + id + '，features=' + features.length + '：' + features.map((item) => item.name).join(' / '))
caption('atlas-datasource-add-tag', '数据源加载完成：' + features.length + ' 个要素', 0, -0.019, '#d5f8ff')`),
  },
  {
    id: 'map.dataSource.listFeatures',
    signature: 'map.dataSource.listFeatures(sourceId): DataSourceFeatureInfo[]',
    title: '列出数据源要素',
    summary: '列出 GeoJSON 加载出的要素，读取 name、type 与 featureIndex。',
    description:
      'listFeatures(sourceId) 返回数据源已加载的要素描述；每个要素有 id、name、type="dataSource:feature"、featureIndex 与几何信息。示例输出每个要素名称与 featureIndex，并演示 getFeature 查询单个要素。',
    returns: 'DataSourceFeatureInfo[] — 尚未加载或无要素时返回空数组。',
    params: [param('sourceId', 'string', 'add 返回的数据源对象 id。', true)],
    scenarios: ['列出全部要素', '读取 name 与 featureIndex', 'getFeature 查单个要素', '不存在 source 返回 []'],
    code: dataSourceLoader(`const features = map.dataSource.listFeatures(id)
log('features=' + features.length + '：' + features.map((item) => item.name + '#' + item.featureIndex).join(' / '))
log('getFeature 第一条 → ' + map.dataSource.getFeature(id, features[0].id).name)
log('不存在的 source → ' + map.dataSource.listFeatures('atlas-missing-source'))`),
  },
  {
    id: 'map.dataSource.updateFeature',
    signature: 'map.dataSource.updateFeature(sourceId, featureId, patch): boolean',
    title: '更新数据源要素',
    summary: '只更新一个要素的 name 与 selfVisible，随后读回新值与其他要素对比。',
    description:
      'updateFeature 只接受 selfVisible 与 name 两个字段，返回布尔值。示例把 atlas-star-a 改名为“已重命名”，并隐藏 atlas-line；其他要素不受影响。',
    returns: 'boolean — 找到并更新为 true，否则 false。',
    params: [
      param('sourceId', 'string', '数据源对象 id。', true),
      param('featureId', 'string', '要素 id（listFeatures 返回的 id）。', true),
      param('patch', 'DataSourceFeatureUpdateOptions', '要修改的字段。', true),
      param('patch.name', 'string', '新的要素显示名。'),
      param('patch.selfVisible', 'boolean', '显示的开关。'),
    ],
    scenarios: ['重命名单个要素', '隐藏单个要素', '只接受 name / selfVisible', '读回与兄弟要素隔离'],
    code: dataSourceLoader(`const features = map.dataSource.listFeatures(id)
const star = features.find((item) => item.name === 'atlas-star-a')
const line = features.find((item) => item.name === 'atlas-line')
log('更新前 star=' + star.name)
log('update name → ' + map.dataSource.updateFeature(id, star.id, { name: '已重命名 · atlas-star-a' }))
log('update selfVisible → ' + map.dataSource.updateFeature(id, line.id, { selfVisible: false }))
log('读回 star=' + map.dataSource.getFeature(id, star.id).name + '，line.selfVisible=' + map.dataSource.getFeature(id, line.id).selfVisible)`),
  },
  {
    id: 'map.dataSource.setFeatureVisible',
    signature: 'map.dataSource.setFeatureVisible(sourceId, featureId, visible): boolean',
    title: '切换要素显隐',
    summary: '用语义化便捷入口隐藏与重新显示单个要素，并读回 selfVisible。',
    description:
      'setFeatureVisible(sourceId, featureId, visible) 是 updateFeature({ selfVisible }) 的便捷封装。示例对同一个点要素先隐藏再显示，输出两次读回的 selfVisible，其他要素保持默认。',
    returns: 'boolean — 找到并更新为 true，否则 false。',
    params: [
      param('sourceId', 'string', '数据源 id。', true),
      param('featureId', 'string', '要素 id。', true),
      param('visible', 'boolean', 'true 显示、false 隐藏。', true),
    ],
    scenarios: ['隐藏一个点要素', '重新显示', '读回 selfVisible', '其他要素不受影响'],
    code: dataSourceLoader(`const features = map.dataSource.listFeatures(id)
const target = features.find((item) => item.name === 'atlas-star-b')
log('隐藏 → ' + map.dataSource.setFeatureVisible(id, target.id, false) + '，selfVisible=' + map.dataSource.getFeature(id, target.id).selfVisible)
log('显示 → ' + map.dataSource.setFeatureVisible(id, target.id, true) + '，selfVisible=' + map.dataSource.getFeature(id, target.id).selfVisible)
log('其他要素仍为 ' + map.dataSource.getFeature(id, features.find((item) => item.name === 'atlas-star-a').id).selfVisible)`),
  },
  {
    id: 'map.dataSource.removeFeature',
    signature: 'map.dataSource.removeFeature(sourceId, featureId): boolean',
    title: '移除数据源要素',
    summary: '从业务视图移除一个要素，确认列表数量减少，而数据源对象仍然保留。',
    description:
      'removeFeature 在业务视图隐藏该要素并保留稳定的 featureIndex，后续数据源重载后可重新出现。示例删除 atlas-star-b，打印剩余列表数量与返回值；数据源本身仍存在并可查询。',
    returns: 'boolean — 要素找到并移除为 true，否则 false。',
    params: [
      param('sourceId', 'string', '数据源 id。', true),
      param('featureId', 'string', '要移除的要素 id。', true),
    ],
    scenarios: ['移除一个要素', 'listFeatures 数量减一', '数据源对象仍存在', '重复移除返回 false'],
    code: dataSourceLoader(`const target = map.dataSource.listFeatures(id).find((item) => item.name === 'atlas-star-b')
log('移除前数量=' + map.dataSource.listFeatures(id).length)
log('第一次 remove=' + map.dataSource.removeFeature(id, target.id))
log('移除后数量=' + map.dataSource.listFeatures(id).length + '，再次 remove=' + map.dataSource.removeFeature(id, target.id))
log('数据源仍存在：' + Boolean(map.dataSource.get(id)))`),
  },
  {
    id: 'map.dataSource.update',
    signature: 'map.dataSource.update(id, patch): void',
    title: '更新数据源',
    summary: '更新数据源 meta，展示 url 与 data 不能同时提供的约束。',
    description:
      'dataSource.update(id, patch) 支持 meta、options 与 data / url。示例先仅更新 meta（不触发重载），读回验证；下方注释给出换数据时应使用的 data 字段，并强调 url 与 data 互斥。',
    returns: 'void。url 与 data 同时传入会抛错；更新 data / url 会后台重新加载。',
    params: [
      param('id', 'string', '数据源 id。', true),
      param('patch', 'DataSourceUpdateOptions', '更新补丁。', true),
      param('patch.meta', 'JsonValue', '新的业务元数据。'),
      param('patch.data', 'unknown', '新的内联数据；与 url 互斥。'),
      param('patch.url', 'string', '新的远程地址；与 data 互斥。'),
      param('patch.options', 'Record<string, unknown>', '新的加载选项。'),
    ],
    scenarios: ['仅更新 meta', '不触发重载', '读回新 meta', 'url / data 互斥约束'],
    code: dataSourceLoader(`map.dataSource.update(id, { meta: { revision: 2, theme: 'cyber' } })
const info = map.dataSource.get(id)
log('update 后 meta=' + JSON.stringify(info.meta) + '，type=' + info.type)
log('要素仍为 ' + map.dataSource.listFeatures(id).length + ' 个')`),
  },
]
