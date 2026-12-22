export type DemoTone = 'cyan' | 'violet' | 'amber'

/** 一个入参（含嵌套字段）的展示模型。 */
export interface ParamDoc {
  /** 字段名，例如 options.style.pixelSize */
  name: string
  /** TypeScript 类型文本 */
  type: string
  /** 参数含义与行为说明 */
  description: string
  required?: boolean
  /** 不传时的默认行为 */
  defaultValue?: string
}

/** 一个可独立运行的方法示例，id 即完整方法路径。 */
export interface MethodSeed {
  /** 完整路径，例如 map.entity.point.add 或 map.layer.add */
  id: string
  /** 实际调用签名，例如 map.entity.point(options): string */
  signature: string
  /** 中文短标题，例如 创建点 */
  title: string
  /** 方法详情区的一句话摘要 */
  summary: string
  description: string
  /** 返回值类型与含义 */
  returns: string
  /** 全部入参字段（含嵌套字段） */
  params: ParamDoc[]
  /** 本示例覆盖的使用场景 */
  scenarios: string[]
  /** 可在代码实验室直接运行的 JavaScript */
  code: string
}

/** 四级目录中的第三级：一个实体类型命名空间，例如 map.entity.point。 */
export interface EntityGroupSeed {
  id: string
  access: string
  label: string
  summary: string
  methods: MethodSeed[]
}

/** 四级目录中的第二级：一个 map 挂载模块，例如 map.entity。 */
export interface ModuleSeed {
  id: string
  access: string
  className: string
  label: string
  summary: string
  /** 扁平模块（如 map.layer）直接挂方法叶子 */
  methods?: MethodSeed[]
  /** 命名空间模块（如 map.entity）先按实体类型分组，再挂方法叶子 */
  groups?: EntityGroupSeed[]
}

export interface CategorySeed {
  id: string
  title: string
  kicker: string
  subtitle: string
  tone: DemoTone
  modules: ModuleSeed[]
}

export interface DemoMethod extends MethodSeed {
  /** 全局序号，例如 001 */
  index: string
  categoryId: string
  categoryTitle: string
  categoryTone: DemoTone
  moduleId: string
  moduleAccess: string
  moduleClassName: string
  moduleLabel: string
  groupId?: string
  groupAccess?: string
  groupLabel?: string
  groupIndex?: string
}

export interface DemoGroup extends Omit<EntityGroupSeed, 'methods'> {
  id: string
  index: string
  methods: DemoMethod[]
}

export interface DemoModule extends Omit<ModuleSeed, 'groups' | 'methods'> {
  id: string
  index: string
  methods: DemoMethod[]
  groups: DemoGroup[]
  methodCount: number
}

export interface DemoCategory extends Omit<CategorySeed, 'modules'> {
  index: string
  modules: DemoModule[]
  methodCount: number
}
