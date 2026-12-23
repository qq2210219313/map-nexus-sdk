import { DATASOURCE_METHODS, TILESET_METHODS } from './content-extra'
import { ENTITY_GROUPS } from './entity'
import { CORE_METHODS, INPUT_MODULES } from './input-core'
import { LAYER_METHODS } from './layer'
import {
  INIT_METHOD_ID,
  INIT_PARAMS,
  createDefaultInitValues,
  generateInitCode,
} from './map-init'
import { POINT_METHODS } from './point'
import { PRIMITIVE_GROUPS } from './primitive'
import { SCENE_MODULES } from './scene'
import type {
  CategorySeed,
  DemoCategory,
  DemoGroup,
  DemoMethod,
  DemoModule,
  EntityGroupSeed,
  MethodSeed,
  ModuleSeed,
} from './types'

export type { DemoCategory, DemoGroup, DemoMethod, DemoModule, ParamDoc } from './types'

const pointGroup: EntityGroupSeed = {
  id: 'entity:point',
  access: 'map.entity.point',
  label: '点',
  summary: '点类型的方法全集：add 看全样式与全部入参，update / get / has / listByLayer / setSelfVisible / changeLayer / remove 逐一演示。',
  methods: POINT_METHODS,
}
const otherEntityGroups = ENTITY_GROUPS.filter((group) => group.id !== 'entity:point')

const flat = (
  id: string,
  access: string,
  className: string,
  label: string,
  summary: string,
  methods: MethodSeed[],
): ModuleSeed => ({ id, access, className, label, summary, methods })

const initMapMethod: MethodSeed = {
  id: INIT_METHOD_ID,
  signature: 'createMap(options: CreateMapOptions): Promise<CesiumMap>',
  title: '初始化地图配置',
  summary: '向导式配置 createMap 全部参数：4 个开箱预设、逐项说明、实时校验、代码同步，一键重建地图。',
  description:
    '「初始化地图」是第一站：把 createMap 的 5 个入口参数、MapConfig 的 5 个字段和 Cesium.Viewer 的 48 个选项全部摊开。选择预设后可按需微调，每个参数都标注类型、默认值与行为说明；不可序列化的类实例也逐项列出并给出代码接入方式。点击「应用并重新初始化」会安全销毁旧地图，按新配置重新创建；失败时自动恢复上一次可用配置。',
  returns: 'Promise<CesiumMap> — 默认图层数据源就绪后 resolve，之后所有内容操作均为同步。',
  params: INIT_PARAMS.map((item) => ({
    name: item.key,
    type: item.type,
    description: item.description,
    ...(item.required ? { required: true } : {}),
    defaultValue: item.defaultValue,
  })),
  scenarios: [
    '选择预设：当前演示 / 官方工具 / 性能优先 / 离线纯色地球',
    '可视化调整 clientId、5 个 MapConfig 字段与 Viewer 可控选项',
    '逐项查看类型、默认值、说明与风险提示',
    '实时生成可复制的 createMap 初始化代码',
    '校验失败时原地提示，不销毁正在运行的地图',
    '应用并重新初始化，失败自动回滚到上一次可用配置',
    '查看初始化后 map 暴露的全部模块、门面方法与协作能力',
  ],
  code: generateInitCode(createDefaultInitValues()),
}

const CATEGORY_SEEDS: CategorySeed[] = [
  {
    id: 'core',
    title: '地图核心',
    kicker: 'CORE / INITIALIZE',
    subtitle: '从 createMap 初始化到 CesiumMap 门面：初始化参数、事件、同步消息、快照与配置。',
    tone: 'cyan',
    modules: [
      flat(
        'createMap',
        'createMap',
        'xingshu-sdk',
        '地图初始化',
        '4 个预设、56 个字段逐项展示、实时校验与一键重建。',
        [initMapMethod],
      ),
      flat('map', 'map', 'CesiumMap', '地图', '全局事件订阅、变更消息、快照与配置。', CORE_METHODS),
    ],
  },
  {
    id: 'content',
    title: '地图内容',
    kicker: 'MAP CONTENT / OBJECTS',
    subtitle: '地图上承载了什么：实体、图层、图元、3D Tiles 瓦片与数据源逐层拆开。',
    tone: 'cyan',
    modules: [
      {
        id: 'entity',
        access: 'map.entity',
        className: 'EntityRegistry',
        label: '实体',
        summary: '17 个实体类型 × 8 个通用方法（add / update / get / has / listByLayer / setSelfVisible / changeLayer / remove），particleSystem 另含逐帧回调。',
        groups: [pointGroup, ...otherEntityGroups],
      },
      flat('layer', 'map.layer', 'LayerManager', '图层', '每个图层方法一个可运行示例，覆盖参数与返回状态。', LAYER_METHODS),
      {
        id: 'primitive',
        access: 'map.primitive',
        className: 'PrimitiveManager',
        label: '图元',
        summary:
          '17 个 Primitive 类型 × 8 个通用方法（add / update / get / has / listByLayer / setSelfVisible / changeLayer / remove）；add 用 map.batch 一次批量绘制多种颜色 / 位置 / 样式。',
        groups: PRIMITIVE_GROUPS,
      },
      flat(
        'tileset',
        'map.tileset',
        'TilesetManager',
        '3D Tiles 瓦片',
        '本地 3D Tiles 瓦片的加载、样式、CustomShader、裁剪平面、要素拾取与移除。',
        TILESET_METHODS,
      ),
      flat('dataSource', 'map.dataSource', 'DataSourceManager', '数据源', '内联 GeoJSON 的加载、要素查询与要素编辑。', DATASOURCE_METHODS),
    ],
  },
  {
    id: 'scene',
    title: '场景与渲染',
    kicker: 'SCENE / RENDER',
    subtitle: '相机、时钟、影像瓦片、地形、大气、雾、阴影、后处理与场景事件，每个方法都能单独运行。',
    tone: 'violet',
    modules: [
      flat('camera', 'map.camera', 'CameraManager', '相机', '读取、立即设置与飞行动画。', SCENE_MODULES.camera),
      flat('clock', 'map.clock', 'ClockManager', '时钟', '读取、配置、开始与暂停。', SCENE_MODULES.clock),
      flat('imagery', 'map.imagery', 'ImageryManager', '影像瓦片', '新增、读取、更新、显隐、排序与移除本地影像瓦片。', SCENE_MODULES.imagery),
      flat('terrain', 'map.terrain', 'TerrainManager', '地形', '读取、设置与更新地形 provider。', SCENE_MODULES.terrain),
      flat('skybox', 'map.skybox', 'SkyboxManager', '天空盒', '读取、设置与更新天空盒。', SCENE_MODULES.skybox),
      flat('lighting', 'map.lighting', 'LightingManager', '光照', '读取与切换三个环境开关。', SCENE_MODULES.lighting),
      flat('atmosphere', 'map.atmosphere', 'AtmosphereManager', '大气', '天空、地表与内容三组大气参数的读取与更新。', SCENE_MODULES.atmosphere),
      flat('fog', 'map.fog', 'FogManager', '雾', '原生距离雾的视觉浓度、高度与瓦片剔除参数。', SCENE_MODULES.fog),
      flat('shadow', 'map.shadow', 'ShadowManager', '阴影', '场景级阴影贴图开关、暗度、分辨率与距离。', SCENE_MODULES.shadow),
      flat('postProcess', 'map.postProcess', 'PostProcessManager', '后处理', 'GLSL stage 与 Cesium 原生 FXAA / Bloom / HBAO / HDR。', SCENE_MODULES.postProcess),
      flat('sceneEvent', 'map.sceneEvent', 'SceneEventManager', '场景事件', '场景事件订阅与退订。', SCENE_MODULES.sceneEvent),
    ],
  },
  {
    id: 'input',
    title: '交互与底层',
    kicker: 'INPUT / LOW LEVEL',
    subtitle: '鼠标事件、Cesium 原生 RawDrawers 以及坐标换算。',
    tone: 'amber',
    modules: [
      flat('mouseEvent', 'map.mouseEvent', 'MouseEventManager', '鼠标事件', '点击、移动、拾取与退订。', INPUT_MODULES.mouseEvent),
      flat('raw', 'map.raw', 'RawDrawers', '原生绘制', '不经注册表的 Cesium.Entity 绘制通道。', INPUT_MODULES.raw),
      flat('utils', 'map.utils', 'MapUtils', '坐标工具', '经纬高、笛卡尔与屏幕坐标互转。', INPUT_MODULES.utils),
    ],
  },
]

const pad = (value: number, size = 2): string => String(value).padStart(size, '0')
const seenIds = new Set<string>()
let methodCounter = 0

function realizeMethod(
  seed: MethodSeed,
  category: CategorySeed,
  moduleId: string,
  module: ModuleSeed,
  groupId: string | undefined,
  groupAccess: string | undefined,
): DemoMethod {
  if (seenIds.has(seed.id)) throw new Error(`方法示例 id 重复：${seed.id}`)
  seenIds.add(seed.id)
  methodCounter += 1
  return {
    ...seed,
    index: pad(methodCounter, 3),
    categoryId: category.id,
    categoryTitle: category.title,
    categoryTone: category.tone,
    moduleId,
    moduleAccess: module.access,
    moduleClassName: module.className,
    moduleLabel: module.label,
    ...(groupId ? { groupId } : {}),
    ...(groupAccess ? { groupAccess } : {}),
  } as DemoMethod
}

export const DEMO_CATEGORIES: DemoCategory[] = CATEGORY_SEEDS.map((category, categoryIndex) => {
  const modules: DemoModule[] = category.modules.map((module) => {
    const moduleId = `${category.id}:${module.id}`
    const methods: DemoMethod[] = (module.methods ?? []).map((seed) =>
      realizeMethod(seed, category, moduleId, module, undefined, undefined),
    )
    const groups: DemoGroup[] = (module.groups ?? []).map((group) => {
      const groupId = `${moduleId}:${group.id}`
      return {
        ...group,
        id: groupId,
        methods: group.methods.map((seed) =>
          realizeMethod(seed, category, moduleId, module, groupId, group.access),
        ),
      }
    })
    return {
      id: moduleId,
      access: module.access,
      className: module.className,
      label: module.label,
      summary: module.summary,
      // 扁平模块把叶子放在 groups 之外，命名空间模块把叶子放在 groups 内。
      methods: module.groups ? [] : methods,
      groups: module.groups ? groups : [],
      methodCount: methods.length + groups.reduce((total, group) => total + group.methods.length, 0),
    }
  })
  return {
    ...category,
    index: pad(categoryIndex + 1),
    modules,
  }
})

export const DEMO_METHODS: DemoMethod[] = DEMO_CATEGORIES.flatMap((category) =>
  category.modules.flatMap((module) =>
    module.groups.length > 0 ? module.groups.flatMap((group) => group.methods) : module.methods,
  ),
)

export const DEMO_METHOD_COUNT = DEMO_METHODS.length
export const DEMO_MODULE_COUNT = DEMO_CATEGORIES.reduce((total, category) => total + category.modules.length, 0)
export const DEMO_GROUP_COUNT = DEMO_CATEGORIES.reduce(
  (total, category) => total + category.modules.reduce((sum, module) => sum + module.groups.length, 0),
  0,
)
/** 首次打开路由地址时默认进入「初始化地图」向导。 */
export const DEFAULT_METHOD_ID = INIT_METHOD_ID

export function getMethod(id: string): DemoMethod | undefined {
  return DEMO_METHODS.find((method) => method.id === id)
}

export function moduleMenuName(module: Pick<ModuleSeed, 'access' | 'label'>): string {
  return `${module.label} ${module.access}`
}
