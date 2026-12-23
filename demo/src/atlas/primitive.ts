import { withStage } from './core'
import type { EntityGroupSeed, MethodSeed, ParamDoc } from './types'
import { addBodyFromKit, buildEntityOpsMethods, type EntityOpsKit } from './entity-ops'
import { getPrimitiveKit, PRIMITIVE_KITS } from './primitive-kits'
import { ENTITY_ADD_METHODS, PARTICLE_CALLBACK_METHOD } from './entity'
import { POINT_METHODS } from './point'

/**
 * Primitive 方法目录：17 个 primitive:* 类型都提供与 entity 相同的通用方法集
 * （add / update / get / has / listByLayer / setSelfVisible / changeLayer / remove，
 * particleSystem 另有 setParticleUpdateCallback）。
 * 由于 PrimitiveManager 的创建入口是 map.primitive.<type>(options)，四级的 .add 仍表示「创建」。
 */

type AllowedStyle = 'all' | readonly string[]

const POINT_STYLE = [
  'pixelSize',
  'color',
  'outlineColor',
  'outlineWidth',
  'heightReference',
  'disableDepthTestDistance',
  'scaleByDistance',
  'distanceDisplayCondition',
]

const POLYGON_STYLE = [
  'fill',
  'fillColor',
  'outline',
  'outlineColor',
  'outlineWidth',
  'height',
  'extrudedHeight',
  'heightReference',
  'perPositionHeight',
]

const ALLOWED_STYLE_FIELDS: Record<string, AllowedStyle> = {
  point: POINT_STYLE,
  polyline: ['width', 'color', 'clampToGround', 'distanceDisplayCondition'],
  polygon: POLYGON_STYLE,
  billboard: 'all',
  label: 'all',
  model: 'all',
  box: ['dimensions', 'color', 'outline', 'outlineColor', 'outlineWidth', 'heightReference', 'orientation'],
  cylinder: ['length', 'topRadius', 'bottomRadius', 'color', 'outline', 'outlineColor', 'outlineWidth', 'heightReference', 'orientation'],
  ellipse: [
    'semiMajorAxis',
    'semiMinorAxis',
    'height',
    'extrudedHeight',
    'rotation',
    'fill',
    'fillColor',
    'outline',
    'outlineColor',
    'outlineWidth',
    'heightReference',
  ],
  ellipsoid: ['radii', 'color', 'outline', 'outlineColor', 'outlineWidth', 'heightReference', 'orientation'],
  corridor: ['width', 'height', 'extrudedHeight', 'fill', 'fillColor', 'outline', 'outlineColor', 'outlineWidth', 'heightReference'],
  rectangle: [
    'coordinates',
    'height',
    'extrudedHeight',
    'rotation',
    'fill',
    'fillColor',
    'outline',
    'outlineColor',
    'outlineWidth',
    'heightReference',
  ],
  wall: ['maximumHeights', 'minimumHeights', 'fill', 'fillColor', 'outline', 'outlineColor', 'outlineWidth'],
  polylineVolume: ['shape', 'fill', 'fillColor', 'outline', 'outlineColor', 'outlineWidth'],
  plane: ['dimensions', 'normal', 'color', 'outline', 'outlineColor', 'outlineWidth', 'orientation'],
  path: 'all',
  particleSystem: 'all',
}

const HEIGHT_NONE_ONLY = new Set(['point', 'box', 'cylinder', 'ellipsoid'])
const HEIGHT_GROUND = new Set(['polygon', 'ellipse', 'corridor', 'rectangle'])
const OUTLINE_WIDTH_IGNORED = new Set([
  'box',
  'cylinder',
  'polygon',
  'ellipse',
  'ellipsoid',
  'corridor',
  'rectangle',
  'wall',
  'polylineVolume',
  'plane',
])
const FILL_ONLY_TRUE = new Set(['polygon', 'ellipse', 'corridor', 'rectangle', 'wall', 'polylineVolume'])

function styleDocFor(key: string, field: string, original: ParamDoc): ParamDoc {
  if (field === 'heightReference' && HEIGHT_NONE_ONLY.has(key)) {
    return {
      ...original,
      description: `仅支持 'none'；primitive:${key} 传入 clampToGround / relativeToGround 会抛 TypeError。`,
      defaultValue: "'none'",
    }
  }
  if (field === 'heightReference' && HEIGHT_GROUND.has(key)) {
    return {
      ...original,
      description: "仅支持 'none' 或 'clampToGround'；relativeToGround 会抛 TypeError；贴地时必须同时关闭 outline。",
      defaultValue: "'none'",
    }
  }
  if (field === 'outlineWidth' && OUTLINE_WIDTH_IGNORED.has(key)) {
    return { ...original, description: 'primitive 几何体的描边宽度暂不生效，由 Cesium 默认线宽渲染。' }
  }
  if (field === 'fill' && FILL_ONLY_TRUE.has(key)) {
    return {
      ...original,
      description: `primitive:${key} 只支持填充：fill 只能为 true，传 false 会抛 TypeError（没有纯描边模式）。`,
      defaultValue: 'true',
    }
  }
  return original
}

function primitiveAddParams(key: string, source: ParamDoc[]): ParamDoc[] {
  const allowed = ALLOWED_STYLE_FIELDS[key] ?? 'all'
  const result: ParamDoc[] = []
  for (const item of source) {
    if (item.name.startsWith('options.style.')) {
      const field = item.name.slice('options.style.'.length)
      if (allowed !== 'all' && !allowed.includes(field)) continue
      result.push(styleDocFor(key, field, item))
    } else {
      result.push(item)
    }
  }
  return result
}

const PRIMITIVE_RESTRICTIONS: Record<string, string> = {
  point: 'primitive:point 限制：heightReference 只接受 none；其余 7 个 PointStyle 字段都可用（含 scaleByDistance / distanceDisplayCondition）。',
  polyline: 'primitive:polyline 限制：不支持 depthFailMaterial / zIndex（传入会抛 TypeError），也没有 outlineWidth。',
  polygon:
    'primitive:polygon 限制：不支持 fill:false（没有纯描边模式）；heightReference 只支持 none / clampToGround，贴地时不能开启 outline；outlineWidth 暂不生效。',
  box: 'primitive:box 限制：heightReference 只接受 none；outlineWidth 暂不生效。',
  cylinder: 'primitive:cylinder 限制：heightReference 只接受 none；outlineWidth 暂不生效。',
  ellipse:
    'primitive:ellipse 限制：不支持 fill:false；heightReference 只支持 none / clampToGround，贴地时不能开启 outline；outlineWidth 暂不生效。',
  ellipsoid: 'primitive:ellipsoid 限制：heightReference 只接受 none；outlineWidth 暂不生效。',
  corridor:
    'primitive:corridor 限制：不支持 fill:false；heightReference 只支持 none / clampToGround，贴地时不能开启 outline；outlineWidth 暂不生效。',
  rectangle:
    'primitive:rectangle 限制：不支持 fill:false；heightReference 只支持 none / clampToGround，贴地时不能开启 outline；outlineWidth 暂不生效。',
  wall: 'primitive:wall 限制：只支持填充，不能传 fill:false；outlineWidth 暂不生效。',
  polylineVolume: 'primitive:polylineVolume 限制：只支持填充，不能传 fill:false；outlineWidth 暂不生效。',
  plane: 'primitive:plane 限制：outlineWidth 暂不生效；plane 没有 fill 字段，始终绘制填充面。',
  billboard: 'primitive:billboard 与 entity 版同形，BillboardStyle 全字段可用。',
  label: 'primitive:label 使用 LabelCollection，LabelStyle 全字段可用（含文字 outlineColor / outlineWidth）。',
  model:
    'primitive:model 使用原生 Cesium.Model 异步加载：创建同步返回 id，成功触发 primitive:ready、失败触发 primitive:error；ModelStyle 全字段可用。',
  path: 'primitive:path 与 entity:path 共用实现，仅 type 改为 primitive:path；不参与同步与 exportState。',
  particleSystem:
    'primitive:particleSystem 与 entity:particleSystem 共用实现，仅 type 改为 primitive:particleSystem；支持 setParticleUpdateCallback，不参与同步与 exportState。',
}

/** 把由 entity 版工厂生成的文本 / 方法描述切换到 primitive 管线。 */
function primitiveText(text: string): string {
  return text
    .replaceAll('map.entity.', 'map.primitive.')
    .replaceAll('entity:', 'primitive:')
    .replaceAll('EntityType', 'PrimitiveType')
}

function primitiveCode(code: string): string {
  // 生成的代码用 atlas- 前缀的 id；primitive 版统一加 atlas-primitive-，避免与 entity 示例同名
  return primitiveText(code).replaceAll('atlas-', 'atlas-primitive-')
}

function translateMethod(seed: MethodSeed): MethodSeed {
  return {
    ...seed,
    id: primitiveText(seed.id),
    signature: primitiveText(seed.signature),
    title: primitiveText(seed.title),
    summary: primitiveText(seed.summary),
    description: primitiveText(seed.description),
    returns: primitiveText(seed.returns),
    params: seed.params.map((item) => ({
      ...item,
      name: primitiveText(item.name),
      type: primitiveText(item.type),
      description: primitiveText(item.description),
      ...(item.defaultValue === undefined ? {} : { defaultValue: primitiveText(item.defaultValue) }),
    })),
    scenarios: seed.scenarios.map(primitiveText),
    code: primitiveCode(seed.code),
  }
}

function sourceAddSeed(key: string): MethodSeed {
  if (key === 'point') {
    const seed = POINT_METHODS.find((item) => item.id === 'map.entity.point.add')
    if (!seed) throw new Error('缺少 map.entity.point.add 的入参文档')
    return seed
  }
  const seed = ENTITY_ADD_METHODS.find((item) => item.id === `map.entity.${key}.add`)
  if (!seed) throw new Error(`缺少 map.entity.${key}.add 的入参文档`)
  return seed
}

function createPrimitiveAddSeed(kit: EntityOpsKit): MethodSeed {
  const source = sourceAddSeed(kit.key)
  const restriction = PRIMITIVE_RESTRICTIONS[kit.key] ?? ''
  const entityStyleSeed: MethodSeed = {
    id: `map.entity.${kit.key}.add`,
    signature: `map.entity.${kit.key}(options): string`,
    title: `创建 Primitive ${kit.label}`,
    summary: `用 map.batch 一次批量绘制 7 个不同颜色 / 位置 / 样式的 ${kit.label} + 1 个隐藏对照，覆盖 primitive:${kit.key} 管线的全部可用样式字段。`,
    description:
      `通过 map.primitive.${kit.key}(options) 创建 type 为 primitive:${kit.key} 的对象。示例把 7 个不同颜色 / 位置 / 样式的对象与 1 个隐藏对照放进一次 map.batch，全部铺在 ORIGIN 附近的 4×2 网格上；map.batch 会把这一批 add 聚合成 batchAdd 事件。每个对象旁的中文 label 说明它突出的字段，下方参数表只列出该 Primitive 管线真正接受并生效的字段。${restriction}`,
    returns: source.returns,
    params: primitiveAddParams(kit.key, source.params),
    scenarios: ['map.batch 一次批量创建', '7 种颜色 / 位置 / 样式 + 1 个隐藏对照', ...source.scenarios.slice(2)],
    code: withStage(addBodyFromKit(kit, { batch: true }), 6000, -52),
  }
  return translateMethod(entityStyleSeed)
}

export const PRIMITIVE_GROUPS: EntityGroupSeed[] = PRIMITIVE_KITS.map((kit) => {
  const methods: MethodSeed[] = [createPrimitiveAddSeed(kit), ...buildEntityOpsMethods(kit).map(translateMethod)]
  if (kit.key === 'particleSystem') methods.push(translateMethod(PARTICLE_CALLBACK_METHOD))
  return {
    id: `primitive:${kit.key}`,
    access: `map.primitive.${kit.key}`,
    label: kit.label,
    summary: `${kit.label} Primitive 的方法全集：add 用 map.batch 一次批量绘制 7 种颜色 / 位置 / 样式 + 1 个隐藏对照；update / get / has / listByLayer / setSelfVisible / changeLayer / remove 与 entity 版逐一对应。`,
    methods,
  }
})

export function getPrimitiveGroup(key: string): EntityGroupSeed {
  const group = PRIMITIVE_GROUPS.find((item) => item.id === `primitive:${key}`)
  if (!group) throw new Error(`缺少 primitive 类型的方法目录：${key}`)
  return group
}

export { getPrimitiveKit }
