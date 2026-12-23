import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type {
  TilesetClippingPlane,
  TilesetClippingPlanes,
  TilesetCustomShader,
  TilesetShaderLightingModel,
  TilesetShaderMode,
  TilesetShaderTranslucencyMode,
  TilesetShaderUniform,
  TilesetShaderUniformType,
  TilesetShaderVaryingType,
  TilesetStyle,
} from '../types/public'

/** Cesium3DTileStyle 构造函数实际读取的全部声明式字段（与 Cesium 1.148 对齐） */
const STYLE_KEYS = new Set([
  'show',
  'color',
  'pointSize',
  'pointOutlineColor',
  'pointOutlineWidth',
  'labelColor',
  'labelOutlineColor',
  'labelOutlineWidth',
  'labelStyle',
  'font',
  'labelText',
  'backgroundColor',
  'backgroundPadding',
  'backgroundEnabled',
  'scaleByDistance',
  'translucencyByDistance',
  'distanceDisplayCondition',
  'heightOffset',
  'anchorLineEnabled',
  'anchorLineColor',
  'image',
  'disableDepthTestDistance',
  'horizontalOrigin',
  'verticalOrigin',
  'labelHorizontalOrigin',
  'labelVerticalOrigin',
  'lineWidth',
  'meta',
  'defines',
])

const SHADER_KEYS = new Set([
  'mode',
  'lightingModel',
  'translucencyMode',
  'uniforms',
  'varyings',
  'vertexShaderText',
  'fragmentShaderText',
])

const CLIPPING_KEYS = new Set(['planes', 'enabled', 'unionClippingRegions', 'edgeColor', 'edgeWidth', 'modelMatrix'])

const UNIFORM_LENGTHS: Record<TilesetShaderUniformType, number> = {
  float: 1,
  int: 1,
  bool: 1,
  vec2: 2,
  vec3: 3,
  vec4: 4,
  ivec2: 2,
  ivec3: 3,
  ivec4: 4,
  mat2: 4,
  mat3: 9,
  mat4: 16,
}

const VARYING_TYPES = new Set<TilesetShaderVaryingType>(['float', 'vec2', 'vec3', 'vec4', 'mat2', 'mat3', 'mat4'])
const MODES = new Set<TilesetShaderMode>(['modifyMaterial', 'replaceMaterial'])
const TRANSLUCENCY_MODES = new Set<TilesetShaderTranslucencyMode>(['inherit', 'opaque', 'translucent'])
const LIGHTING_MODELS = new Set<TilesetShaderLightingModel>(['unlit', 'pbr'])
const GLSL_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

export interface TilesetVisualConfig {
  tileStyle?: TilesetStyle
  customShader?: TilesetCustomShader
  clippingPlanes?: TilesetClippingPlanes
}

interface TilesetVisualResources {
  style?: Cesium.Cesium3DTileStyle
  shader?: Cesium.CustomShader
  clippingPlanes?: Cesium.ClippingPlaneCollection
}

function assertObject(value: unknown, label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} 必须是对象`)
  }
}

function assertAllowedKeys(value: Record<string, unknown>, allowed: Set<string>, label: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw new TypeError(`${label} 不支持字段 "${key}"`)
  }
}

function readFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${label} 必须是有限数字`)
  }
  return value
}

function readPositiveInteger(value: unknown, label: string): number {
  const number = readFiniteNumber(value, label)
  if (!Number.isInteger(number) || number <= 0) throw new TypeError(`${label} 必须是正整数`)
  return number
}

function readNumberArray(value: unknown, length: number, label: string, integer = false): number[] {
  if (!Array.isArray(value) || value.length !== length) {
    throw new TypeError(`${label} 必须是长度为 ${length} 的数字数组`)
  }
  return value.map((item, index) => {
    const number = readFiniteNumber(item, `${label}[${index}]`)
    if (integer && !Number.isInteger(number)) throw new TypeError(`${label}[${index}] 必须是整数`)
    return number
  })
}

/** 校验并克隆 3D Tiles 声明式样式；未知字段与非法表达式在入口直接报错 */
export function normalizeTilesetStyle(input: unknown): TilesetStyle {
  if (input === null) throw new TypeError('tileset.tileStyle 必须是对象')
  const style = toJsonValue<TilesetStyle>(input, 'tileset.tileStyle')
  assertObject(style, 'tileset.tileStyle')
  assertAllowedKeys(style, STYLE_KEYS, 'tileset.tileStyle')
  try {
    // 只做声明式语法预检，不应用到任何 tileset；表达式错误会在构造阶段抛出。
    new Cesium.Cesium3DTileStyle(style)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new TypeError(`tileset.tileStyle 不是有效的 3D Tiles 样式: ${message}`)
  }
  return style
}

function normalizeUniform(input: unknown, label: string): TilesetShaderUniform {
  assertObject(input, label)
  assertAllowedKeys(input, new Set(['type', 'value']), label)
  if (typeof input.type !== 'string' || !(input.type in UNIFORM_LENGTHS)) {
    throw new TypeError(`${label}.type 必须是受支持的 GLSL uniform 类型`)
  }
  const type = input.type as TilesetShaderUniformType
  if (!('value' in input)) throw new TypeError(`${label} 缺少 value`)
  if (type === 'float' || type === 'int') {
    const value = readFiniteNumber(input.value, `${label}.value`)
    if (type === 'int' && !Number.isInteger(value)) throw new TypeError(`${label}.value 必须是整数`)
    return { type, value }
  }
  if (type === 'bool') {
    if (typeof input.value !== 'boolean') throw new TypeError(`${label}.value 必须是布尔值`)
    return { type, value: input.value }
  }
  const integer = type.startsWith('ivec')
  return { type, value: readNumberArray(input.value, UNIFORM_LENGTHS[type], `${label}.value`, integer) }
}

/** 校验并克隆 CustomShader；uniforms 使用可序列化的 { type, value } 描述 */
export function normalizeTilesetCustomShader(input: unknown): TilesetCustomShader {
  if (input === null) throw new TypeError('tileset.customShader 必须是对象')
  const source = toJsonValue<Record<string, unknown>>(input, 'tileset.customShader')
  assertObject(source, 'tileset.customShader')
  assertAllowedKeys(source, SHADER_KEYS, 'tileset.customShader')

  const result: TilesetCustomShader = {}
  if (source.mode !== undefined) {
    if (typeof source.mode !== 'string' || !MODES.has(source.mode as TilesetShaderMode)) {
      throw new TypeError('tileset.customShader.mode 必须是 modifyMaterial 或 replaceMaterial')
    }
    result.mode = source.mode as TilesetShaderMode
  }
  if (source.lightingModel !== undefined) {
    if (typeof source.lightingModel !== 'string' || !LIGHTING_MODELS.has(source.lightingModel as TilesetShaderLightingModel)) {
      throw new TypeError('tileset.customShader.lightingModel 必须是 unlit 或 pbr')
    }
    result.lightingModel = source.lightingModel as TilesetShaderLightingModel
  }
  if (source.translucencyMode !== undefined) {
    if (
      typeof source.translucencyMode !== 'string' ||
      !TRANSLUCENCY_MODES.has(source.translucencyMode as TilesetShaderTranslucencyMode)
    ) {
      throw new TypeError('tileset.customShader.translucencyMode 必须是 inherit/opaque/translucent')
    }
    result.translucencyMode = source.translucencyMode as TilesetShaderTranslucencyMode
  }

  for (const entry of ['vertexShaderText', 'fragmentShaderText'] as const) {
    const text = source[entry]
    if (text === undefined) continue
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new TypeError(`tileset.customShader.${entry} 必须是非空 GLSL 字符串`)
    }
    const main = entry === 'vertexShaderText' ? 'vertexMain' : 'fragmentMain'
    if (!new RegExp(`\\bvoid\\s+${main}\\s*\\(`).test(text)) {
      throw new TypeError(`tileset.customShader.${entry} 必须包含 void ${main}(...)`)
    }
    result[entry] = text
  }
  if (!result.vertexShaderText && !result.fragmentShaderText) {
    throw new TypeError('tileset.customShader 至少需要 vertexShaderText 或 fragmentShaderText')
  }

  if (source.uniforms !== undefined) {
    assertObject(source.uniforms, 'tileset.customShader.uniforms')
    const uniforms: Record<string, TilesetShaderUniform> = {}
    for (const [name, spec] of Object.entries(source.uniforms)) {
      if (!GLSL_IDENTIFIER.test(name) || name.startsWith('gl_') || name.startsWith('czm_')) {
        throw new TypeError(`tileset.customShader.uniforms 的 uniform 名 "${name}" 不是可用的 GLSL 标识符`)
      }
      uniforms[name] = normalizeUniform(spec, `tileset.customShader.uniforms.${name}`)
    }
    result.uniforms = uniforms
  }

  if (source.varyings !== undefined) {
    assertObject(source.varyings, 'tileset.customShader.varyings')
    const varyings: Record<string, TilesetShaderVaryingType> = {}
    for (const [name, type] of Object.entries(source.varyings)) {
      if (!GLSL_IDENTIFIER.test(name) || name.startsWith('gl_') || name.startsWith('czm_')) {
        throw new TypeError(`tileset.customShader.varyings 的 varying 名 "${name}" 不是可用的 GLSL 标识符`)
      }
      if (typeof type !== 'string' || !VARYING_TYPES.has(type as TilesetShaderVaryingType)) {
        throw new TypeError(`tileset.customShader.varyings.${name} 必须是 float/vec2/vec3/vec4/mat2/mat3/mat4`)
      }
      varyings[name] = type as TilesetShaderVaryingType
    }
    result.varyings = varyings
  }
  return result
}

function normalizeClippingPlane(input: unknown, label: string): TilesetClippingPlane {
  assertObject(input, label)
  assertAllowedKeys(input, new Set(['normal', 'distance']), label)
  assertObject(input.normal, `${label}.normal`)
  const normalKeys = new Set(['x', 'y', 'z'])
  assertAllowedKeys(input.normal, normalKeys, `${label}.normal`)
  const x = readFiniteNumber(input.normal.x, `${label}.normal.x`)
  const y = readFiniteNumber(input.normal.y, `${label}.normal.y`)
  const z = readFiniteNumber(input.normal.z, `${label}.normal.z`)
  const length = Math.hypot(x, y, z)
  if (length === 0) throw new TypeError(`${label}.normal 不能是零向量`)
  const distance = readFiniteNumber(input.distance, `${label}.distance`)
  // 平面方程 n·p + d = 0 两边同除 |n|，保持裁剪半空间不变。
  return {
    normal: { x: x / length, y: y / length, z: z / length },
    distance: distance / length,
  }
}

/** 校验并克隆裁剪平面集合；法线会被归一化，distance 同步按比例修正 */
export function normalizeTilesetClippingPlanes(input: unknown): TilesetClippingPlanes {
  if (input === null) throw new TypeError('tileset.clippingPlanes 必须是对象')
  const source = toJsonValue<Record<string, unknown>>(input, 'tileset.clippingPlanes')
  assertObject(source, 'tileset.clippingPlanes')
  assertAllowedKeys(source, CLIPPING_KEYS, 'tileset.clippingPlanes')
  if (!Array.isArray(source.planes)) throw new TypeError('tileset.clippingPlanes.planes 必须是数组')
  const result: TilesetClippingPlanes = {
    planes: source.planes.map((plane, index) => normalizeClippingPlane(plane, `tileset.clippingPlanes.planes[${index}]`)),
  }
  if (source.enabled !== undefined) {
    if (typeof source.enabled !== 'boolean') throw new TypeError('tileset.clippingPlanes.enabled 必须是布尔值')
    result.enabled = source.enabled
  }
  if (source.unionClippingRegions !== undefined) {
    if (typeof source.unionClippingRegions !== 'boolean') {
      throw new TypeError('tileset.clippingPlanes.unionClippingRegions 必须是布尔值')
    }
    result.unionClippingRegions = source.unionClippingRegions
  }
  if (source.edgeColor !== undefined) {
    if (typeof source.edgeColor !== 'string' || !Cesium.Color.fromCssColorString(source.edgeColor)) {
      throw new TypeError(`tileset.clippingPlanes.edgeColor 不是合法颜色值: ${String(source.edgeColor)}`)
    }
    result.edgeColor = source.edgeColor
  }
  if (source.edgeWidth !== undefined) {
    const width = readFiniteNumber(source.edgeWidth, 'tileset.clippingPlanes.edgeWidth')
    if (width < 0) throw new RangeError('tileset.clippingPlanes.edgeWidth 不能小于 0')
    result.edgeWidth = width
  }
  if (source.modelMatrix !== undefined) {
    result.modelMatrix = readNumberArray(source.modelMatrix, 16, 'tileset.clippingPlanes.modelMatrix')
  }
  return result
}

/** 从可选字段读取视觉配置；null/undefined 都表示未配置 */
export function normalizeTilesetVisualInput(input: {
  tileStyle?: unknown
  customShader?: unknown
  clippingPlanes?: unknown
}): TilesetVisualConfig {
  const result: TilesetVisualConfig = {}
  if (input.tileStyle !== undefined && input.tileStyle !== null) {
    result.tileStyle = normalizeTilesetStyle(input.tileStyle)
  }
  if (input.customShader !== undefined && input.customShader !== null) {
    result.customShader = normalizeTilesetCustomShader(input.customShader)
  }
  if (input.clippingPlanes !== undefined && input.clippingPlanes !== null) {
    result.clippingPlanes = normalizeTilesetClippingPlanes(input.clippingPlanes)
  }
  assertTilesetVisualCombination(result)
  return result
}

/** Cesium 明确说明同时设置 Cesium3DTileStyle 与 CustomShader 可能产生未定义行为，SDK 选择入口拒绝 */
export function assertTilesetVisualCombination(config: TilesetVisualConfig): void {
  if (config.tileStyle && config.customShader) {
    throw new TypeError('tileset.tileStyle 与 tileset.customShader 不能同时设置，请先清除其中一个')
  }
}

function toCesiumVaryingType(type: TilesetShaderVaryingType): Cesium.VaryingType {
  switch (type) {
    case 'float':
      return Cesium.VaryingType.FLOAT
    case 'vec2':
      return Cesium.VaryingType.VEC2
    case 'vec3':
      return Cesium.VaryingType.VEC3
    case 'vec4':
      return Cesium.VaryingType.VEC4
    case 'mat2':
      return Cesium.VaryingType.MAT2
    case 'mat3':
      return Cesium.VaryingType.MAT3
    case 'mat4':
      return Cesium.VaryingType.MAT4
  }
}

function toCesiumUniformType(type: TilesetShaderUniformType): Cesium.UniformType {
  switch (type) {
    case 'float':
      return Cesium.UniformType.FLOAT
    case 'int':
      return Cesium.UniformType.INT
    case 'bool':
      return Cesium.UniformType.BOOL
    case 'vec2':
      return Cesium.UniformType.VEC2
    case 'vec3':
      return Cesium.UniformType.VEC3
    case 'vec4':
      return Cesium.UniformType.VEC4
    case 'ivec2':
      return Cesium.UniformType.INT_VEC2
    case 'ivec3':
      return Cesium.UniformType.INT_VEC3
    case 'ivec4':
      return Cesium.UniformType.INT_VEC4
    case 'mat2':
      return Cesium.UniformType.MAT2
    case 'mat3':
      return Cesium.UniformType.MAT3
    case 'mat4':
      return Cesium.UniformType.MAT4
  }
}

function toCesiumUniformValue(spec: TilesetShaderUniform): unknown {
  if (spec.type === 'float' || spec.type === 'int' || spec.type === 'bool') return spec.value
  const value = spec.value as number[]
  switch (spec.type) {
    case 'vec2':
      return new Cesium.Cartesian2(value[0], value[1])
    case 'vec3':
      return new Cesium.Cartesian3(value[0], value[1], value[2])
    case 'vec4':
      return new Cesium.Cartesian4(value[0], value[1], value[2], value[3])
    case 'mat2':
      return Cesium.Matrix2.fromArray(value)
    case 'mat3':
      return Cesium.Matrix3.fromArray(value)
    case 'mat4':
      return Cesium.Matrix4.fromArray(value)
    default:
      // Cesium 的整数向量 uniform 直接接受对应长度的数组。
      return value
  }
}

function createCesiumCustomShader(config: TilesetCustomShader): Cesium.CustomShader {
  const uniforms: Record<string, { type: Cesium.UniformType; value: unknown }> = {}
  for (const [name, spec] of Object.entries(config.uniforms ?? {})) {
    uniforms[name] = { type: toCesiumUniformType(spec.type), value: toCesiumUniformValue(spec) }
  }
  const varyings: Record<string, Cesium.VaryingType> = {}
  for (const [name, type] of Object.entries(config.varyings ?? {})) {
    varyings[name] = toCesiumVaryingType(type)
  }
  const options: Record<string, unknown> = { uniforms, varyings }
  if (config.mode !== undefined) {
    options.mode =
      config.mode === 'replaceMaterial' ? Cesium.CustomShaderMode.REPLACE_MATERIAL : Cesium.CustomShaderMode.MODIFY_MATERIAL
  }
  if (config.lightingModel !== undefined) {
    options.lightingModel = config.lightingModel === 'unlit' ? Cesium.LightingModel.UNLIT : Cesium.LightingModel.PBR
  }
  if (config.translucencyMode !== undefined) {
    options.translucencyMode =
      config.translucencyMode === 'opaque'
        ? Cesium.CustomShaderTranslucencyMode.OPAQUE
        : config.translucencyMode === 'translucent'
          ? Cesium.CustomShaderTranslucencyMode.TRANSLUCENT
          : Cesium.CustomShaderTranslucencyMode.INHERIT
  }
  if (config.vertexShaderText !== undefined) options.vertexShaderText = config.vertexShaderText
  if (config.fragmentShaderText !== undefined) options.fragmentShaderText = config.fragmentShaderText
  return new Cesium.CustomShader(options as unknown as ConstructorParameters<typeof Cesium.CustomShader>[0])
}

function createCesiumClippingPlanes(config: TilesetClippingPlanes): Cesium.ClippingPlaneCollection {
  return new Cesium.ClippingPlaneCollection({
    planes: config.planes.map(
      (plane) => new Cesium.ClippingPlane(new Cesium.Cartesian3(plane.normal.x, plane.normal.y, plane.normal.z), plane.distance),
    ),
    ...(config.enabled !== undefined ? { enabled: config.enabled } : {}),
    ...(config.unionClippingRegions !== undefined ? { unionClippingRegions: config.unionClippingRegions } : {}),
    ...(config.edgeColor !== undefined ? { edgeColor: Cesium.Color.fromCssColorString(config.edgeColor) } : {}),
    ...(config.edgeWidth !== undefined ? { edgeWidth: config.edgeWidth } : {}),
    ...(config.modelMatrix !== undefined ? { modelMatrix: Cesium.Matrix4.fromArray(config.modelMatrix) } : {}),
  })
}

function createTilesetVisualResources(config: TilesetVisualConfig): TilesetVisualResources {
  let shader: Cesium.CustomShader | undefined
  let clippingPlanes: Cesium.ClippingPlaneCollection | undefined
  try {
    if (config.customShader) shader = createCesiumCustomShader(config.customShader)
    if (config.clippingPlanes) clippingPlanes = createCesiumClippingPlanes(config.clippingPlanes)
    const style = config.tileStyle ? new Cesium.Cesium3DTileStyle(config.tileStyle) : undefined
    return { style, shader, clippingPlanes }
  } catch (error) {
    if (shader && !shader.isDestroyed()) shader.destroy()
    if (clippingPlanes && !clippingPlanes.isDestroyed()) clippingPlanes.destroy()
    throw error
  }
}

/** 原地替换视觉配置；先完成全部新对象创建，成功后才触碰现有 tileset */
export function applyTilesetVisualConfig(tileset: Cesium.Cesium3DTileset, config: TilesetVisualConfig): void {
  const next = createTilesetVisualResources(config)
  const previousShader = tileset.customShader
  try {
    tileset.style = next.style
    tileset.customShader = next.shader
    // ClippingPlaneCollection 的 setter 会自动销毁旧的集合，不能重复 destroy。
    // Cesium 运行时允许赋 undefined 清除裁剪，类型声明未体现该分支。
    tileset.clippingPlanes = next.clippingPlanes as Cesium.ClippingPlaneCollection
  } catch (error) {
    if (next.shader && !next.shader.isDestroyed()) next.shader.destroy()
    throw error
  }
  if (previousShader && previousShader !== next.shader && !previousShader.isDestroyed()) {
    previousShader.destroy()
  }
}

/** 在销毁 tileset 之前释放其不归 tileset 所有的 CustomShader */
export function destroyTilesetShader(tileset: Cesium.Cesium3DTileset): void {
  const shader = tileset.customShader
  if (!shader) return
  tileset.customShader = undefined
  if (!shader.isDestroyed()) shader.destroy()
}

/** 管理器和类型定义共用的正整数校验（拾取 limit 等） */
export function readTilesetPositiveInteger(value: unknown, label: string): number {
  return readPositiveInteger(value, label)
}
