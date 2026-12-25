import type { CreateMapOptions, MapConfig, ViewerConfig } from 'xingshu-sdk'

/**
 * 「初始化地图」向导的数据模型。
 *
 * 这里刻意把 createMap 的 5 个入口参数、MapConfig 的 5 个字段和
 * Cesium.Viewer 1.148.1 的 48 个 ConstructorOptions 全部列出来。
 * 可直接序列化的字段提供可视化控件；必须传类实例 / DOM 的字段明确标为「代码接入」。
 */

export const INIT_METHOD_ID = 'createMap.init'

type InitValue = string | number | boolean
export type InitValues = Record<string, InitValue>
type InitGroupId = 'basic' | 'config' | 'widgets' | 'scene' | 'loop' | 'inject'
type InitParamKind = 'readonly' | 'text' | 'number' | 'toggle' | 'select' | 'code'

interface InitSelectOption {
  value: string
  label: string
}

export interface InitParamDef {
  /** 完整字段路径，例如 viewerOptions.homeButton。 */
  key: string
  label: string
  /** TypeScript 类型文本。 */
  type: string
  description: string
  /** Cesium / SDK 的默认行为说明。 */
  defaultValue: string
  group: InitGroupId
  kind: InitParamKind
  required?: boolean
  /** select 的值会经历 String()，布尔值用 'true' / 'false' 表示。 */
  options?: readonly InitSelectOption[]
  min?: number
  max?: number
  step?: number
  integer?: boolean
  placeholder?: string
  warning?: string
}

export interface InitGroupDef {
  id: InitGroupId
  index: string
  title: string
  subtitle: string
}

export interface InitPresetDef {
  id: 'atlas' | 'controls' | 'performance' | 'minimal'
  title: string
  badge?: string
  description: string
  highlights: readonly string[]
  values: InitValues
}

export interface InitCapabilityGroup {
  title: string
  kicker: string
  items: readonly { name: string; label: string; description: string }[]
}

export interface InitValidation {
  errors: Record<string, string>
  /** 去除 clientId 首尾空白后的可提交值。 */
  normalized: InitValues
}

type ViewerOptionKey = keyof NonNullable<ViewerConfig>
type ConfigKey = keyof MapConfig

const viewer = (
  key: ViewerOptionKey,
  label: string,
  type: string,
  description: string,
  defaultValue: string,
  rest: Partial<InitParamDef> & Pick<InitParamDef, 'group' | 'kind'> = { group: 'widgets', kind: 'toggle' },
): InitParamDef => ({
  key: `viewerOptions.${key}`,
  label,
  type,
  description,
  defaultValue,
  ...rest,
})

const AUTO_OPTIONS: readonly InitSelectOption[] = [
  { value: 'true', label: '保持默认（推荐）' },
  { value: 'false', label: '关闭 / 不创建' },
]

/* ------------------------------------------------------------------ */
/* 参数元数据                                                          */
/* ------------------------------------------------------------------ */

const BASIC_PARAMS: InitParamDef[] = [
  {
    key: 'container',
    label: '挂载容器',
    type: 'string | HTMLElement',
    description: '地图挂载的 DOM 容器 id 或元素本身。Demo 舞台固定为页面里的 #map，由向导托管，因此只读。',
    defaultValue: '必填，无默认值',
    group: 'basic',
    kind: 'readonly',
    required: true,
  },
  {
    key: 'clientId',
    label: '实例标识',
    type: 'string',
    description:
      '实例标识，用作自动生成的业务对象 id 前缀。同一个协作场景内两端必须不同；不能为空或包含空白字符。不传时 SDK 自动生成 c + 8 位十六进制。',
    defaultValue: 'SDK 自动生成（如 c1a2b3c4）',
    group: 'basic',
    kind: 'text',
    placeholder: 'method-atlas',
  },
  {
    key: 'cesiumBaseUrl',
    label: 'Cesium 静态资源目录',
    type: 'string',
    description:
      'Cesium Workers、Assets、Widgets 等静态资源的 URL。优先级：此处 > setCesiumBaseUrl() > 自动推断。Demo 的构建产物固定随包放在 /cesium-static/，因此只读；复制代码到业务工程后可按部署路径修改。',
    defaultValue: 'SDK 自动推断；Demo 固定 /cesium-static/',
    group: 'basic',
    kind: 'readonly',
  },
]

const CONFIG_PARAMS: InitParamDef[] = [
  {
    key: 'config.maxEntitiesPerLayer',
    label: '单图层对象上限',
    type: 'number',
    description: '单个图层允许容纳的业务对象数量上限。超过上限后新增会被拒绝；必须是正整数。',
    defaultValue: '100000',
    group: 'config',
    kind: 'number',
    required: true,
    min: 1,
    step: 1,
    integer: true,
  },
  {
    key: 'config.maxLayers',
    label: '图层数量上限',
    type: 'number',
    description: '地图中允许存在的图层总数上限（包含默认主图层与导入快照）；必须是正整数。',
    defaultValue: '100',
    group: 'config',
    kind: 'number',
    required: true,
    min: 1,
    step: 1,
    integer: true,
  },
  {
    key: 'config.visibilitySwitchThresholdMs',
    label: '图层显隐告警阈值',
    type: 'number',
    description: '切换图层显隐耗时超过该毫秒数时发出性能告警；0 表示不告警。必须是非负有限数字。',
    defaultValue: '0',
    group: 'config',
    kind: 'number',
    required: true,
    min: 0,
    step: 1,
  },
  {
    key: 'config.cameraChangeThrottleMs',
    label: '相机变化节流',
    type: 'number',
    description: '相机移动事件的节流间隔（毫秒）；0 表示不节流。必须是非负有限数字。',
    defaultValue: '0',
    group: 'config',
    kind: 'number',
    required: true,
    min: 0,
    step: 1,
  },
  {
    key: 'config.clockChangeThrottleMs',
    label: '时钟变化节流',
    type: 'number',
    description: '时钟变化事件的节流间隔（毫秒）；0 表示不节流。必须是非负有限数字。',
    defaultValue: '0',
    group: 'config',
    kind: 'number',
    required: true,
    min: 0,
    step: 1,
  },
]

const VIEWER_PARAMS: InitParamDef[] = [
  /* ----------------------------- 内置控件 ----------------------------- */
  viewer('animation', '动画控件', 'boolean', '显示 Cesium 原生的动画控件（播放、暂停、倍速）。', 'SDK 默认 false；Cesium 默认 true'),
  viewer(
    'baseLayerPicker',
    '底图选择器',
    'boolean',
    '显示底图选择器。开启后 Cesium 会创建默认在线底图列表；离线环境或没有有效 Ion Token 时列表可能不可用。',
    'SDK 默认 false；Cesium 默认 true',
    { group: 'widgets', kind: 'toggle', warning: '依赖在线底图 / Cesium Ion Token，离线演示可能不可用。' },
  ),
  viewer('fullscreenButton', '全屏按钮', 'boolean', '显示全屏按钮，点击后让 fullscreenElement 指定的元素进入全屏。', 'SDK 默认 false；Cesium 默认 true'),
  viewer(
    'vrButton',
    'VR 按钮',
    'boolean',
    '创建 VR 按钮。只有支持 WebXR 的浏览器才会实际显示并允许进入 VR。',
    'Cesium 默认 false',
    { group: 'widgets', kind: 'toggle', warning: '需要支持 WebXR 的浏览器与设备。' },
  ),
  viewer(
    'geocoder',
    '地点搜索框',
    'boolean | IonGeocodeProviderType | GeocoderService[]',
    '显示地点搜索框。向导只提供开 / 关；开启后使用 Cesium Ion 默认地理编码服务，需要有效的 Ion Token 与网络。自定义 GeocoderService[] 需代码接入。',
    'SDK 默认 false；Cesium 默认 Ion 地理编码',
    { group: 'widgets', kind: 'toggle', warning: '需要有效的 Cesium Ion Token 与网络。' },
  ),
  viewer('homeButton', '主页按钮', 'boolean', '显示 Home 按钮，点击后回到 Viewer 初始相机位置（不是当前示例的视角）。', 'SDK 默认 false；Cesium 默认 true'),
  viewer('infoBox', '信息框', 'boolean', '创建信息框。只有在选择实体或业务显式设置 viewer.selectedEntity 时才会显示内容。', 'SDK 默认 false；Cesium 默认 true'),
  viewer('sceneModePicker', '场景模式切换器', 'boolean', '显示 3D / 2D / 哥伦布视图切换器。', 'SDK 默认 false；Cesium 默认 true'),
  viewer('selectionIndicator', '选中指示器', 'boolean', '显示选中指示器（绿色选择环），随 viewer.selectedEntity 出现。', 'SDK 默认 false；Cesium 默认 true'),
  viewer('timeline', '时间线控件', 'boolean', '显示时间线控件，与 animation 动画控件配合使用。', 'SDK 默认 false；Cesium 默认 true'),
  viewer(
    'navigationHelpButton',
    '导航帮助按钮',
    'boolean',
    '显示导航帮助按钮（鼠标、键盘操作说明）。',
    'SDK 默认 false；Cesium 默认 true',
  ),
  viewer(
    'navigationInstructionsInitiallyVisible',
    '默认展开导航说明',
    'boolean',
    '导航帮助说明是否一开始就展开。仅在开启 navigationHelpButton 时有意义；关闭后需要用户先点击帮助按钮。',
    'Cesium 默认 true',
  ),
  viewer('projectionPicker', '投影切换按钮', 'boolean', '创建投影切换器按钮，可在透视投影与正交投影之间切换。', 'Cesium 默认 false'),

  /* ----------------------------- 场景与地球 --------------------------- */
  viewer(
    'scene3DOnly',
    '仅 3D 渲染',
    'boolean',
    '只创建 3D 渲染管线，可节省显存；开启后 2D / 哥伦布视图不可用。',
    'Cesium 默认 false',
    { group: 'scene', kind: 'toggle' },
  ),
  viewer(
    'shouldAnimate',
    '自动推进时钟',
    'boolean',
    '初始化时让时钟默认自动推进。Demo 在每次执行示例前会把时钟重置为暂停状态，因此这里主要影响刚完成初始化时的状态。',
    'SDK 默认 false；Cesium 默认 false',
    { group: 'scene', kind: 'toggle' },
  ),
  viewer(
    'baseLayer',
    '最底层影像',
    'ImageryLayer | false',
    '最底层的影像图层。Demo 在所有 createMap 前统一读取 public/config.js 的 tile 作为默认底图；保持默认即使用该瓦片配置，关闭后不创建影像图层。自定义 ImageryLayer 实例需代码接入。',
    'Demo：public/config.js 的 tile；SDK 自身默认离线 NaturalEarthII',
    { group: 'scene', kind: 'select', options: [{ value: 'true', label: 'config.js 默认底图（推荐）' }, { value: 'false', label: '不加载影像底图' }] },
  ),
  viewer(
    'skyBox',
    '星空与日月',
    'SkyBox | false',
    '用于渲染星空、太阳和月亮的天空盒。保持默认使用 Cesium 星空；关闭后三者都不创建。自定义 SkyBox 实例需代码接入。',
    'Cesium 默认星空（不传该字段）',
    { group: 'scene', kind: 'select', options: AUTO_OPTIONS },
  ),
  viewer(
    'skyAtmosphere',
    '大气层',
    'SkyAtmosphere | false',
    '蓝色大气与地球边缘光晕。保持默认时启用；关闭后不创建。Demo 的「当前演示」预设为了舞台效果显式关闭；自定义 SkyAtmosphere 实例需代码接入。',
    'Cesium 默认开启（不传该字段）',
    { group: 'scene', kind: 'select', options: AUTO_OPTIONS },
  ),
  viewer(
    'sceneMode',
    '初始场景模式',
    'SceneMode',
    '初始三维 / 二维 / 哥伦布视图。向导会写入对应的 Cesium.SceneMode 枚举引用，避免手写魔法数字。',
    'Cesium.SceneMode.SCENE3D（3D）',
    {
      group: 'scene',
      kind: 'select',
      options: [
        { value: 'SCENE3D', label: 'SCENE3D · 三维地球' },
        { value: 'COLUMBUS_VIEW', label: 'COLUMBUS_VIEW · 哥伦布视图' },
        { value: 'SCENE2D', label: 'SCENE2D · 二维地图' },
      ],
    },
  ),
  viewer(
    'globe',
    '地球对象',
    'Globe | false',
    '地球本体。保持默认创建 Globe；关闭后不创建地球，天空大气默认隐藏。常规图层、实体示例需要地球，请谨慎关闭。',
    'Cesium 默认创建 Globe（不传该字段）',
    { group: 'scene', kind: 'select', options: AUTO_OPTIONS, warning: '关闭后常规内容示例不可用；切换回默认并重新初始化即可恢复。' },
  ),
  viewer('shadows', '太阳 / 月亮阴影', 'boolean', '启用光源投射的阴影，能增强立体感，但会增加 GPU 开销。', 'Cesium 默认 false', { group: 'scene', kind: 'toggle' }),
  viewer(
    'terrainShadows',
    '地形阴影模式',
    'ShadowMode',
    '控制地形是投射阴影、接收阴影，还是两者都做。',
    'Cesium.ShadowMode.RECEIVE_ONLY',
    {
      group: 'scene',
      kind: 'select',
      options: [
        { value: 'DISABLED', label: 'DISABLED · 不参与阴影' },
        { value: 'RECEIVE_ONLY', label: 'RECEIVE_ONLY · 只接收' },
        { value: 'CAST_ONLY', label: 'CAST_ONLY · 只投射' },
        { value: 'ENABLED', label: 'ENABLED · 投射并接收' },
      ],
    },
  ),
  viewer(
    'mapMode2D',
    '二维地图行为',
    'MapMode2D',
    '2D 场景下的行为：INFINITE_SCROLL 可无限横向滚动，ROTATE 允许旋转地图。',
    'Cesium.MapMode2D.INFINITE_SCROLL',
    {
      group: 'scene',
      kind: 'select',
      options: [
        { value: 'INFINITE_SCROLL', label: 'INFINITE_SCROLL · 无限横向滚动' },
        { value: 'ROTATE', label: 'ROTATE · 可旋转' },
      ],
    },
  ),

  /* ----------------------------- 渲染与性能 --------------------------- */
  viewer(
    'fullscreenElement',
    '全屏目标元素',
    'Element | string',
    '全屏按钮要放大的 DOM 元素 id（也支持直接传 Element 实例）。向导默认写 "map"，只让地图舞台全屏；留空时按 Cesium 默认使用 document.body。',
    'Cesium 默认 document.body',
    { group: 'loop', kind: 'text', placeholder: 'map' },
  ),
  viewer(
    'useDefaultRenderLoop',
    '自动渲染循环',
    'boolean',
    '由 Viewer 自动驱动渲染循环。关闭后必须由业务自行调用 viewer.render()，否则画面不会更新。',
    'Cesium 默认 true',
    { group: 'loop', kind: 'toggle', warning: '关闭后 Demo 画面不会自动刷新，仅建议集成方按需控制渲染时使用。' },
  ),
  viewer(
    'targetFrameRate',
    '目标帧率',
    'number',
    '默认渲染循环的目标帧率（FPS）。留空表示由浏览器 / 显示器决定；非空时建议填 30 或 60。',
    'Cesium 默认不限制（留空）',
    { group: 'loop', kind: 'number', min: 1, max: 240, step: 1, integer: true, placeholder: '留空 = 不限制' },
  ),
  viewer(
    'showRenderLoopErrors',
    '显示渲染错误面板',
    'boolean',
    '渲染循环出错时自动显示 Cesium 的 HTML 错误面板。生产环境可关闭并改由自己的日志系统收集。',
    'Cesium 默认 true',
    { group: 'loop', kind: 'toggle' },
  ),
  viewer(
    'useBrowserRecommendedResolution',
    '使用浏览器推荐分辨率',
    'boolean',
    '按浏览器推荐分辨率渲染；关闭后改用 window.devicePixelRatio，画面更锐利但更耗 GPU。',
    'Cesium 默认 true',
    { group: 'loop', kind: 'toggle' },
  ),
  viewer(
    'automaticallyTrackDataSourceClocks',
    '自动跟随数据源时钟',
    'boolean',
    '新加入 DataSource 时自动跟随其时钟设置。需要完全由业务控制时钟时可关闭。',
    'Cesium 默认 true',
    { group: 'loop', kind: 'toggle' },
  ),
  viewer(
    'orderIndependentTranslucency',
    '顺序无关半透明',
    'boolean',
    '设备支持时启用 OIT，让半透明对象的叠加顺序更正确；关闭可节省一些 GPU 开销。',
    'Cesium 默认 true',
    { group: 'loop', kind: 'toggle' },
  ),
  viewer(
    'blurActiveElementOnCanvasFocus',
    '点击画布时移除焦点',
    'boolean',
    '点击 Viewer 画布时是否让当前聚焦的表单元素失焦。',
    'Cesium 默认 true',
    { group: 'loop', kind: 'toggle' },
  ),
  viewer(
    'requestRenderMode',
    '按需渲染模式',
    'boolean',
    '开启后只有场景变化或显式调用 scene.requestRender() 才重绘，可降低 CPU / GPU 占用。当前 Demo 依赖默认的连续渲染循环，所以不在向导中开启；复制代码到业务工程后可按需启用。',
    'Cesium 默认 false',
    { group: 'inject', kind: 'code', warning: '开启后 SDK 不会自动调用 requestRender()，业务每次变更后都要自行触发重绘。' },
  ),
  viewer(
    'maximumRenderTimeChange',
    '按需渲染的时间阈值',
    'number',
    '仅在 requestRenderMode: true 时生效：模拟时间变化超过该值就请求重绘。为非负有限数字；0 表示任何时间推进都请求重绘。',
    'Cesium 默认 0',
    { group: 'loop', kind: 'number', min: 0, step: 0.1 },
  ),
  viewer(
    'depthPlaneEllipsoidOffset',
    '深度平面椭球偏移',
    'number',
    '用于修复椭球面下方渲染瑕疵的深度平面偏移量（米）。常规场景保持 0。',
    'Cesium 默认 0',
    { group: 'loop', kind: 'number', step: 1 },
  ),
  viewer(
    'msaaSamples',
    'MSAA 采样数',
    'number',
    'WebGL2 多重采样抗锯齿的样本数：1 为关闭，常见 2 / 4 / 8。越大越平滑，也越耗性能。',
    'Cesium 默认 4',
    { group: 'loop', kind: 'number', min: 1, max: 8, step: 1, integer: true },
  ),

  /* ----------------------------- 只能代码注入 ------------------------- */
  viewer(
    'clockViewModel',
    '时钟视图模型',
    'ClockViewModel',
    '用于控制当前时间的 ClockViewModel 实例。它是运行时类实例，不能序列化成表单值，请在业务代码里创建后传入。',
    'Cesium 自动根据 clock 创建',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'selectedImageryProviderViewModel',
    '选中的影像候选',
    'ProviderViewModel',
    '底图选择器中默认选中的影像候选；仅 baseLayerPicker 为 true 时有效。',
    'Cesium 默认取第一个可用候选',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'imageryProviderViewModels',
    '影像候选列表',
    'ProviderViewModel[]',
    '底图选择器里列出的影像候选数组；仅 baseLayerPicker 为 true 时有效。',
    'Cesium 默认 createDefaultImageryProviderViewModels()',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'selectedTerrainProviderViewModel',
    '选中的地形候选',
    'ProviderViewModel',
    '底图选择器中默认选中的地形候选；仅 baseLayerPicker 为 true 时有效。',
    'Cesium 默认取第一个可用候选',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'terrainProviderViewModels',
    '地形候选列表',
    'ProviderViewModel[]',
    '底图选择器里列出的地形候选数组；仅 baseLayerPicker 为 true 时有效。',
    'Cesium 默认 createDefaultTerrainProviderViewModels()',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'ellipsoid',
    '参考椭球体',
    'Ellipsoid',
    '场景使用的参考椭球体实例。一般保持 WGS84；自定义 Ellipsoid 只能通过代码传入。',
    'Ellipsoid.default（WGS84）',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'terrainProvider',
    '地形提供器',
    'TerrainProvider',
    '地形提供器实例，例如异步创建完成的 CesiumTerrainProvider。Demo 默认由 public/config.js 的 elevation 生成并设置（当前为 ArcGIS 全球高程）；需要自定义实例时通过代码传入，且不要与 terrain 同时指定。',
    'Demo：public/config.js 的 elevation（默认 ArcGIS 全球高程）；Cesium 默认 EllipsoidTerrainProvider',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'terrain',
    '异步地形对象',
    'Terrain',
    'Cesium.Terrain 封装对象，例如 Terrain.fromWorldTerrain()；只能与 terrainProvider 二选一，且需要网络与可能的 Ion Token。',
    'Cesium 默认不创建 Terrain',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'contextOptions',
    'WebGL 上下文选项',
    'ContextOptions',
    '传给 Scene 的 WebGL 创建选项（webgl、requestWebgl1 等）。它直接影响底层渲染能力，仅建议代码接入。',
    'Cesium 默认使用内置 ContextOptions',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'mapProjection',
    '二维地图投影',
    'MapProjection',
    '2D / 哥伦布视图使用的地图投影实例，默认 GeographicProjection。需要 Web Mercator 等投影时在代码里传入实例。',
    'new GeographicProjection(options.ellipsoid)',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'creditContainer',
    '版权信息容器',
    'Element | string',
    '放置 Cesium ion Logo 与数据署名的 DOM 元素或 id。SDK 默认自动创建一个离屏容器来隐藏署名；业务要展示署名时请通过代码传入页面中的容器。',
    'SDK 自动使用离屏 DOM；Cesium 默认放在地图容器底部',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'creditViewport',
    '版权弹层容器',
    'Element | string',
    '放置版权署名弹层的 DOM 元素或 id。应与 creditContainer 一起按业务页面结构配置。',
    '未传入 creditContainer 时 SDK 同样使用离屏 DOM；否则 Cesium 默认覆盖在地图上',
    { group: 'inject', kind: 'code' },
  ),
  viewer(
    'dataSources',
    '数据源集合',
    'DataSourceCollection',
    'Viewer 使用的 DataSourceCollection 实例。传入后实例归调用方所有，Viewer.destroy() 不会销毁它；SDK 内容管理更适合使用 map.dataSource。',
    'Cesium 自动 new DataSourceCollection()',
    { group: 'inject', kind: 'code' },
  ),
]

const VIEWER_PARAM_KEYS = [
  'animation',
  'baseLayerPicker',
  'fullscreenButton',
  'vrButton',
  'geocoder',
  'homeButton',
  'infoBox',
  'sceneModePicker',
  'selectionIndicator',
  'timeline',
  'navigationHelpButton',
  'navigationInstructionsInitiallyVisible',
  'scene3DOnly',
  'shouldAnimate',
  'clockViewModel',
  'selectedImageryProviderViewModel',
  'imageryProviderViewModels',
  'selectedTerrainProviderViewModel',
  'terrainProviderViewModels',
  'baseLayer',
  'ellipsoid',
  'terrainProvider',
  'terrain',
  'skyBox',
  'skyAtmosphere',
  'fullscreenElement',
  'useDefaultRenderLoop',
  'targetFrameRate',
  'showRenderLoopErrors',
  'useBrowserRecommendedResolution',
  'automaticallyTrackDataSourceClocks',
  'contextOptions',
  'sceneMode',
  'mapProjection',
  'globe',
  'orderIndependentTranslucency',
  'creditContainer',
  'creditViewport',
  'dataSources',
  'shadows',
  'terrainShadows',
  'mapMode2D',
  'projectionPicker',
  'blurActiveElementOnCanvasFocus',
  'requestRenderMode',
  'maximumRenderTimeChange',
  'depthPlaneEllipsoidOffset',
  'msaaSamples',
] as const satisfies readonly ViewerOptionKey[]

// 编译期兜底：Cesium 升级后若 Viewer 新增了选项而这里没补文档，npm run typecheck 会直接报错。
type MissingViewerOption = Exclude<ViewerOptionKey, (typeof VIEWER_PARAM_KEYS)[number]>
type MissingConfigKey = Exclude<ConfigKey, 'maxEntitiesPerLayer' | 'maxLayers' | 'visibilitySwitchThresholdMs' | 'cameraChangeThrottleMs' | 'clockChangeThrottleMs'>
export const INIT_GROUPS: readonly InitGroupDef[] = [
  { id: 'basic', index: '02', title: '基础入口', subtitle: 'createMap(options) 的容器、实例标识与静态资源地址。' },
  { id: 'config', index: '03', title: 'SDK 地图核心配置 · MapConfig', subtitle: '容量、告警与事件节流。全部数值都可以在初始化时传入；大小写和字段名已与 SDK 对齐。' },
  { id: 'widgets', index: '04', title: 'Viewer 内置控件', subtitle: 'SDK 默认关闭全部官方控件；在这里勾选需要的工具。每一行都写明当前生效值与 Cesium 原始默认值。' },
  { id: 'scene', index: '05', title: 'Viewer 场景与地球', subtitle: '底图、星空、大气、场景模式、阴影与 2D 行为。' },
  { id: 'loop', index: '06', title: 'Viewer 渲染与性能', subtitle: '全屏目标、渲染循环、帧率、抗锯齿与渲染精度。' },
  { id: 'inject', index: '07', title: '高级与实例注入参数 · 需代码接入', subtitle: '这一类接收类实例、DOM 或渲染上下文（或如 requestRenderMode 会改变当前 Demo 的渲染方式），无法安全地做成表单；向导逐项展示类型、用途与默认值，并给出代码接入说明。' },
]

export const INIT_PARAMS = [...BASIC_PARAMS, ...CONFIG_PARAMS, ...VIEWER_PARAMS] satisfies readonly InitParamDef[] &
  (MissingViewerOption extends never ? (MissingConfigKey extends never ? unknown : never) : never)
export const INIT_PARAM_BY_KEY = new Map(INIT_PARAMS.map((item) => [item.key, item]))
export const INIT_VIEWER_PARAM_COUNT = VIEWER_PARAMS.length
export const INIT_VISUAL_EDITABLE_COUNT = INIT_PARAMS.filter((item) => item.kind !== 'readonly' && item.kind !== 'code').length
export const INIT_CODE_ONLY_COUNT = INIT_PARAMS.filter((item) => item.kind === 'code').length

/* ------------------------------------------------------------------ */
/* 预设与默认值                                                        */
/* ------------------------------------------------------------------ */

const BASE_INIT_VALUES: InitValues = {
  clientId: 'method-atlas',
  cesiumBaseUrl: '/cesium-static/',
  'config.maxEntitiesPerLayer': 100000,
  'config.maxLayers': 100,
  'config.visibilitySwitchThresholdMs': 0,
  'config.cameraChangeThrottleMs': 0,
  'config.clockChangeThrottleMs': 0,
  'viewerOptions.animation': false,
  'viewerOptions.baseLayerPicker': false,
  'viewerOptions.fullscreenButton': false,
  'viewerOptions.vrButton': false,
  'viewerOptions.geocoder': false,
  'viewerOptions.homeButton': false,
  'viewerOptions.infoBox': false,
  'viewerOptions.sceneModePicker': false,
  'viewerOptions.selectionIndicator': false,
  'viewerOptions.timeline': false,
  'viewerOptions.navigationHelpButton': false,
  'viewerOptions.navigationInstructionsInitiallyVisible': true,
  'viewerOptions.projectionPicker': false,
  'viewerOptions.scene3DOnly': false,
  'viewerOptions.shouldAnimate': false,
  'viewerOptions.baseLayer': true,
  'viewerOptions.skyBox': true,
  'viewerOptions.skyAtmosphere': false,
  'viewerOptions.sceneMode': 'SCENE3D',
  'viewerOptions.globe': true,
  'viewerOptions.shadows': false,
  'viewerOptions.terrainShadows': 'RECEIVE_ONLY',
  'viewerOptions.mapMode2D': 'INFINITE_SCROLL',
  'viewerOptions.fullscreenElement': 'map',
  'viewerOptions.useDefaultRenderLoop': true,
  'viewerOptions.targetFrameRate': '',
  'viewerOptions.showRenderLoopErrors': true,
  'viewerOptions.useBrowserRecommendedResolution': true,
  'viewerOptions.automaticallyTrackDataSourceClocks': true,
  'viewerOptions.orderIndependentTranslucency': true,
  'viewerOptions.blurActiveElementOnCanvasFocus': true,
  'viewerOptions.maximumRenderTimeChange': 0,
  'viewerOptions.depthPlaneEllipsoidOffset': 0,
  'viewerOptions.msaaSamples': 4,
}

function withOverrides(overrides: InitValues): InitValues {
  return { ...BASE_INIT_VALUES, ...overrides }
}

export const INIT_PRESETS: readonly InitPresetDef[] = [
  {
    id: 'atlas',
    title: '当前演示',
    badge: '推荐',
    description: '与原有舞台一致：离线底图、无官方控件、关闭大气层。零配置即可运行全部示例。',
    highlights: ['离线可用', '零 UI 干扰', '默认平衡'],
    values: withOverrides({}),
  },
  {
    id: 'controls',
    title: '常用官方工具',
    description: '一次打开动画、时间线、主页、场景模式、导航帮助、全屏、投影切换、信息框与阴影。',
    highlights: ['9 个控件', '阴影开启', '大气开启'],
    values: withOverrides({
      'viewerOptions.animation': true,
      'viewerOptions.fullscreenButton': true,
      'viewerOptions.homeButton': true,
      'viewerOptions.infoBox': true,
      'viewerOptions.sceneModePicker': true,
      'viewerOptions.selectionIndicator': true,
      'viewerOptions.timeline': true,
      'viewerOptions.navigationHelpButton': true,
      'viewerOptions.projectionPicker': true,
      'viewerOptions.shadows': true,
      'viewerOptions.skyAtmosphere': true,
    }),
  },
  {
    id: 'performance',
    title: '性能优先',
    description: '仅 3D 管线、30 FPS、关闭多重采样与顺序无关半透明，适合低配设备。',
    highlights: ['仅 3D', '30 FPS', 'msaa=1'],
    values: withOverrides({
      'viewerOptions.scene3DOnly': true,
      'viewerOptions.targetFrameRate': 30,
      'viewerOptions.msaaSamples': 1,
      'viewerOptions.orderIndependentTranslucency': false,
      'viewerOptions.skyBox': false,
      'viewerOptions.skyAtmosphere': false,
      'viewerOptions.terrainShadows': 'DISABLED',
    }),
  },
  {
    id: 'minimal',
    title: '离线纯色地球',
    description: '不加载影像底图、星空和大气层，只保留可交互的纯色地球与完整内容 API。',
    highlights: ['无底图', '无星空', '仍可交互'],
    values: withOverrides({
      'viewerOptions.baseLayer': false,
      'viewerOptions.skyBox': false,
      'viewerOptions.skyAtmosphere': false,
    }),
  },
]

export function getPresetValues(id: InitPresetDef['id']): InitValues {
  const preset = INIT_PRESETS.find((item) => item.id === id) ?? INIT_PRESETS[0]!
  return { ...preset.values }
}

export function createDefaultInitValues(): InitValues {
  return getPresetValues('atlas')
}

function initValuesSignature(values: InitValues): string {
  return JSON.stringify(Object.keys(values).sort().map((key) => [key, values[key]]))
}

export function initValuesEqual(a: InitValues, b: InitValues): boolean {
  // 数字输入框在草稿里暂存为字符串；比较前先走同一套校验归一化，避免“改回原值仍显示未应用”。
  return initValuesSignature(validateInitValues(a).normalized) === initValuesSignature(validateInitValues(b).normalized)
}

export function findInitPresetId(values: InitValues): InitPresetDef['id'] | null {
  return INIT_PRESETS.find((preset) => initValuesEqual(preset.values, values))?.id ?? null
}

/* ------------------------------------------------------------------ */
/* 校验与选项构建                                                      */
/* ------------------------------------------------------------------ */

export function validateInitValues(values: InitValues): InitValidation {
  const errors: Record<string, string> = {}
  const normalized: InitValues = { ...values }

  const clientIdRaw = values.clientId
  if (typeof clientIdRaw !== 'string' || clientIdRaw.trim() === '') {
    errors.clientId = 'clientId 不能为空。可以保留默认值 method-atlas。'
  } else if (/\s/.test(clientIdRaw.trim())) {
    errors.clientId = 'clientId 不能包含空白字符。'
  } else {
    normalized.clientId = clientIdRaw.trim()
  }

  for (const def of INIT_PARAMS) {
    if (def.kind === 'number') {
      const raw = values[def.key]
      const text = typeof raw === 'number' ? String(raw) : String(raw ?? '').trim()
      if (text === '') {
        if (def.required) errors[def.key] = `「${def.label}」不能为空，请输入数字。`
        continue
      }
      const value = Number(text)
      if (!Number.isFinite(value)) {
        errors[def.key] = `「${def.label}」必须是有限数字。`
        continue
      }
      if (def.integer && !Number.isInteger(value)) {
        errors[def.key] = `「${def.label}」必须是整数。`
        continue
      }
      if (def.min !== undefined && value < def.min) {
        errors[def.key] = `「${def.label}」不能小于 ${def.min}。`
        continue
      }
      if (def.max !== undefined && value > def.max) {
        errors[def.key] = `「${def.label}」不能大于 ${def.max}。`
        continue
      }
      normalized[def.key] = value
    } else if (def.kind === 'toggle') {
      normalized[def.key] = values[def.key] === true
    } else if (def.kind === 'select') {
      const raw = values[def.key]
      const text = String(raw)
      const allowed = def.options?.some((option) => option.value === text)
      if (!allowed) errors[def.key] = `「${def.label}」的取值不在可选范围内。`
    } else if (def.kind === 'text') {
      const raw = values[def.key]
      normalized[def.key] = typeof raw === 'string' ? raw.trim() : ''
    }
  }

  return { errors, normalized }
}

const SCENE_MODE_VALUES: Record<string, number> = { SCENE3D: 3, COLUMBUS_VIEW: 1, SCENE2D: 2 }
const SHADOW_MODE_VALUES: Record<string, number> = { DISABLED: 0, ENABLED: 1, CAST_ONLY: 2, RECEIVE_ONLY: 3 }
const MAP_MODE_2D_VALUES: Record<string, number> = { ROTATE: 0, INFINITE_SCROLL: 1 }

/** 把向导的原始值转成可直接交给 createMap 的选项（只包含可视化可配置字段）。 */
export function initValuesToCreateMapOptions(values: InitValues): CreateMapOptions {
  const { normalized } = validateInitValues(values)
  const config: Partial<MapConfig> = {}
  for (const def of CONFIG_PARAMS) {
    config[def.key.slice('config.'.length) as ConfigKey] = Number(normalized[def.key])
  }

  const viewerOptions: Record<string, unknown> = {}
  for (const def of VIEWER_PARAMS) {
    const key = def.key.slice('viewerOptions.'.length)
    const value = normalized[def.key]
    if (def.kind === 'toggle') {
      viewerOptions[key] = value === true
    } else if (def.kind === 'select') {
      if (value === false) viewerOptions[key] = false
      else if (typeof value === 'string') {
        if (key === 'sceneMode') viewerOptions[key] = SCENE_MODE_VALUES[value]
        else if (key === 'terrainShadows') viewerOptions[key] = SHADOW_MODE_VALUES[value]
        else if (key === 'mapMode2D') viewerOptions[key] = MAP_MODE_2D_VALUES[value]
      }
    } else if (def.kind === 'number') {
      if (value !== '') viewerOptions[key] = Number(value)
    } else if (def.kind === 'text') {
      if (typeof value === 'string' && value !== '') viewerOptions[key] = value
    }
  }

  return {
    container: 'map',
    clientId: String(normalized.clientId),
    cesiumBaseUrl: String(normalized.cesiumBaseUrl),
    config,
    viewerOptions: viewerOptions as NonNullable<CreateMapOptions['viewerOptions']>,
  }
}

function quote(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n')}'`
}

function codeNumber(value: InitValue | undefined): string {
  const num = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(num) ? String(num) : 'Number.NaN'
}

/** 按当前向导草稿生成可复制到业务工程的初始化代码。 */
export function generateInitCode(values: InitValues): string {
  const { errors, normalized } = validateInitValues(values)
  const lines: string[] = []
  const errorCount = Object.keys(errors).length
  if (errorCount > 0) lines.push(`// ⚠ 当前向导有 ${errorCount} 项需要修正，修正后这里会自动更新。`)
  lines.push(
    "import { createMap } from 'xingshu-sdk'",
    "import * as Cesium from 'cesium'",
    '',
    '// Demo 的默认底图与高程由 public/config.js 的 tile / elevation 注入；',
    '// 复制到业务工程后，可按需在上面的 createMap 中自行传入 baseLayer / terrainProvider。',
    '',
    'const map = await createMap({',
  )
  lines.push("  container: 'map',", `  clientId: ${quote(String(normalized.clientId ?? ''))},`, `  cesiumBaseUrl: ${quote(String(normalized.cesiumBaseUrl ?? '/cesium-static/'))},`)
  lines.push('  config: {')
  for (const def of CONFIG_PARAMS) {
    lines.push(`    ${def.key.slice('config.'.length)}: ${codeNumber(normalized[def.key])},`)
  }
  lines.push('  },', '  viewerOptions: {')

  for (const def of VIEWER_PARAMS) {
    if (def.kind === 'code') continue
    const key = def.key.slice('viewerOptions.'.length)
    const value = normalized[def.key]
    if (def.kind === 'toggle') {
      lines.push(`    ${key}: ${value === true},`)
    } else if (def.kind === 'select') {
      if (value === false) lines.push(`    ${key}: false,`)
      else if (typeof value === 'string') {
        if (key === 'sceneMode') lines.push(`    sceneMode: Cesium.SceneMode.${value},`)
        else if (key === 'terrainShadows') lines.push(`    terrainShadows: Cesium.ShadowMode.${value},`)
        else if (key === 'mapMode2D') lines.push(`    mapMode2D: Cesium.MapMode2D.${value},`)
      }
    } else if (def.kind === 'number') {
      if (value !== '') lines.push(`    ${key}: ${codeNumber(value)},`)
    } else if (def.kind === 'text') {
      if (typeof value === 'string' && value !== '') lines.push(`    ${key}: ${quote(value)},`)
    }
  }

  lines.push('  },', '})', '', '// createMap() resolve 后默认图层已就绪，可直接使用 map.layer / map.entity / map.camera 等模块。')
  return lines.join('\n')
}

/* ------------------------------------------------------------------ */
/* 初始化后的全部能力                                                  */
/* ------------------------------------------------------------------ */

export const INIT_CAPABILITIES: readonly InitCapabilityGroup[] = [
  {
    title: '内容与绘制',
    kicker: 'CONTENT',
    items: [
      { name: 'map.layer', label: '图层管理', description: '图层新增、读取、更新、删除、主图层、显隐、聚合与图层内对象查询。' },
      { name: 'map.entity', label: '实体注册表', description: '17 种实体的创建、读取、更新、显隐、迁移、删除与按图层查询。' },
      { name: 'map.primitive', label: 'Primitive 图元', description: '原生图元的创建、读取、更新、删除与批量清理。' },
      { name: 'map.tileset', label: '3D Tiles 瓦片', description: '3D Tiles 瓦片的加载、样式、CustomShader、裁剪平面、要素拾取、更新与移除，加载结果通过事件通知。' },
      { name: 'map.dataSource', label: '数据源', description: 'GeoJSON 等数据源的加载、要素查询、单要素显隐 / 重命名 / 移除。' },
      { name: 'map.raw', label: '原生绘制通道', description: '绕过注册表与图层，直接创建 Cesium 原生 Entity 的逃生通道。' },
    ],
  },
  {
    title: '场景与交互',
    kicker: 'SCENE & INPUT',
    items: [
      { name: 'map.imagery / map.terrain', label: '影像瓦片与地形', description: '读取、设置、更新、显隐与移除影像瓦片，设置与更新地形 provider。' },
      { name: 'map.skybox / map.lighting', label: '天空盒与光照', description: '天空盒读取 / 设置 / 更新；光照环境开关读取与切换。' },
      { name: 'map.atmosphere / map.fog / map.shadow', label: '大气、雾与阴影', description: '天空 / 地表 / 内容三组大气、原生距离雾与场景级阴影地图的读取和更新。' },
      { name: 'map.camera / map.clock', label: '相机与时钟', description: '相机读取、立即设置、飞行动画；时钟读取、设置、开始与暂停。' },
      { name: 'map.postProcess / map.sceneEvent', label: '后处理与场景事件', description: 'GLSL 后处理 stage 的增删改查、原生 FXAA / Bloom / HBAO / HDR；相机、场景、渲染等事件订阅。' },
      { name: 'map.mouseEvent / map.utils', label: '鼠标事件与坐标工具', description: '点击、移动、拾取、订阅管理；经纬高、笛卡尔与屏幕坐标互换。' },
      { name: 'map.getViewer()', label: '底层 Viewer', description: '拿到 Cesium.Viewer 逃生通道，可使用所有 Cesium 原生能力。' },
    ],
  },
  {
    title: '门面、生命周期与协作',
    kicker: 'CORE FACADE',
    items: [
      { name: 'map.getConfig() / map.setConfig()', label: '运行时配置', description: '读取当前的 5 个 MapConfig 字段，或在初始化后动态更新它们。' },
      { name: 'map.on / off / onAny / offAny', label: '全局事件总线', description: '订阅或退订任意 SDK 事件；onAny 不接收 sceneEvent 与 mouseEvent。' },
      { name: 'map.batch()', label: '变更批处理', description: '把同一批内容操作聚合成 batchAdd / batchRemove 消息。' },
      { name: 'map.onChange / offChange', label: '本端变更订阅', description: '订阅本端产生的可序列化内容变更，适合业务自行传输。' },
      { name: 'map.applyChange / applyChanges', label: '应用远端变更', description: '导入另一端的变更，默认不触发本端 onChange，可显式开启回环。' },
      { name: 'map.exportState / importState', label: '全量快照', description: '导出图层、实体与数据源要素状态；导入时整体校验后替换当前内容。' },
      { name: 'map.ready / isDestroyed / destroy', label: '就绪与销毁', description: 'ready() 兼容接口立即 resolve；isDestroyed() 检查状态；destroy() 释放全部资源。' },
    ],
  },
]
