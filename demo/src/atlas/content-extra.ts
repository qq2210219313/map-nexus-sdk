import { CAPTION_HELPER, STAGE_FLOOR, param, withStage } from './core'
import { ENTITY_ADD_METHODS } from './entity'
import { POINT_METHODS } from './point'
import type { MethodSeed } from './types'
import { DEMO_CONFIG, jsString } from '../map-config'

function seed(id: string, title: string, summary: string, description: string, returns: string, params: MethodSeed['params'], scenarios: string[], code: string): MethodSeed {
  return { id, title, summary, description, returns, params, scenarios, code, signature: '' }
}

const primitive = (
  name: string,
  title: string,
  summary: string,
  description: string,
  params: MethodSeed['params'],
  scenarios: string[],
  body: string,
  camera = 5200,
): MethodSeed => {
  const item = seed(`map.primitive.${name}`, title, summary, description, 'string — 新图元的唯一 id，与 entity 共用 id 空间。', params, scenarios, withStage(body, camera, -48))
  item.signature = `map.primitive.${name}(options): string`
  return item
}

const entityAddParams = (key: string): MethodSeed['params'] =>
  ENTITY_ADD_METHODS.find((item) => item.id === `map.entity.${key}.add`)?.params ??
  POINT_METHODS.find((item) => item.id === `map.entity.${key}.add`)?.params ??
  []

/**
 * Primitive 管线只读取 Style 字段的一个子集，部分组合还会被运行时拒绝。
 * 这里按 primitiveDefinitions 的 builder 精确裁剪，避免把 entity 才支持的能力误标成可用。
 */
const primitiveAddParams = (key: string, allowedStyleFields: string[]): MethodSeed['params'] =>
  entityAddParams(key).filter(
    (item) =>
      !item.name.startsWith('options.style.') ||
      allowedStyleFields.includes(item.name.slice('options.style.'.length)),
  )

const TILESET_ADD_PARAMS = [
  param('options', 'TilesetAddOptions', '3D Tiles 的加载配置。', true),
  param('options.url', 'string', 'tileset.json 的 URL；示例使用项目内置离线资源。', true),
  param('options.id', 'string', '对象唯一 id；省略时由 SDK 生成。', false, '自动生成'),
  param('options.layerId', 'string', '绑定图层 id；省略进入主图层。', false, '主图层'),
  param('options.selfVisible', 'boolean', '对象自身显隐。', false, 'true'),
  param('options.meta', 'JsonValue', '可序列化的业务元数据。', false, 'undefined'),
  param('options.tilesetOptions', 'Record<string, unknown>', '原样透传给 Cesium3DTileset.fromUrl 的构造选项。', false, '{}'),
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

export const PRIMITIVE_METHODS: MethodSeed[] = [
  primitive(
    'point',
    '创建 Primitive 点',
    '用 Primitive 点集合绘制像素发光点，覆盖该管线实际支持的 5 个样式字段。',
    'primitive.point 的创建选项与 entity.point 同形，但 Primitive 管线只消费 pixelSize / color / outlineColor / outlineWidth / disableDepthTestDistance；heightReference、scaleByDistance、distanceDisplayCondition 属于 Entity 点管线，不会在 primitive:point 上生效，因此此表不把它们标成可用参数。',
    primitiveAddParams('point', ['pixelSize', 'color', 'outlineColor', 'outlineWidth', 'disableDepthTestDistance']),
    ['Primitive 点支持的 5 个样式字段', 'primitive:point 类型', '绑定图层', '点阵视觉'],
    `for (let i = 0; i < 18; i += 1) {
  const a = (Math.PI * 2 * i) / 18
  map.primitive.point({
    id: 'atlas-primitive-point-' + i,
    position: at(Math.cos(a) * 0.014, Math.sin(a) * 0.014 * 0.9, 60 + (i % 3) * 50),
    style: { pixelSize: 12 + (i % 3) * 5, color: i % 2 ? '#5ee8ff' : '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2, disableDepthTestDistance: 50000000 },
  })
}
map.primitive.point({ id: 'atlas-primitive-point-core', position: at(0, 0, 80), style: { pixelSize: 34, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 3 } })
log('primitive 点数量=' + map.primitive.listByLayer(map.layer.getMain()).filter((item) => item.type === 'primitive:point').length)
caption('atlas-primitive-point-tag', 'primitive.point / PointStyle × 18', 0, -0.017, '#d9eaff')`,
  ),
  primitive(
    'box',
    '创建 Primitive 盒体',
    '用 Primitive 管线创建发光盒体，保留尺寸、描边与旋转。',
    'primitive.box 接收 BoxCreateOptions 的 dimensions / color / outline / outlineColor / outlineWidth / orientation 子集，对象 type 为 primitive:box。示例创建两个不同姿态的盒子作为对照。',
    primitiveAddParams('box', ['dimensions', 'color', 'outline', 'outlineColor', 'outlineWidth', 'orientation']),
    ['尺寸与描边', '旋转姿态', 'primitive:box 类型', '与 entity 盒体同配置'],
    `map.primitive.box({ id: 'atlas-primitive-box-a', position: at(-0.011, 0, 150), style: { dimensions: { length: 480, width: 380, height: 260 }, color: '#347affbb', outline: true, outlineColor: '#dbfbff', outlineWidth: 3, orientation: { heading: 24, pitch: 0, roll: 0 } } })
map.primitive.box({ id: 'atlas-primitive-box-b', position: at(0.011, 0, 110), style: { dimensions: { length: 320, width: 260, height: 200 }, color: '#b176ffbb', outline: true, outlineColor: '#f4eeff', outlineWidth: 2, orientation: { heading: -18, pitch: 0, roll: 12 } } })
map.primitive.point({ id: 'atlas-primitive-box-apex', position: at(0, 0, 390), style: { pixelSize: 28, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
caption('atlas-primitive-box-tag', 'primitive.box / dimensions + orientation', 0, -0.017, '#d9eaff')`,
  ),
  primitive(
    'cylinder',
    '创建 Primitive 圆柱',
    '通过 Primitive 管线创建圆锥与圆柱，展示两个半径和长度的组合。',
    'primitive.cylinder 接收 CylinderCreateOptions 的 length / topRadius / bottomRadius / color / outline / outlineColor / outlineWidth / orientation 子集，使用 primitive:cylinder 类型。示例同时创建上窄下宽和等径圆柱。',
    primitiveAddParams('cylinder', ['length', 'topRadius', 'bottomRadius', 'color', 'outline', 'outlineColor', 'outlineWidth', 'orientation']),
    ['上窄下宽', '等径圆柱', 'outline / outlineWidth', 'orientation 姿态'],
    `map.primitive.cylinder({ id: 'atlas-primitive-cylinder-a', position: at(-0.010, 0, 190), style: { length: 380, topRadius: 28, bottomRadius: 110, color: '#42baffbb', outline: true, outlineColor: '#dbfbff', outlineWidth: 3 } })
map.primitive.cylinder({ id: 'atlas-primitive-cylinder-b', position: at(0.010, 0, 160), style: { length: 320, topRadius: 72, bottomRadius: 72, color: '#c17bffbb', outline: true, outlineColor: '#f4ebff', outlineWidth: 2 } })
caption('atlas-primitive-cylinder-tag', 'primitive.cylinder / topRadius · bottomRadius · length', 0, -0.017, '#e4dcff')`,
  ),
  primitive(
    'polygon',
    '创建 Primitive 多边形',
    '用 Primitive 管线绘制有厚度的五边形能量场，覆盖该管线实际读取的 8 个 PolygonStyle 字段。',
    'primitive.polygon 接收 PolygonCreateOptions 的 fill / fillColor / outline / outlineColor / outlineWidth / height / extrudedHeight / perPositionHeight 子集，对象 type 为 primitive:polygon。heightReference 在本管线中仅接受 none 或贴地分支，因此示例不把它当作通用入参展示。',
    primitiveAddParams('polygon', ['fill', 'fillColor', 'outline', 'outlineColor', 'outlineWidth', 'height', 'extrudedHeight', 'perPositionHeight']),
    ['Primitive 多边形支持的 8 个样式字段', '拉伸多边形', 'primitive:polygon 类型', '逐顶点高度开关'],
    `const positions = [at(-0.017, -0.011), at(0.017, -0.011), at(0.022, 0.003), at(0.007, 0.016), at(-0.013, 0.012)]
map.primitive.polygon({ id: 'atlas-primitive-polygon', positions, style: { fill: true, fillColor: '#6f66ff66', outline: true, outlineColor: '#e4e0ff', outlineWidth: 4, height: 15, extrudedHeight: 220, perPositionHeight: false } })
map.primitive.polyline({ id: 'atlas-primitive-polygon-top', positions: positions.map((item) => [item[0], item[1], 223]), style: { width: 6, color: '#ffcf70' } })
caption('atlas-primitive-polygon-tag', 'primitive.polygon / extrudedHeight 220', 0, -0.018, '#e4dcff')`,
  ),
  primitive(
    'polyline',
    '创建 Primitive 线',
    '用 Primitive 管线绘制四折轨迹，覆盖宽度、颜色、贴地开关与距离显示。',
    'primitive.polyline 接收 PolylineCreateOptions 的 width / color / clampToGround / distanceDisplayCondition 子集，对象 type 为 primitive:polyline。该管线不支持 depthFailMaterial 与 zIndex，SDK 会明确抛出 TypeError，所以这两个字段不在入参表中。',
    primitiveAddParams('polyline', ['width', 'color', 'clampToGround', 'distanceDisplayCondition']),
    ['Primitive 线支持的 4 个样式字段', '距离显示', 'primitive:polyline 类型', '不支持 depthFailMaterial / zIndex'],
    `map.primitive.polyline({ id: 'atlas-primitive-line', positions: [at(-0.019, -0.011, 100), at(-0.007, 0.010, 260), at(0.006, -0.006, 130), at(0.020, 0.010, 200)], style: { width: 9, color: '#5ee8ff', clampToGround: false, distanceDisplayCondition: { near: 0, far: 30000 } } })
for (let i = 0; i < 4; i += 1) map.primitive.point({ id: 'atlas-primitive-line-node-' + i, position: [at(-0.019, -0.011, 120), at(-0.007, 0.010, 280), at(0.006, -0.006, 150), at(0.020, 0.010, 220)][i], style: { pixelSize: 16, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
caption('atlas-primitive-line-tag', 'primitive.polyline / width 9 · distanceDisplayCondition', 0, -0.017, '#d4f8ff')`,
  ),
  {
    id: 'map.primitive.get',
    signature: 'map.primitive.get(id, type?): EntityInfo | null',
    title: '读取 Primitive',
    summary: '按 id 与 primitive:box 类型读取图元，并验证不存在的 id 返回 null。',
    description:
      'primitive.get 与 entity.get 返回同样的描述模型，但类型守卫只接受 primitive:* 类型。示例创建 primitive.box，再以带类型和不带类型两种方式读取，检查 type、style.dimensions 与 layerId。',
    returns: 'EntityInfo<BoxStyle> | null — 命中时返回克隆，否则 null。',
    params: [
      param('id', 'string', '要查询的图元 id。', true),
      param('type', 'PrimitiveType', '可选的 primitive:* 类型收窄，例如 primitive:box。', false, '不限定类型'),
    ],
    scenarios: ['读取 primitive:box', '类型收窄 style', '返回描述模型', '不存在的 id 返回 null'],
    code: withStage(`const id = map.primitive.box({ id: 'atlas-primitive-get-box', position: at(0, 0, 140), style: { dimensions: { length: 520, width: 380, height: 280 }, color: '#3d91ffbb', outline: true, outlineColor: '#defcff', outlineWidth: 3 } })
const info = map.primitive.get(id, 'primitive:box')
log('type=' + info.type + '，dimensions=' + JSON.stringify(info.style.dimensions))
log('missing → ' + map.primitive.get('atlas-primitive-missing'))
caption('atlas-primitive-get-tag', 'primitive.get → ' + info.type, 0, -0.014, '#d9eaff')`),
  },
  {
    id: 'map.primitive.update',
    signature: 'map.primitive.update(id, patch) / map.primitive.update(id, type, patch)',
    title: '更新图元',
    summary: '同时修改尺寸、位置、颜色与 meta，验证 primitive:box 类型重载和整体替换语义。',
    description:
      '创建 primitive.box 后，通过三参重载 map.primitive.update(id, "primitive:box", patch) 更新 position、完整 style、meta。style 会整体替换，因此新的 dimensions / outline / orientation 一次写全。',
    returns: 'void。更新后可通过 primitive.get 读回。',
    params: [
      param('id', 'string', '图元 id。', true),
      param('patchOrType', 'EntityUpdatePatch | PrimitiveType', '二参时是 patch；三参时是 primitive 类型。', true),
      param('patch', 'EntityUpdatePatch', '更新补丁：style、position、positions、samples、meta。'),
      param('patch.style', 'BoxStyle', '整体替换的样式；传哪个类型就写对应的 style。'),
      param('patch.position', 'PositionInput', '新的坐标。'),
      param('patch.meta', 'JsonValue', '新的业务元数据。'),
    ],
    scenarios: ['二参 patch', '三参 primitive:box 重载', '整体替换 style', '移动 position', '写入 meta'],
    code: withStage(`const id = map.primitive.box({ id: 'atlas-primitive-update', position: at(-0.010, 0, 100), style: { dimensions: { length: 280, width: 280, height: 220 }, color: '#38baff99', outline: true, outlineColor: '#d9fbff', outlineWidth: 2 } })
map.primitive.update(id, 'primitive:box', { position: at(0.006, 0, 190), style: { dimensions: { length: 640, width: 420, height: 360 }, color: '#bb72ffbb', outline: true, outlineColor: '#f4edff', outlineWidth: 4, orientation: { heading: 28, pitch: 0, roll: 0 } }, meta: { revision: 2 } })
const info = map.primitive.get(id, 'primitive:box')
log('更新后 height=' + info.position.height + '，length=' + info.style.dimensions.length + '，meta=' + JSON.stringify(info.meta))
caption('atlas-primitive-update-tag', 'update(primitive:box) → 640 × 420 × 360', 0, -0.016, '#e1dcff')`),
  },
  {
    id: 'map.primitive.remove',
    signature: 'map.primitive.remove(id): void',
    title: '删除图元',
    summary: '删除一个 Primitive 图元而保留同层另一个图元，并用 has / get 验证。',
    description:
      'primitive.remove 与 entity.remove 共用注册表和 id 空间。示例创建两个图元，删除其中一个，检查 has 与 get，并确认同层另一个对象不受影响。',
    returns: 'void。id 不存在时抛错。',
    params: [param('id', 'string', '要删除的图元 id。', true)],
    scenarios: ['删除指定 primitive', 'has 变 false', 'get 返回 null', '同层其他对象保留'],
    code: withStage(`map.primitive.box({ id: 'atlas-primitive-keep', position: at(-0.010, 0, 120), style: { dimensions: { length: 360, width: 360, height: 220 }, color: '#5ee8ffbb', outline: true, outlineColor: '#e3fdff', outlineWidth: 2 } })
map.primitive.cylinder({ id: 'atlas-primitive-drop', position: at(0.010, 0, 150), style: { length: 260, topRadius: 34, bottomRadius: 90, color: '#ff6ec7bb', outline: true, outlineColor: '#fff1fb', outlineWidth: 2 } })
log('remove 前 has=' + map.primitive.get('atlas-primitive-drop').type)
map.primitive.remove('atlas-primitive-drop')
log('remove 后 has=' + map.entity.has('atlas-primitive-drop') + '，get=' + map.primitive.get('atlas-primitive-drop'))
caption('atlas-primitive-remove-tag', 'primitive.remove → 另一个图元保留', 0, -0.015, '#ffc9e9')`),
  },
]

const tilesetLoader = (action: string) => `const id = 'atlas-tileset'
const ready = waitEvent('tileset:ready', (event) => event.id === id, 15000)
map.tileset.add({ id, url: ${jsString(DEMO_CONFIG.tilesetUrl)}, layerId: map.layer.getMain(), selfVisible: true, meta: { atlas: true }, tilesetOptions: { maximumScreenSpaceError: 16 } })
map.camera.setView(targetView(-75.6121, 40.0425, 820, -64))
await ready
await sleep(350)
${action}`

export const TILESET_METHODS: MethodSeed[] = [
  {
    id: 'map.tileset.add',
    signature: 'map.tileset.add(options): string',
    title: '加载 Tileset',
    summary: '用 waitEvent 等本地 3D Tiles 就绪后再读回，覆盖全部创建选项。',
    description:
      `先注册 tileset:ready 的等待，再调用 add 加载 config.js 的 tilesetUrl（当前 ${DEMO_CONFIG.tilesetUrl}）。url、id、layerId、selfVisible、meta、tilesetOptions 都在示例里给出；await 就绪后输出 get 读回的 id 与 type。`,
    returns: 'string — tileset 对象 id，可用于 get / update / remove。',
    params: TILESET_ADD_PARAMS,
    scenarios: ['本地 tileset.json', 'await tileset:ready', '自定义 id / layerId', 'meta 与 tilesetOptions'],
    code: tilesetLoader(`const info = map.tileset.get(id)
log('tileset:ready → ' + info.id + '，type=' + info.type + '，meta=' + JSON.stringify(info.meta))
map.entity.point({ id: 'atlas-tileset-beacon', position: [-75.6121, 40.0425, 280], style: { pixelSize: 22, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2, disableDepthTestDistance: 50000000 } })`),
  },
  {
    id: 'map.tileset.get',
    signature: 'map.tileset.get(id): EntityInfo | null',
    title: '读取 Tileset',
    summary: '加载本地瓦片后读取 Tileset 的描述模型与图层归属。',
    description:
      'tileset.get(id) 返回 Tileset 的 EntityInfo；不存在或不是 tileset 时返回 null。示例加载后读取 style.url、layerId、selfVisible 与 meta。',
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
    title: '更新 Tileset',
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
    ],
    scenarios: ['更新 meta', '更新 tilesetOptions', '保留 url', 'get 读回验证'],
    code: tilesetLoader(`map.tileset.update(id, { meta: { revision: 2 }, tilesetOptions: { maximumScreenSpaceError: 8 } })
const info = map.tileset.get(id)
log('update 后 meta=' + JSON.stringify(info.meta) + '，url 仍=' + info.style.url)`),
  },
  {
    id: 'map.tileset.remove',
    signature: 'map.tileset.remove(id): void',
    title: '移除 Tileset',
    summary: '移除已加载的 tileset 并验证 get / has，之后仍可重新 add。',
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
]

const dataSourceLoader = (action: string) => `${STAGE_FLOOR}

${CAPTION_HELPER}

const id = 'atlas-geojson'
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
map.camera.setView(targetView(ORIGIN.lng, ORIGIN.lat, 5600, -52))`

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
caption('atlas-datasource-add-tag', 'dataSource.add → ' + features.length + ' features', 0, -0.019, '#d5f8ff')`),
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
