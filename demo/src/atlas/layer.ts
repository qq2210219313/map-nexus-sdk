import { param, withStage } from './core'
import type { MethodSeed } from './types'

const ADD_PARAMS = [
  param('options', 'LayerAddOptions', '图层配置对象；整个参数可省略。', false, '{}'),
  param('options.id', 'string', '图层唯一 id；省略时 SDK 自动生成 layer-*。', false, '自动生成'),
  param('options.name', 'string', '图层显示名。', false, '`图层 ${order + 1}`'),
  param('options.description', 'string', '图层说明文本。', false, "''"),
  param('options.visible', 'boolean', '创建后的显隐，独立于图层内的对象。', false, 'true'),
  param('options.meta', 'JsonValue', '任意可 JSON 序列化的图层元数据。', false, '{}'),
]

function layer(seed: Omit<MethodSeed, 'signature' | 'returns' | 'params' | 'scenarios' | 'code'> & {
  returns: string; params: MethodSeed['params']; scenarios: MethodSeed['scenarios']; body: string; camera?: [number, number]
}): MethodSeed {
  const [h, p] = seed.camera ?? [5400, -49]
  const args = seed.params
    .filter((item) => !item.name.includes('.'))
    .map((item) => `${item.name}${item.required ? '' : '?'}`)
    .join(', ')
  return {
    id: `map.layer.${seed.id}`,
    signature: `map.layer.${seed.id}(${args}): ${seed.returns}`,
    title: seed.title,
    summary: seed.summary,
    description: seed.description,
    params: seed.params,
    scenarios: seed.scenarios,
    returns: seed.returns,
    code: withStage(seed.body, h, p),
  }
}

export const LAYER_METHODS: MethodSeed[] = [
  layer({
    id: 'add',
    title: '新建图层',
    summary: '覆盖默认图层、显式 id / name / description、隐藏创建与 meta 四组场景。',
    description:
      'LayerManager.add 只有 options 一个入参，且可以完全不传。示例创建 4 个图层：默认参数、显式全字段、visible:false、附带 meta；再向其中一个图层绑定点、线，验证 id 返回值和图层归属。',
    returns: 'string — 新图层的 id。主图层不变，需要切换请调用 setMain。',
    params: ADD_PARAMS,
    scenarios: ['完全不传参数', '显式 id / name / description', 'visible:false 隐藏创建', 'meta 元数据', '向新图层绑定对象'],
    body: `const autoId = map.layer.add()
const fullId = map.layer.add({
  id: 'atlas-layer-full',
  name: '霓虹试验场',
  description: '显式传入 LayerAddOptions 全部字段',
  visible: true,
  meta: { theme: 'cyber', order: 2 },
})
const hiddenId = map.layer.add({ id: 'atlas-layer-hidden', name: '初始隐藏', visible: false })
const extraId = map.layer.add({ id: 'atlas-layer-extra', name: '对象归属验证', meta: { owner: 'atlas' } })

map.entity.point({ id: 'atlas-layer-point', layerId: fullId, position: at(-0.010, 0, 90), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 2 } })
map.entity.polyline({ id: 'atlas-layer-line', layerId: fullId, positions: [at(-0.004, -0.008, 60), at(0.007, 0, 140), at(0.016, 0.008, 80)], style: { width: 8, color: '#ffcf70' } })
map.entity.point({ id: 'atlas-layer-extra-point', layerId: extraId, position: at(0.010, -0.008, 70), style: { pixelSize: 26, color: '#a78bfa', outlineColor: '#ffffff', outlineWidth: 2 } })

log('自动 id=' + autoId + '；显式 id=' + fullId + '；隐藏层=' + hiddenId)
log('全部图层：' + map.layer.list().map((item) => item.name + '(' + item.visible + ')').join(' / '))
log('full 层元数据=' + JSON.stringify(map.layer.getMeta(fullId)))`,
  }),
  layer({
    id: 'get',
    title: '读取图层',
    summary: '用 id 查询图层快照，并验证不存在的 id 返回 null。',
    description:
      'get(layerId) 返回 LayerRecord 的克隆：id、name、description、visible、meta、order。示例先创建带完整字段的图层，再读取并与原值比对；最后查询不存在的 id 得到 null。',
    returns: 'LayerInfo | null — 命中时返回克隆后的图层记录，否则返回 null。',
    params: [param('layerId', 'string', '要查询的图层 id。', true)],
    scenarios: ['读取完整图层记录', '检查 visible / meta / order', '不存在的 id 返回 null'],
    body: `const id = map.layer.add({
  id: 'atlas-layer-info',
  name: '可观测图层',
  description: 'get 返回一条图层记录',
  visible: true,
  meta: { tags: ['atlas', 'layer'], active: true },
})
const info = map.layer.get(id)
log('get → id=' + info.id + '，name=' + info.name + '，visible=' + info.visible)
log('description=' + info.description + '，meta=' + JSON.stringify(info.meta))
log('不存在的图层 → ' + map.layer.get('atlas-missing-layer'))
caption('atlas-layer-get-tag', 'get("' + id + '") → ' + info.name, 0, -0.012, '#d5f8ff')`,
  }),
  layer({
    id: 'list',
    title: '列出全部图层',
    summary: '创建多个图层后读取排序后的完整列表，并区分 list 与 get 的返回值形状。',
    description:
      'list 不接受参数，返回所有图层按 order 升序克隆出的数组。示例同时建立 3 个附加图层、打印每个图层的 id / name / order，并读取当前主图层 id 验证主图层也在列表中。',
    returns: 'LayerInfo[] — 按 order 升序排列的图层记录数组。',
    params: [],
    scenarios: ['无参调用', '按 order 升序', '读取所有图层字段', '包含主图层'],
    body: `map.layer.add({ id: 'atlas-list-a', name: '图层 A', meta: { index: 1 } })
map.layer.add({ id: 'atlas-list-b', name: '图层 B', meta: { index: 2 } })
map.layer.add({ id: 'atlas-list-c', name: '图层 C', visible: false })
const rows = map.layer.list()
log('共 ' + rows.length + ' 层：' + rows.map((item) => item.id + ' / ' + item.name + ' / order=' + item.order).join('；'))
log('主图层在列表中：' + rows.some((item) => item.id === map.layer.getMain()))
caption('atlas-layer-list-tag', 'list() → ' + rows.length + ' layers', 0, -0.012, '#d5f8ff')`,
  }),
  layer({
    id: 'getMain',
    title: '读取主图层',
    summary: '读取未指定 layerId 时对象的默认归属，并展示其与 list 的对应关系。',
    description:
      'getMain 无入参，返回当前主图层 id。示例读取主图层 id，然后创建一个不传 layerId 的点，再对比点的 layerId 与 getMain 的结果，验证默认归属规则。',
    returns: 'string — 当前主图层 id；至少存在一个图层。',
    params: [],
    scenarios: ['无参调用', '默认对象归属', '主图层存在于 list'],
    body: `const main = map.layer.getMain()
const id = map.entity.point({ id: 'atlas-main-point', position: at(0, 0, 90), style: { pixelSize: 26, color: '#5ee8ff', outlineColor: '#ffffff' } })
log('主图层=' + main + '，未传 layerId 的点归属=' + map.entity.get(id).layerId)
log('两者相等：' + (main === map.entity.get(id).layerId))
caption('atlas-layer-main-tag', 'getMain() → ' + main, 0, -0.012, '#d5f8ff')`,
  }),
  layer({
    id: 'setMain',
    title: '切换主图层',
    summary: '把新建图层设为主图层，验证之后不指定 layerId 的点进入新主图层。',
    description:
      'setMain(layerId) 把目标图层设为默认归属层并发出 layer:mainChange。示例创建新图层、切换为主图层，再新建点并检查它的 layerId。主图层可以切换多次；reset 后恢复示例初始状态。',
    returns: 'void。layerId 不存在时会抛错。',
    params: [param('layerId', 'string', '要设为当前主图层的图层 id。', true)],
    scenarios: ['切换主图层', '之后的对象默认落到新主图层', '再次读取 getMain 验证', '主图层 id 可传入建对象'],
    body: `const before = map.layer.getMain()
const next = map.layer.add({ id: 'atlas-main-next', name: '新的主图层' })
map.layer.setMain(next)
map.entity.point({ id: 'atlas-main-next-point', position: at(0, 0, 90), style: { pixelSize: 28, color: '#ffcf70', outlineColor: '#ffffff', outlineWidth: 2 } })
log('主图层：' + before + ' → ' + map.layer.getMain())
log('新点的 layerId=' + map.entity.get('atlas-main-next-point').layerId)
caption('atlas-layer-setmain-tag', 'setMain → ' + next, 0, -0.012, '#ffe2a6')`,
  }),
  layer({
    id: 'getEntities',
    title: '读取图层内的对象',
    summary: '读取指定图层内全部对象，观察对象类型、id 与图层隔离。',
    description:
      'getEntities(layerId) 是 listByLayer 在 LayerManager 上的入口。示例在一条图层中创建点、线、面，另一条图层中创建一个点；读取后打印对象数量与类型，验证不会混入别层对象。',
    returns: 'EntityInfo[] — 指定图层内所有对象的克隆数组；图层不存在时抛错。',
    params: [param('layerId', 'string', '要读取其对象的图层 id。', true)],
    scenarios: ['读取点 / 线 / 面混合列表', '获取对象 type 与 id', '图层间互相隔离', '无对象图层返回 []'],
    body: `const a = map.layer.add({ id: 'atlas-entities-a', name: '对象图层 A' })
const b = map.layer.add({ id: 'atlas-entities-b', name: '空图层 B' })
map.entity.point({ id: 'atlas-in-a-point', layerId: a, position: at(-0.012, 0, 70), style: { pixelSize: 22, color: '#5ee8ff' } })
map.entity.polyline({ id: 'atlas-in-a-line', layerId: a, positions: [at(-0.004, -0.008), at(0.005, 0.008), at(0.011, 0)], style: { width: 6, color: '#ffcf70' } })
map.entity.polygon({ id: 'atlas-in-a-polygon', layerId: a, positions: [at(0.014, -0.009), at(0.023, -0.009), at(0.019, 0.004)], style: { fill: true, fillColor: '#a78bfa66', outline: true, outlineColor: '#e3d9ff' } })
const items = map.layer.getEntities(a)
log('A 层 ' + items.length + ' 个：' + items.map((item) => item.id + '(' + item.type + ')').join(' / '))
log('B 层 ' + map.layer.getEntities(b).length + ' 个；主层 ' + map.layer.getEntities(map.layer.getMain()).length + ' 个')`,
  }),
  layer({
    id: 'remove',
    title: '删除图层',
    summary: '删除附加图层时一并清理其中对象，同时保留主图层。',
    description:
      'remove(layerId) 只能删除非主图层：会先移除绑定到该层的对象，再删除图层并发出 layer:remove。示例新建图层并绑定对象，记录删除前后数量；主图层不可直接删除，需要先用 setMain 切换。',
    returns: 'void。删除主图层或最后图层会抛错。',
    params: [param('layerId', 'string', '要删除的图层 id；不能是当前主图层。', true)],
    scenarios: ['删除附加图层', '子对象一并清理', 'list 数量减一', '保留主图层与主层对象'],
    body: `map.entity.point({ id: 'atlas-remove-layer-keep', position: at(-0.010, 0, 80), style: { pixelSize: 24, color: '#5ee8ff' } })
const drop = map.layer.add({ id: 'atlas-remove-layer', name: '待删除图层' })
map.entity.point({ id: 'atlas-remove-layer-child', layerId: drop, position: at(0.010, 0, 80), style: { pixelSize: 24, color: '#ff6ec7' } })
log('删除前：layers=' + map.layer.list().length + '，child has=' + map.entity.has('atlas-remove-layer-child'))
map.layer.remove(drop)
log('删除后：layers=' + map.layer.list().length + '，child has=' + map.entity.has('atlas-remove-layer-child') + '，主层对象=' + map.layer.getEntities(map.layer.getMain()).length)
caption('atlas-layer-remove-tag', 'remove(layer) → 子对象同步清理', 0, -0.012, '#ffc9e9')`,
  }),
  layer({
    id: 'clear',
    title: '清空图层',
    summary: '清空附加图层的全部对象，但保留图层本身及其元数据。',
    description:
      'clear(layerId) 删除该层里所有对象，图层记录与 id 仍保留。示例打开两个图层，仅清空其中一个，随后验证层列表未变、目标层对象数为 0、另一层对象原样保留。',
    returns: 'void。图层必须存在；主图层也可以清空，但不会删除图层。',
    params: [param('layerId', 'string', '要清空内容的图层 id。', true)],
    scenarios: ['清空附加图层', '图层本身保留', '同层对象全部移除', '其他图层不受影响'],
    body: `const main = map.layer.getMain()
const target = map.layer.add({ id: 'atlas-clear-target', name: '可清空图层', meta: { keep: true } })
map.entity.point({ id: 'atlas-clear-keep', position: at(-0.010, 0, 80), style: { pixelSize: 24, color: '#5ee8ff' } })
for (let i = 0; i < 3; i += 1) map.entity.point({ id: 'atlas-clear-child-' + i, layerId: target, position: at(i * 0.009, 0, 70), style: { pixelSize: 24, color: '#ffcf70' } })
log('清空前 target 对象数=' + map.layer.getEntities(target).length)
map.layer.clear(target)
log('清空后 target 对象数=' + map.layer.getEntities(target).length + '，图层还在=' + Boolean(map.layer.get(target)) + '，主层对象数=' + map.layer.getEntities(main).length)`,
  }),
  layer({
    id: 'setVisible',
    title: '切换图层显隐',
    summary: '隐藏整层点阵而不删对象，再重新显示；visible 与对象 selfVisible 互相独立。',
    description:
      'setVisible(layerId, visible) 同步图层的 visible、CustomDataSource.show 与层内对象展示。示例创建一层 3 个点，隐藏后再显示，逐步打印图层和对象状态。hide / show 是这次布尔操作的快捷别名。',
    returns: 'void。visible 必须为布尔值；设置相同值时是幂等的。',
    params: [
      param('layerId', 'string', '要切换显隐的图层 id。', true),
      param('visible', 'boolean', 'true 显示、false 隐藏。', true),
    ],
    scenarios: ['整层隐藏', '对象仍然保留', '重新显示', '默认主图层不受影响'],
    body: `const layerId = map.layer.add({ id: 'atlas-visible-layer', name: '可隐藏图层' })
for (let i = 0; i < 3; i += 1) map.entity.point({ id: 'atlas-layer-visible-' + i, layerId, position: at((i - 1) * 0.010, 0, 70), style: { pixelSize: 26, color: ['#5ee8ff', '#a78bfa', '#ffcf70'][i] } })
log('隐藏前 visible=' + map.layer.get(layerId).visible)
map.layer.setVisible(layerId, false)
log('setVisible(false) → visible=' + map.layer.get(layerId).visible + '，对象仍为 ' + map.layer.getEntities(layerId).length + ' 个')
map.layer.setVisible(layerId, true)
log('setVisible(true) → visible=' + map.layer.get(layerId).visible)
caption('atlas-layer-visible-tag', 'setVisible(false → true) · 对象数量不变', 0, -0.013, '#ffe2a6')`,
  }),
  layer({
    id: 'rename',
    title: '重命名图层',
    summary: '更新 name，并演示可选的 description 参数与省略 description 时的保留行为。',
    description:
      'rename(layerId, name, description?) 修改图层显示名；description 省略时保留旧说明，传入新字符串时一起更新。示例创建带说明的图层，先只改 name，再同时改 name 与 description，逐步读取验证。',
    returns: 'void。name 必须是非空字符串。',
    params: [
      param('layerId', 'string', '要重命名的图层 id。', true),
      param('name', 'string', '新的图层名称，不能为空。', true),
      param('description', 'string', '可选的新说明；省略时不改动原说明。'),
    ],
    scenarios: ['只改 name', '省略 description 保留旧值', '同时更新 name 与 description', '读取 get 验证'],
    body: `const id = map.layer.add({ id: 'atlas-rename-layer', name: '原始图层名', description: '原始说明' })
map.layer.rename(id, '第一次改名')
let info = map.layer.get(id)
log('只改 name：' + info.name + ' / ' + info.description)
map.layer.rename(id, '霓虹命名空间', '同时更新说明，可见于 get 返回值')
info = map.layer.get(id)
log('同时改两项：' + info.name + ' / ' + info.description)
caption('atlas-layer-rename-tag', 'rename → ' + info.name, 0, -0.012, '#d5f8ff')`,
  }),
  layer({
    id: 'setClustering',
    title: '设置点聚合',
    summary: '打开 42 点弹簧式阵列的聚合，一次覆盖 ClusterOptions 的 7 个字段。',
    description:
      'setClustering(layerId, options) 增量合并聚合配置并立即反映到 Cesium。示例创建一层 42 个同心点阵，同时写出 enabled、pixelRange、minimumClusterSize、clusterBillboards、clusterLabels、clusterPoints、show 全部字段，再用 getClustering 读回。',
    returns: 'void。聚合结果只在对象数量与相机距离满足条件时出现。',
    params: [
      param('layerId', 'string', '要设置聚合的图层 id。', true),
      param('options', 'ClusterOptions', '聚合配置；省略字段沿用该图层当前值。', true),
      param('options.enabled', 'boolean', '是否开启聚合。', false, 'false'),
      param('options.pixelRange', 'number', '聚合像素范围，值越大越容易归为一组。', false, '20'),
      param('options.minimumClusterSize', 'number', '触发聚合的最少对象数，必须 >= 2。', false, '2'),
      param('options.clusterBillboards', 'boolean', '是否把 billboard 纳入聚合。', false, 'true'),
      param('options.clusterLabels', 'boolean', '是否把 label 纳入聚合。', false, 'true'),
      param('options.clusterPoints', 'boolean', '是否把 point 纳入聚合。', false, 'true'),
      param('options.show', 'boolean', '是否显示聚合结果。', false, 'true'),
    ],
    scenarios: ['enabled 开关', 'pixelRange 影响聚合范围', 'minimumClusterSize', '三种 cluster* 开关', 'show 显示聚合结果'],
    body: `const id = map.layer.add({ id: 'atlas-cluster-layer', name: '聚合试验层' })
for (let ring = 0; ring < 3; ring += 1) {
  const count = 14
  for (let i = 0; i < count; i += 1) {
    const a = (Math.PI * 2 * i) / count + ring * 0.07
    map.entity.point({
      id: 'atlas-cluster-' + ring + '-' + i,
      layerId: id,
      position: at(Math.cos(a) * (0.003 + ring * 0.0025), Math.sin(a) * (0.003 + ring * 0.0025), 80 + ring * 20),
      style: { pixelSize: 9, color: ring === 1 ? '#ffcf70' : '#5ee8ff', outlineColor: '#ffffff', outlineWidth: 1 },
    })
  }
}
map.layer.setClustering(id, {
  enabled: true,
  pixelRange: 44,
  minimumClusterSize: 3,
  clusterBillboards: true,
  clusterLabels: true,
  clusterPoints: true,
  show: true,
})
log('cluster 配置：' + JSON.stringify(map.layer.getClustering(id)))
log('聚合图层对象数=' + map.layer.getEntities(id).length + '；拖远相机可观察聚簇数字')
caption('atlas-layer-cluster-tag', 'setClustering → 7 个字段全部开启', 0, -0.016, '#d5f8ff')`,
    camera: [4700, -56],
  }),
  layer({
    id: 'moveUp',
    title: '上移图层顺序',
    summary: '创建 3 层后把最后一层上移，读取 list 的 order 验证排序。',
    description:
      '图层顺序由 record.order 决定，list 始终按 order 升序返回。moveUp(layerId) 将目标与它前一个图层交换 order；已经在最前时是空操作。示例先上移最末图层，再连续调用直到最前，打印每一步顺序。',
    returns: 'void。处于顶部边界时不做任何事。',
    params: [param('layerId', 'string', '要上移的图层 id；不能传图层名。', true)],
    scenarios: ['上移一层', '交换 order', '连续上移到顶部', '顶部边界空操作'],
    body: `const ids = ['a', 'b', 'c'].map((key, i) => map.layer.add({ id: 'atlas-order-' + key, name: '顺序 ' + key.toUpperCase(), meta: { rank: i } }))
const order = () => map.layer.list().filter((item) => item.id.startsWith('atlas-order-')).map((item) => item.id.split('-').pop().toUpperCase()).join(' → ')
log('初始：' + order())
map.layer.moveUp(ids[2])
log('上移 C：' + order())
map.layer.moveUp(ids[2])
log('再上移 C：' + order())
caption('atlas-layer-up-tag', 'moveUp(C) × 2 → C → A → B', 0, -0.012, '#ffe2a6')`,
  }),
  layer({
    id: 'moveDown',
    title: '下移图层顺序',
    summary: '把第一层下移一层，展示 order 交换后 list 的排序变化与底部边界。',
    description:
      'moveDown(layerId) 与 moveUp 对称：把目标图层与后一个图层交换 order。示例连续下移 A，直到它位于末尾；底部边界再次调用不会改变任何状态。',
    returns: 'void。处于底部边界时不做任何事。',
    params: [param('layerId', 'string', '要下移的图层 id。', true)],
    scenarios: ['下移一层', '连续下移到底部', '底部边界空操作', 'list 按新 order 返回'],
    body: `const ids = ['a', 'b', 'c'].map((key, i) => map.layer.add({ id: 'atlas-down-' + key, name: '顺序 ' + key.toUpperCase(), meta: { rank: i } }))
const order = () => map.layer.list().filter((item) => item.id.startsWith('atlas-down-')).map((item) => item.id.split('-').pop().toUpperCase()).join(' → ')
log('初始：' + order())
map.layer.moveDown(ids[0])
log('下移 A：' + order())
map.layer.moveDown(ids[0])
log('再下移 A：' + order())
caption('atlas-layer-down-tag', 'moveDown(A) × 2 → B → C → A', 0, -0.012, '#b8ffe6')`,
  }),
  layer({
    id: 'setMeta',
    title: '替换图层元数据',
    summary: '用对象、数组或 null 整体替换 meta，并用 getMeta 读回。',
    description:
      'setMeta(layerId, meta) 把图层 meta 整体替换为任意 JSON 值，不是合并。示例先写入对象，再替换成数组，最后写回嵌套对象；getMeta 每次都返回克隆结果。undefined 会被拒绝。',
    returns: 'void。meta 必须可 JSON 序列化，不能为 undefined。',
    params: [
      param('layerId', 'string', '目标图层 id。', true),
      param('meta', 'JsonValue', '完整的新 meta；可以是对象、数组、字符串、数字、布尔值或 null。', true),
    ],
    scenarios: ['写入对象', '整体替换为数组', '再替换为嵌套对象', 'getMeta 读回'],
    body: `const id = map.layer.add({ id: 'atlas-meta-layer', name: '元数据图层' })
map.layer.setMeta(id, { kind: 'object', version: 1 })
log('对象 → ' + JSON.stringify(map.layer.getMeta(id)))
map.layer.setMeta(id, ['array', 2, true])
log('数组 → ' + JSON.stringify(map.layer.getMeta(id)))
map.layer.setMeta(id, { nested: { owner: 'atlas', active: false }, list: [1, 2, 3] })
log('最终 → ' + JSON.stringify(map.layer.getMeta(id)))
caption('atlas-layer-meta-tag', 'setMeta → 整体替换 · getMeta → ' + JSON.stringify(map.layer.getMeta(id)), -0.004, -0.014, '#d5f8ff')`,
  }),
  layer({
    id: 'setMetaKey',
    title: '按 key 更新元数据',
    summary: '只改一个 meta 字段，保留同对象的其余字段，并展示新增 key 的行为。',
    description:
      'setMetaKey(layerId, key, value) 先读取当前 meta 对象，再浅拷贝并写入 key。示例从 { theme, revision } 开始，只改 revision，再新增 owner；两个旧 key 都保留。当前 meta 不是对象时会抛错，应改用 setMeta。',
    returns: 'void。key 必须是非空字符串。',
    params: [
      param('layerId', 'string', '目标图层 id。', true),
      param('key', 'string', '要更新或新增的字段名，不能为空。', true),
      param('value', 'unknown → JsonValue', '字段的新值，必须可 JSON 序列化。', true),
    ],
    scenarios: ['更新已有 key', '保留其他 key', '新增不存在的 key', 'getMeta 读回'],
    body: `const id = map.layer.add({ id: 'atlas-metakey-layer', name: 'MetaKey 图层', meta: { theme: 'cyber', revision: 1 } })
map.layer.setMetaKey(id, 'revision', 2)
log('更新已有 key：' + JSON.stringify(map.layer.getMeta(id)))
map.layer.setMetaKey(id, 'owner', 'method-atlas')
log('新增 key：' + JSON.stringify(map.layer.getMeta(id)))
caption('atlas-layer-metakey-tag', 'setMetaKey("revision", 2) → theme 保留', 0, -0.012, '#d5f8ff')`,
  }),
  layer({
    id: 'deleteMetaKey',
    title: '删除元数据字段',
    summary: '删除一个 key 并验证其他字段保留；不存在的 key 是空操作。',
    description:
      'deleteMetaKey(layerId, key) 删除 meta 对象上的指定字段。示例从 3 个 key 开始，先删 legacy，再删一个不存在的 key，打印这两步的 meta 验证不会误删其他字段。',
    returns: 'void。key 不存在或 meta 不是对象时安全返回。',
    params: [
      param('layerId', 'string', '目标图层 id。', true),
      param('key', 'string', '要删除的字段名。', true),
    ],
    scenarios: ['删除已有 key', '其他字段保留', '删除不存在的 key 不抛错', 'getMeta 读回'],
    body: `const id = map.layer.add({ id: 'atlas-deletekey-layer', name: '删除 meta key', meta: { theme: 'cyber', revision: 3, legacy: true } })
map.layer.deleteMetaKey(id, 'legacy')
log('删除 legacy：' + JSON.stringify(map.layer.getMeta(id)))
map.layer.deleteMetaKey(id, 'missing')
log('删除 missing 后：' + JSON.stringify(map.layer.getMeta(id)))
caption('atlas-layer-deletekey-tag', 'deleteMetaKey("legacy") → 其余字段保留', 0, -0.012, '#d5f8ff')`,
  }),
  layer({
    id: 'getClustering',
    title: '读取聚合配置',
    summary: '修改一项聚合配置后读回完整的 ClusterInfo 默认值与实际值。',
    description:
      'getClustering(layerId) 返回当前聚合配置，包含 enabled、pixelRange、minimumClusterSize、三种 cluster* 与 show。示例给新图层设置 3 项后读回，观察未传字段仍具有默认值。',
    returns: 'ClusterInfo — 展开后的完整聚合配置。',
    params: [param('layerId', 'string', '要查询聚合配置的图层 id。', true)],
    scenarios: ['查看默认聚合配置', '设置局部字段后读回', '确认未设置字段的默认值'],
    body: `const id = map.layer.add({ id: 'atlas-getcluster-layer', name: '聚合只读查询' })
log('默认 → ' + JSON.stringify(map.layer.getClustering(id)))
map.layer.setClustering(id, { enabled: true, pixelRange: 36, clusterPoints: true })
const info = map.layer.getClustering(id)
log('设置后 → enabled=' + info.enabled + '，pixelRange=' + info.pixelRange + '，minimumClusterSize=' + info.minimumClusterSize)
log('未传的 clusterLabels 保留默认=' + info.clusterLabels + '，show=' + info.show)`,
  }),
  layer({
    id: 'moveEntity',
    title: '移动对象到其他图层',
    summary: '从 LayerManager 入口迁移对象，核对两侧图层的对象数量与迁移后的 layerId。',
    description:
      'moveEntity(entityId, targetLayerId) 等价于 entity.changeLayer，从图层视角迁移任意已注册对象。示例在 A 层创建点，移到 B 层，再比较两层的 getEntities 结果。对象的位置、样式和 meta 保留。',
    returns: 'void。对象或目标图层不存在时抛错。',
    params: [
      param('entityId', 'string', '要迁移的对象 id。', true),
      param('targetLayerId', 'string', '目标图层 id。', true),
    ],
    scenarios: ['点从 A 层迁移到 B 层', '保留 meta', 'A 层计数减一', 'B 层计数加一'],
    body: `const a = map.layer.add({ id: 'atlas-move-from', name: '来源图层' })
const b = map.layer.add({ id: 'atlas-move-to', name: '目标图层' })
const id = map.entity.point({ id: 'atlas-move-entity', layerId: a, position: at(0, 0, 100), style: { pixelSize: 28, color: '#5ee8ff', outlineColor: '#ffffff' }, meta: { from: a } })
log('移动前 A=' + map.layer.getEntities(a).length + '，B=' + map.layer.getEntities(b).length)
map.layer.moveEntity(id, b)
log('移动后 A=' + map.layer.getEntities(a).length + '，B=' + map.layer.getEntities(b).length + '，layerId=' + map.entity.get(id).layerId)
caption('atlas-layer-move-tag', 'moveEntity → ' + b, 0, -0.012, '#d5f8ff')`,
  }),
]
