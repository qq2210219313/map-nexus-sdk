import { param, withStage } from './core'
import type { MethodSeed } from './types'

/**
 * 实体通用方法（update / get / has / listByLayer / setSelfVisible / changeLayer / remove）
 * 的演示工厂。17 个实体类型共用同一套方法集，每种类型只提供自己的
 * 「多样式变体目录 + 绘制助手 + 更新剧本」，其余方法由这里统一生成，
 * 保证目录顺序、签名、入参文档和地图观感完全一致。
 */

type GeometryKind = 'position' | 'positions' | 'samples' | 'none'

export interface EntityVariant {
  /** id 后缀，例如 width → atlas-polyline-width */
  key: string
  /** 地图上中文标签的文案（可用 \n 换行） */
  note: string
  /** 追加到 draw 的样式对象片段（与助手内的基础样式合并） */
  style: string
}

export interface EntityOpsKit {
  key: string
  label: string
  /** style 类型名称，用于入参文档 */
  styleName: string
  geometry: GeometryKind
  /** JS 绘制助手：const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => { ... } */
  helper: string
  /** 8 个变体：前 7 个可见，第 8 个在 add 示例里传入 selfVisible:false 作为隐藏对照 */
  variants: EntityVariant[]
  /** 第八个变体（隐藏对照）的样式与标签 */
  hiddenStyle: string
  /** update 示例主体（不含绘制助手，生成时会拼上 helper 与 withStage） */
  updateBody: string
  updateSummary: string
  updateScenarios: string[]
  /** get 示例里追加的读回日志（可多行），可直接使用变量 typed */
  getLogs: string
}

const STAGE_HEIGHT = 6000
const STAGE_PITCH = -52

/** add 及各类通用方法的网格：4 列 × 2 行（列距给中文标签留出空间） */
const COLS = [-0.019, -0.0065, 0.0065, 0.019]
const ROWS = [0.015, -0.014]

/** 估算标签文本宽度：中日韩字符按 12px、ASCII 按 7px 计。 */
function noteWidth(text: string): number {
  let width = 0
  for (const ch of text) width += (ch.codePointAt(0) ?? 0) > 0xff ? 12 : 7
  return width
}

/** 按列宽自动折行，避免同屏多个中文标签互相压住。 */
function wrapNote(text: string, maxWidth = 112): string {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    // 英文标识符 / 数字 / 符号串保持完整，中文逐字断行
    const tokens = paragraph.match(/[A-Za-z0-9_./#+:@%×°–—-]+|\s+|./gu) ?? []
    let line = ''
    let width = 0
    for (const token of tokens) {
      const tokenWidth = noteWidth(token)
      if (width + tokenWidth > maxWidth && line.trim().length > 0) {
        lines.push(line.trimEnd())
        line = token.trimStart()
        width = noteWidth(line)
      } else {
        line += token
        width += tokenWidth
      }
    }
    lines.push(line.trimEnd())
  }
  return lines.join('\n')
}

/** 把 update 主体里 draw(a/b/c/d, '标签', …) 的标签也按列宽折行，并给底部总结标签留出空间。 */
function wrapUpdateBody(body: string): string {
  const wrapped = body.replace(/draw\(([abcd]), '((?:[^'\\]|\\.)*)'/g, (match, variable: string, text: string) => {
    const next = wrapNote(text).replace(/\n/g, '\\n')
    return `draw(${variable}, '${next}'`
  })
  return wrapped.replace(/(caption\('atlas-[^']+-up-tag', [^,]+, 0, )-0\.0\d+/, '$1-0.030')
}

function callDraw(
  id: string,
  note: string,
  dx: number,
  dy: number,
  style: string,
  extra?: string,
  tint?: string,
): string {
  // 变体样式里可用 __DX__ / __DY__ 引用当前网格单元坐标（生成时替换为数字）
  const resolvedStyle = style.replaceAll('__DX__', String(dx)).replaceAll('__DY__', String(dy))
  const args = [JSON.stringify(id), JSON.stringify(wrapNote(note)), String(dx), String(dy), resolvedStyle]
  if (tint !== undefined) args.push(extra ?? '{}', JSON.stringify(tint))
  else if (extra !== undefined) args.push(extra)
  return `draw(${args.join(', ')})`
}

function variantList(kit: EntityOpsKit): EntityVariant[] {
  if (kit.variants.length !== 7) throw new Error(`${kit.key} 的 add 变体数量必须是 7`)
  return kit.variants
}

/** add：7 个可见变体 + 第 8 个隐藏对照，铺满 4×2 网格；batch 时全部放进一次 map.batch */
export function addBodyFromKit(kit: EntityOpsKit, options: { batch?: boolean } = {}): string {
  const batch = options.batch === true
  const variants = variantList(kit)
  const lines: string[] = [kit.helper.trimEnd(), '']
  const put = (line: string): void => {
    lines.push(batch ? (line ? `  ${line}` : '') : line)
  }
  lines.push(
    batch
      ? '// 一次性批量创建：7 个不同颜色 / 位置 / 样式的对象放进一次 map.batch，变更消息会聚合成 batchAdd'
      : '// 8 个同类型对象：前 7 个覆盖不同样式字段，最后 1 个 selfVisible=false 用来对照',
  )
  if (batch) lines.push('map.batch(() => {')
  variants.forEach((variant, index) => {
    put(
      callDraw(
        `atlas-${kit.key}-${variant.key}`,
        variant.note,
        COLS[index % 4]!,
        ROWS[Math.floor(index / 4)]!,
        variant.style,
      ),
    )
  })
  const hidden = variants[6]!
  put(
    callDraw(
      `atlas-${kit.key}-hidden`,
      '已隐藏：selfVisible false\n图层与对象计数仍保留',
      COLS[3]!,
      ROWS[1]!,
      kit.hiddenStyle,
      '{ selfVisible: false }',
      '#ffc9e9',
    ),
  )
  if (batch) lines.push('})')
  lines.push('')
  lines.push(`log('已创建 ${kit.label} 示例：7 个不同样式的可见对象 + 1 个 selfVisible=false 隐藏对照')`)
  lines.push(`log('首个变体 style=' + JSON.stringify(map.entity.get('atlas-${kit.key}-${variants[0]!.key}').style))`)
  lines.push(`log('隐藏对象 selfVisible=' + map.entity.get('atlas-${kit.key}-hidden').selfVisible)`)
  return lines.join('\n')
}

function updateMethod(kit: EntityOpsKit): MethodSeed {
  const geometryParam =
    kit.geometry === 'position'
      ? param('patch.position', 'PositionInput', '新坐标；只更新位置时其余字段保持不变。')
      : kit.geometry === 'positions'
        ? param('patch.positions', 'PositionInput[]', '整组替换坐标序列（不是逐点合并）。')
        : kit.geometry === 'samples'
          ? param('patch.samples', 'TimePositionSampleInput[]', '整组替换轨迹采样（time + position）。')
          : undefined
  return {
    id: `map.entity.${kit.key}.update`,
    signature: `map.entity.update(id, patch) / map.entity.update(id, '${kit.key}', patch)`,
    title: `更新${kit.label}`,
    summary: kit.updateSummary,
    description:
      kit.geometry === 'none'
        ? `示例一次创建 4 个基准${kit.label}，再分别用 update 逐一修改：① 更新 style 内的 coordinates（${kit.label} 没有 position，几何坐标也在 style 里）；② 拉伸/换色；③ 三参类型重载写 meta；④ 再次改样式验证新 patch 会覆盖旧样式。style 是整块替换，未被新 patch 覆盖的字段回默认值；下方参数表列出全部可用补丁字段。`
        : `示例一次创建 4 个基准${kit.label}，再分别用 update 逐一修改：① 只替换 ${kit.geometry === 'position' ? 'position' : kit.geometry === 'positions' ? 'positions' : 'samples'}；② 只替换 style；③ 三参类型重载同时替换几何、style 并写 meta；④ 对同一个对象再次 update 覆盖上一次样式。style 是整块替换，未被新 patch 覆盖的字段回默认值；下方参数表列出全部可用补丁字段。`,
    returns: 'void。更新成功后可立即 get 读回，事件总线会发出 entity:update。',
    params: [
      param('id', 'string', '要更新的对象 id。', true),
      param(
        'patchOrType',
        'EntityUpdatePatch | EntityType',
        `二参重载中传 patch；三参重载中传实体类型，如 entity:${kit.key}，用于类型推断与运行时校验。`,
        true,
      ),
      param('patch', 'EntityUpdatePatch', '三参重载中的更新补丁；二参重载时就是第二个参数。', true),
      ...(geometryParam ? [geometryParam] : []),
      param(
        'patch.style',
        kit.styleName,
        '整块替换样式（不是浅合并）；必须重复该类型的必填字段，未写的字段会回默认。',
      ),
      param('patch.meta', 'JsonValue', '替换业务元数据；传 null 可清空。'),
    ],
    scenarios: kit.updateScenarios,
    code: withStage(`${kit.helper.trimEnd()}\n\n${wrapUpdateBody(kit.updateBody).trimEnd()}`, STAGE_HEIGHT, STAGE_PITCH),
  }
}

function getMethod(kit: EntityOpsKit): MethodSeed {
  const picked = kit.variants.slice(0, 4)
  const ids = picked.map((variant) => `atlas-${kit.key}-get-${variant.key}`)
  const lines: string[] = [kit.helper.trimEnd(), '']
  lines.push(`// 同屏 4 个不同样式的${kit.label}，用两种 get 重载读回`)
  picked.forEach((variant, index) => {
    lines.push(callDraw(ids[index]!, variant.note, COLS[index]!, 0.012, variant.style))
  })
  lines.push('')
  lines.push(`const anyInfo = map.entity.get(${JSON.stringify(ids[0]!)})`)
  lines.push(`const typed = map.entity.get(${JSON.stringify(ids[1]!)}, 'entity:${kit.key}')`)
  lines.push("const missing = map.entity.get('atlas-does-not-exist')")
  lines.push("log('id=' + anyInfo.id + '，type=' + typed.type + '，layerId=' + typed.layerId)")
  lines.push(kit.getLogs.trimEnd())
  lines.push("log('不存在的 id → ' + missing)")
  lines.push(
    `caption('atlas-${kit.key}-get-tag', 'get 返回描述模型（克隆）；不存在的 id 返回 null', 0, -0.016, '#d5f8ff')`,
  )
  return {
    id: `map.entity.${kit.key}.get`,
    signature: 'map.entity.get(id, type?): EntityInfo | null',
    title: `读取${kit.label}`,
    summary: `一次创建 4 个不同样式的${kit.label}，分别用无类型与 entity:${kit.key} 重载读取，并检查不存在的 id 返回 null。`,
    description: `get 返回描述模型而不是 Cesium 原生对象：包含 id、type、layerId、${kit.geometry === 'position' ? 'position' : kit.geometry === 'positions' ? 'positions' : kit.geometry === 'samples' ? 'samples' : 'style'}、style、selfVisible、meta。示例先绘制 4 个不同样式的${kit.label}，再用 get(id) 与 get(id, 'entity:${kit.key}') 读取其中两个并把关键字段打到日志；传入 entity:${kit.key} 可以把 style 类型收窄为 ${kit.styleName}。不存在的 id 返回 null 而不是抛错。`,
    returns: `EntityInfo<${kit.styleName}> | null — 命中时返回克隆后的描述对象，否则为 null。`,
    params: [
      param('id', 'string', '要查询的对象 id。', true),
      param(
        'type',
        'EntityType',
        `可选的类型收窄；传 entity:${kit.key} 时返回值的 style 被推断为 ${kit.styleName}。`,
        false,
        '不限定类型',
      ),
    ],
    scenarios: ['按 id 读取', `带 entity:${kit.key} 类型推断`, '返回描述模型而非 Cesium 对象', '不存在的 id 返回 null', '4 种样式同屏对照'],
    code: withStage(lines.join('\n'), STAGE_HEIGHT, STAGE_PITCH),
  }
}

function hasMethod(kit: EntityOpsKit): MethodSeed {
  const picked = kit.variants.slice(0, 3)
  const ids = [`atlas-${kit.key}-has-keep-1`, `atlas-${kit.key}-has-drop`, `atlas-${kit.key}-has-keep-2`]
  const lines: string[] = [kit.helper.trimEnd(), '']
  picked.forEach((variant, index) => {
    lines.push(callDraw(ids[index]!, variant.note, -0.014 + index * 0.014, 0.012, variant.style))
  })
  lines.push('')
  lines.push(`log('创建后 has(keep-1)=' + map.entity.has(${JSON.stringify(ids[0]!)}) + '，has(drop)=' + map.entity.has(${JSON.stringify(ids[1]!)}) + '，has(keep-2)=' + map.entity.has(${JSON.stringify(ids[2]!)}))`)
  lines.push(`map.entity.remove(${JSON.stringify(ids[1]!)})`)
  lines.push(`log('remove 后 has(drop)=' + map.entity.has(${JSON.stringify(ids[1]!)}) + '，两侧对照仍为 true')`)
  lines.push("log('从未创建的 has(unknown)=' + map.entity.has('atlas-never-created'))")
  lines.push(
    `caption('atlas-${kit.key}-has-tag', 'remove 后 has 返回 false；同一图层的另外两个对象仍为 true', 0, -0.016, '#ffc9e9')`,
  )
  return {
    id: `map.entity.${kit.key}.has`,
    signature: 'map.entity.has(id): boolean',
    title: `判断${kit.label}是否存在`,
    summary: `绘制 3 个不同样式的${kit.label}，验证存在、删除后、从未创建三种状态，以及删除一个不影响其余对象。`,
    description: `has 是 O(1) 的存在性判断，不会像 get 一样返回对象。示例先创建 3 个不同样式的${kit.label}并断言三者都为 true，删除中间的 drop 后 has 变为 false、get 返回 null，左右两个对照对象仍保持 true；从未创建的 id 也返回 false。`,
    returns: 'boolean — 注册表中存在该 id 时为 true，否则为 false。',
    params: [param('id', 'string', '待检查的对象 id。', true)],
    scenarios: ['创建后为 true', 'remove 后为 false', '从未创建的 id 为 false', '跨类型共享 id 空间', '删除不影响同类型对照对象'],
    code: withStage(lines.join('\n'), STAGE_HEIGHT, STAGE_PITCH),
  }
}

function listByLayerMethod(kit: EntityOpsKit): MethodSeed {
  const v = kit.variants
  const lines: string[] = [kit.helper.trimEnd(), '']
  lines.push("const extra = map.layer.add({ id: 'atlas-" + kit.key + "-list-layer', name: '查询示例附加层' })")
  lines.push('const main = map.layer.getMain()')
  lines.push('')
  lines.push(`// 主图层：3 个${kit.label}（meta.atlas = main）`)
  lines.push(callDraw(`atlas-${kit.key}-list-main-1`, v[0]!.note, -0.021, 0.013, v[0]!.style, "{ meta: { atlas: 'main' } }"))
  lines.push(callDraw(`atlas-${kit.key}-list-main-2`, v[1]!.note, -0.007, 0.013, v[1]!.style, "{ meta: { atlas: 'main' } }"))
  lines.push(callDraw(`atlas-${kit.key}-list-main-3`, v[2]!.note, 0.007, 0.013, v[2]!.style, "{ meta: { atlas: 'main' } }"))
  lines.push(`// 附加图层：2 个${kit.label}（meta.atlas = extra）`)
  lines.push(callDraw(`atlas-${kit.key}-list-extra-1`, v[3]!.note, 0.021, 0.013, v[3]!.style, "{ layerId: extra, meta: { atlas: 'extra' } }"))
  lines.push(callDraw(`atlas-${kit.key}-list-extra-2`, v[4]!.note, 0.021, -0.014, v[4]!.style, "{ layerId: extra, meta: { atlas: 'extra' } }"))
  lines.push('')
  lines.push('// 混入一个其他类型，验证 listByLayer 返回图层内所有类型，需要自己按 type 过滤')
  lines.push("map.entity.point({ id: 'atlas-" + kit.key + "-list-other', position: at(-0.008, -0.014, 260), style: { pixelSize: 18, color: '#ffffff', outlineColor: '#020712', outlineWidth: 2 }, meta: { atlas: 'other' } })")
  lines.push("caption('atlas-" + kit.key + "-list-other-label', '其他类型：entity:point', -0.008, -0.022, '#d8f8ff')")
  lines.push('')
  lines.push('const allInMain = map.entity.listByLayer(main)')
  lines.push(`const sameTypeInMain = allInMain.filter((item) => item.type === 'entity:${kit.key}' && item.meta?.atlas === 'main')`)
  lines.push("log('主图层对象 ' + allInMain.length + ' 个，其中带 meta.atlas=main 的同类型 ' + sameTypeInMain.length + ' 个：' + sameTypeInMain.map((item) => item.id).join(' / '))")
  lines.push(`log('附加图层的同类型：' + map.entity.listByLayer(extra).filter((item) => item.type === 'entity:${kit.key}').length + ' 个')`)
  lines.push(`caption('atlas-${kit.key}-list-tag', 'listByLayer 返回图层内全部类型：主图层 3 个同类型，附加图层 2 个同类型', 0, -0.033, '#d5f8ff')`)
  return {
    id: `map.entity.${kit.key}.listByLayer`,
    signature: 'map.entity.listByLayer(layerId): EntityInfo[]',
    title: `列出图层中的${kit.label}`,
    summary: `在主图层绘制 3 个、附加图层绘制 2 个不同样式的${kit.label}，再混入一个 point 验证跨类型过滤与多图层隔离。`,
    description: `listByLayer 返回该图层内所有类型的对象描述，而不仅是${kit.label}。示例创建一个附加图层，主图层放 3 个不同样式的${kit.label}，附加图层放 2 个，并混入一个 entity:point；通过 type + meta.atlas 精确筛出同类型对象，并验证两个图层互不串扰、不存在的图层会抛错。`,
    returns: 'EntityInfo[] — 指定图层内所有对象的克隆列表；不存在的图层会抛错。',
    params: [param('layerId', 'string', '要列出对象的图层 id。', true)],
    scenarios: ['主图层对象列表', '额外图层对象列表', `按 type 过滤${kit.label}`, '多图层隔离', '同类型多种样式对照'],
    code: withStage(lines.join('\n'), STAGE_HEIGHT, STAGE_PITCH),
  }
}

function setSelfVisibleMethod(kit: EntityOpsKit): MethodSeed {
  const picked = kit.variants.slice(0, 4)
  const ids = [1, 2, 3, 4].map((n) => `atlas-${kit.key}-visible-${n}`)
  const lines: string[] = [kit.helper.trimEnd(), '']
  picked.forEach((variant, index) => {
    lines.push(callDraw(ids[index]!, variant.note, COLS[index]!, 0.012, variant.style))
  })
  lines.push('')
  lines.push(`map.entity.setSelfVisible(${JSON.stringify(ids[1]!)}, false)`)
  lines.push(`log('selfVisible：' + ${JSON.stringify(ids)}.map((id) => map.entity.get(id).selfVisible).join(' / '))`)
  lines.push("log('图层 visible 仍为 ' + map.layer.get(map.layer.getMain()).visible + '，同层对象数=' + map.layer.getEntities(map.layer.getMain()).length)")
  lines.push(
    `caption('atlas-${kit.key}-visible-tag', '只隐藏第 2 个对象：其余 3 个与图层 visible 都保持不变', 0, -0.016, '#ffc9e9')`,
  )
  return {
    id: `map.entity.${kit.key}.setSelfVisible`,
    signature: 'map.entity.setSelfVisible(id, visible): void',
    title: `切换${kit.label}自身显隐`,
    summary: `同屏 4 个不同样式的${kit.label}，只隐藏第 2 个，验证其余对象与图层 visible 不受影响。`,
    description: `同一图层放 4 个不同样式的${kit.label}。第 2 个调用 setSelfVisible(id, false)，其余 3 个保持可见，再读回 selfVisible 验证。与 layer.hide 不同，这里不会关闭整个图层；图层的 visible 与对象数量都保持不变。`,
    returns: 'void。只改变 selfVisible 与运行时展示，事件为 entity:selfVisibleChange。',
    params: [
      param('id', 'string', '要切换显隐的对象 id。', true),
      param('visible', 'boolean', 'true 显示、false 隐藏；必须为布尔值。', true),
    ],
    scenarios: ['隐藏单个对象', '其余 3 个同层对象不受影响', '图层 visible 保持 true', 'selfVisible 读回'],
    code: withStage(lines.join('\n'), STAGE_HEIGHT, STAGE_PITCH),
  }
}

function changeLayerMethod(kit: EntityOpsKit): MethodSeed {
  const picked = kit.variants.slice(0, 4)
  const ids = [1, 2, 3, 4].map((n) => `atlas-${kit.key}-move-${n}`)
  const lines: string[] = [kit.helper.trimEnd(), '']
  lines.push(`const target = map.layer.add({ id: 'atlas-${kit.key}-target-layer', name: '目标图层' })`)
  lines.push('const main = map.layer.getMain()')
  picked.forEach((variant, index) => {
    lines.push(
      callDraw(
        ids[index]!,
        variant.note,
        COLS[index]!,
        0.012,
        variant.style,
        `{ meta: { owner: 'move-demo', index: ${index + 1} } }`,
      ),
    )
  })
  lines.push('')
  lines.push(`const movedIds = [${JSON.stringify(ids[0]!)}, ${JSON.stringify(ids[2]!)}]`)
  lines.push("log('迁移前 layerId=' + movedIds.map((id) => map.entity.get(id).layerId).join(' / '))")
  lines.push('for (const id of movedIds) map.entity.changeLayer(id, target)')
  lines.push("log('迁移后 layerId=' + movedIds.map((id) => map.entity.get(id).layerId).join(' / '))")
  lines.push(`log('未迁移对象的 layerId：' + [${JSON.stringify(ids[1]!)}, ${JSON.stringify(ids[3]!)}].map((id) => map.entity.get(id).layerId).join(' / '))`)
  lines.push("log('主图层对象数=' + map.layer.getEntities(main).length + '，目标图层对象数=' + map.layer.getEntities(target).length)")
  lines.push(`log('迁移后第 1 个对象的 meta=' + JSON.stringify(map.entity.get(${JSON.stringify(ids[0]!)}).meta))`)
  lines.push(
    `caption('atlas-${kit.key}-move-tag', '第 1、3 个对象已迁到目标图层；第 2、4 个留在主图层，meta 原样保留', 0, -0.016, '#d5f8ff')`,
  )
  return {
    id: `map.entity.${kit.key}.changeLayer`,
    signature: 'map.entity.changeLayer(id, targetLayerId): void',
    title: `把${kit.label}移到另一图层`,
    summary: `创建主图层与目标图层，同屏 4 个${kit.label}，把第 1、3 个迁移到目标图层并验证元数据保留。`,
    description: `创建“主图层”和“目标图层”，在主图层放 4 个不同样式的${kit.label}并写入 meta，再调用 changeLayer 把第 1、3 个迁到目标图层。迁移保留 id、几何、style 与 meta，只改变 layerId；原图层对象数减二、目标图层加二，未迁移的 2 个对象仍在主图层。`,
    returns: 'void。目标图层不存在或 id 不存在时会抛错，原归属不变。',
    params: [
      param('id', 'string', '要迁移的对象 id。', true),
      param('targetLayerId', 'string', '目标图层 id；目标图层必须已存在。', true),
    ],
    scenarios: ['主图层 → 附加图层（2 个对象）', '保留几何 / style / meta', '未迁移对象留在主图层', '原图层与目标图层计数变化'],
    code: withStage(lines.join('\n'), STAGE_HEIGHT, STAGE_PITCH),
  }
}

function removeMethod(kit: EntityOpsKit): MethodSeed {
  const picked = kit.variants.slice(0, 4)
  const ids = [1, 2, 3, 4].map((n) => `atlas-${kit.key}-remove-${n}`)
  const lines: string[] = [kit.helper.trimEnd(), '']
  picked.forEach((variant, index) => {
    lines.push(callDraw(ids[index]!, variant.note, COLS[index]!, 0.012, variant.style))
  })
  lines.push('')
  lines.push('const layerId = map.layer.getMain()')
  lines.push("log('删除前对象数=' + map.layer.getEntities(layerId).length)")
  lines.push(`map.entity.remove(${JSON.stringify(ids[1]!)})`)
  lines.push(`log('删除后 has=' + map.entity.has(${JSON.stringify(ids[1]!)}) + '，get=' + map.entity.get(${JSON.stringify(ids[1]!)}))`)
  lines.push(`log('删除后对象数=' + map.layer.getEntities(layerId).length + '，其余 3 个仍存在：' + [${JSON.stringify(ids[0]!)}, ${JSON.stringify(ids[2]!)}, ${JSON.stringify(ids[3]!)}].map((id) => map.entity.has(id)).join(' / '))`)
  lines.push(
    `caption('atlas-${kit.key}-remove-tag', '删除后：has 为 false，get 为 null；其余 3 个不同样式的${kit.label}保留', 0, -0.016, '#ffc9e9')`,
  )
  return {
    id: `map.entity.${kit.key}.remove`,
    signature: 'map.entity.remove(id): void',
    title: `删除${kit.label}`,
    summary: `同屏 4 个不同样式的${kit.label}，删除第 2 个并读回 has / get / listByLayer，其余 3 个保留作为对照。`,
    description: `创建 4 个不同样式的${kit.label}，记录删除前对象数，然后调用 remove 删除第 2 个。删除后 has 为 false、get 返回 null、listByLayer 不再包含该 id；同图层的其余 3 个对象保持不变。删除不存在的 id 会抛错，建议先用 has 判断。`,
    returns: 'void。返回后注册表、图层引用和 Cesium 原生对象均已移除。',
    params: [param('id', 'string', '要删除的对象 id；不存在时会抛错。', true)],
    scenarios: ['删除指定对象', 'has → false', 'get → null', 'listByLayer 不再包含', '其余 3 个不同样式对象保留'],
    code: withStage(lines.join('\n'), STAGE_HEIGHT, STAGE_PITCH),
  }
}

/** 为一个实体类型生成 7 个通用方法（不含 add）。 */
export function buildEntityOpsMethods(kit: EntityOpsKit): MethodSeed[] {
  return [
    updateMethod(kit),
    getMethod(kit),
    hasMethod(kit),
    listByLayerMethod(kit),
    setSelfVisibleMethod(kit),
    changeLayerMethod(kit),
    removeMethod(kit),
  ]
}

/* ------------------------------------------------------------------ */
/* 各实体类型的变体目录与绘制助手                                      */
/* ------------------------------------------------------------------ */

const POLYLINE: EntityOpsKit = {
  key: 'polyline',
  label: '线',
  styleName: 'PolylineStyle',
  geometry: 'positions',
  helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.polyline({
    id,
    positions: [
      at(dx - 0.0055, dy - 0.0035, 40),
      at(dx - 0.001, dy + 0.0035, 150),
      at(dx + 0.0025, dy - 0.001, 90),
      at(dx + 0.0055, dy + 0.003, 210),
    ],
    style: { width: 4, color: '#5ee8ff', ...style },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
  variants: [
    { key: 'thin', note: '细线：width 2', style: "{ width: 2 }" },
    { key: 'wide', note: '粗线 + 暖色\nwidth 8', style: "{ width: 8, color: '#ffcf70' }" },
    { key: 'alpha', note: '半透明\ncolor #ff6ec780', style: "{ width: 10, color: '#ff6ec780' }" },
    { key: 'depthfail', note: '被遮挡时换色\ndepthFailMaterial', style: "{ width: 7, color: '#5ee8ff', depthFailMaterial: '#ff6ec7' }" },
    { key: 'zindex', note: '绘制层级 zIndex 4', style: "{ width: 5, color: '#5df2b3', zIndex: 4 }" },
    { key: 'distance', note: '距离显隐 0–30000 米', style: "{ width: 5, color: '#a78bfa', distanceDisplayCondition: { near: 0, far: 30000 } }" },
    { key: 'clamp', note: '贴地：clampToGround true', style: "{ width: 5, color: '#e5fbff', clampToGround: true }" },
  ],
  hiddenStyle: "{ width: 6, color: '#ff6ec7' }",
  updateBody: `const a = 'atlas-polyline-up-a'
const b = 'atlas-polyline-up-b'
const c = 'atlas-polyline-up-c'
const d = 'atlas-polyline-up-d'

draw(a, '① 只更新 positions：整体上移', -0.021, 0.002, { width: 3, color: '#5ee8ff' })
draw(b, '② 只更新 style：加粗换色', -0.007, 0.002, { width: 3, color: '#5ee8ff' })
draw(c, '③ 三参类型重载 + meta', 0.007, 0.002, { width: 3, color: '#5ee8ff' })
draw(d, '④ 再次 update：再次换样式', 0.021, 0.002, { width: 3, color: '#5ee8ff' })

// ① patch 只含 positions：其余字段保持
map.entity.update(a, {
  positions: [at(-0.026, 0.009, 60), at(-0.021, 0.016, 260), at(-0.016, 0.009, 150)],
})

// ② patch 只含 style：整块替换，未写的字段回默认
map.entity.update(b, { style: { width: 9, color: '#ff6ec7', depthFailMaterial: '#ff6ec780', zIndex: 5 } })

// ③ 三参类型重载：positions + style + meta
map.entity.update(c, 'entity:polyline', {
  positions: [at(0.002, 0.008, 80), at(0.007, 0.016, 280), at(0.012, 0.008, 120)],
  style: { width: 8, color: '#ffcf70', clampToGround: false, zIndex: 8 },
  meta: { revision: 2, changed: 'positions + style + meta' },
})

// ④ 再更新一次：新的 patch 覆盖旧样式
map.entity.update(d, { style: { width: 12, color: '#5df2b3' } })

const info = map.entity.get(b, 'entity:polyline')
log('update 后 width=' + info.style.width + '，color=' + info.style.color)
log('meta=' + JSON.stringify(map.entity.get(c).meta))
caption('atlas-polyline-up-tag', 'style 整块替换：未写的字段回默认；id / type / layerId 不可 update', 0, -0.014, '#ffe7b0')`,
  updateSummary: '4 个不同更新剧本：只换 positions、只换 style、三参类型重载 + meta、连续再次更新。',
  updateScenarios: ['只更新 positions', '整块替换 style', '带 entity:polyline 的类型重载', '写入 meta', '再次 update 覆盖旧样式'],
  getLogs: `log('style.width=' + typed.style.width + '，color=' + typed.style.color)
log('positions=' + typed.positions.length + ' 个，meta=' + JSON.stringify(typed.meta))`,
}

const POLYGON: EntityOpsKit = {
  key: 'polygon',
  label: '面',
  styleName: 'PolygonStyle',
  geometry: 'positions',
  helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.polygon({
    id,
    positions: [
      at(dx - 0.0055, dy - 0.0035, 0),
      at(dx + 0.0055, dy - 0.0035, 60),
      at(dx + 0.0035, dy + 0.004, 140),
      at(dx - 0.004, dy + 0.0035, 40),
    ],
    style: {
      fill: true,
      fillColor: '#5ee8ff66',
      outline: true,
      outlineColor: '#d8fcff',
      outlineWidth: 2,
      height: 10,
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
  variants: [
    { key: 'fill', note: '基础填充 + 轮廓', style: '{}' },
    { key: 'outline', note: '只描边：fill false', style: "{ fill: false, outlineColor: '#ffcf70', outlineWidth: 5 }" },
    { key: 'extruded', note: '拉伸体：height 10 → 220', style: '{ height: 10, extrudedHeight: 220 }' },
    { key: 'perposition', note: '每顶点独立高度\nperPositionHeight', style: "{ perPositionHeight: true, fillColor: '#a78bfa66' }" },
    { key: 'alpha', note: '低透明度填充\nfillColor #ff6ec733', style: "{ fillColor: '#ff6ec733', outlineColor: '#ff6ec7' }" },
    { key: 'nooutline', note: '关闭轮廓：outline false', style: "{ outline: false, fillColor: '#5df2b366' }" },
    { key: 'floating', note: '悬空拉伸：120 → 420 米', style: "{ height: 120, extrudedHeight: 420, fillColor: '#ffcf7055', outlineColor: '#ffe7b0' }" },
  ],
  hiddenStyle: "{ fillColor: '#ff6ec755' }",
  updateBody: `const a = 'atlas-polygon-up-a'
const b = 'atlas-polygon-up-b'
const c = 'atlas-polygon-up-c'
const d = 'atlas-polygon-up-d'

draw(a, '① 只更新 positions：整体平移到右侧', -0.021, -0.004, { fillColor: '#5ee8ff55' })
draw(b, '② 只更新 style：拉伸成 240 米柱体', -0.007, -0.004, { fillColor: '#5ee8ff55' })
draw(c, '③ 类型重载：perPositionHeight + meta', 0.007, -0.004, { fillColor: '#5ee8ff55' })
draw(d, '④ 再次 update：只留轮廓', 0.021, -0.004, { fillColor: '#5ee8ff55' })

// ① 只换 positions：新的一组顶点坐标
map.entity.update(a, {
  positions: [at(-0.014, -0.010, 0), at(-0.003, -0.010, 0), at(-0.005, -0.002, 0), at(-0.012, -0.003, 0)],
})

// ② 只换 style：整块替换
map.entity.update(b, {
  style: { fill: true, fillColor: '#ffcf7066', outline: true, outlineColor: '#ffe7b0', outlineWidth: 3, height: 10, extrudedHeight: 240 },
})

// ③ 三参类型重载：perPositionHeight 使用 positions 里的每个高度
map.entity.update(c, 'entity:polygon', {
  style: { fill: true, fillColor: '#b47aff66', outline: true, outlineColor: '#f4ebff', outlineWidth: 3, perPositionHeight: true },
  meta: { revision: 2 },
})

// ④ 再次更新：关闭填充，只留描边
map.entity.update(d, { style: { fill: false, outline: true, outlineColor: '#5df2b3', outlineWidth: 5 } })

const info = map.entity.get(b, 'entity:polygon')
log('update 后 extrudedHeight=' + info.style.extrudedHeight + '，fillColor=' + info.style.fillColor)
log('meta=' + JSON.stringify(map.entity.get(c).meta))
caption('atlas-polygon-up-tag', 'style 整块替换：未写的 heightReference / perPositionHeight 会回默认', 0, -0.024, '#ffe7b0')`,
  updateSummary: '4 个不同更新剧本：换顶点坐标、拉伸换色、perPositionHeight + meta、再次更新为仅描边。',
  updateScenarios: ['只更新 positions', '整块替换 style', '带 entity:polygon 的类型重载', 'perPositionHeight 顶点高度', '写入 meta', '再次 update 覆盖旧样式'],
  getLogs: `log('style.fillColor=' + typed.style.fillColor + '，extrudedHeight=' + typed.style.extrudedHeight)
log('positions=' + typed.positions.length + ' 个，meta=' + JSON.stringify(typed.meta))`,
}

const BILLBOARD: EntityOpsKit = {
  key: 'billboard',
  label: '图标',
  styleName: 'BillboardStyle',
  geometry: 'position',
  helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.billboard({
    id,
    position: at(dx, dy, 180),
    style: { image: ICON_IMAGE, width: 64, height: 64, ...style },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
  variants: [
    { key: 'size', note: '像素尺寸\nwidth 90 / height 90', style: '{ width: 90, height: 90 }' },
    { key: 'scale', note: '缩放：scale 1.6\n（叠加在 48px 上）', style: '{ width: 48, height: 48, scale: 1.6 }' },
    { key: 'color', note: '染色：color #ffcf70', style: "{ color: '#ffcf70' }" },
    { key: 'rotation', note: '旋转 45°\nrotation 45', style: '{ rotation: 45 }' },
    { key: 'origin', note: '锚点 left/bottom + 像素偏移', style: "{ horizontalOrigin: 'left', verticalOrigin: 'bottom', pixelOffset: { x: 18, y: -18 } }" },
    { key: 'meters', note: '按米渲染：sizeInMeters\n300 × 300 米', style: '{ sizeInMeters: true, width: 300, height: 300 }' },
    { key: 'distance', note: '距离缩放 + 距离显隐 + 穿透', style: "{ scaleByDistance: { near: 1500, nearValue: 1.6, far: 9000, farValue: 0.5 }, distanceDisplayCondition: { near: 0, far: 30000 }, disableDepthTestDistance: 50000000 }" },
  ],
  hiddenStyle: "{ color: '#ff6ec7' }",
  updateBody: `const a = 'atlas-billboard-up-a'
const b = 'atlas-billboard-up-b'
const c = 'atlas-billboard-up-c'
const d = 'atlas-billboard-up-d'

draw(a, '① 只更新 position：右移并升高', -0.021, 0.004, { width: 56, height: 56 })
draw(b, '② 只更新 style：放大 1.8 倍 + 染色', -0.007, 0.004, { width: 56, height: 56 })
draw(c, '③ 三参类型重载：旋转 30° + 像素偏移', 0.007, 0.004, { width: 56, height: 56 })
draw(d, '④ 再次 update：改为 88px 暖色', 0.021, 0.004, { width: 56, height: 56 })

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.014, 280) })

// ② 只换 style：image 是必填字段，整块替换时不能漏
map.entity.update(b, { style: { image: ICON_IMAGE, width: 72, height: 72, scale: 1.8, color: '#ffcf70' } })

// ③ 三参类型重载：旋转按角度传入，pixelOffset 以像素为单位
map.entity.update(c, 'entity:billboard', {
  style: {
    image: ICON_IMAGE,
    width: 80,
    height: 80,
    rotation: 30,
    horizontalOrigin: 'left',
    verticalOrigin: 'bottom',
    pixelOffset: { x: 12, y: -10 },
    color: '#5df2b3',
  },
  meta: { revision: 2 },
})

// ④ 再次更新：换成暖色并旋转 15°
map.entity.update(d, { style: { image: ICON_IMAGE, width: 88, height: 88, color: '#ff6ec7', rotation: 15 } })

const info = map.entity.get(c, 'entity:billboard')
log('update 后 rotation=' + info.style.rotation + '，width=' + info.style.width)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-billboard-up-tag', 'style 整块替换：image 是必填字段必须重复；rotation 单位为度', 0, -0.008, '#ffe7b0')`,
  updateSummary: '4 个不同更新剧本：移动位置、放大染色、旋转 + 锚点 + meta、再次换成暖色。',
  updateScenarios: ['只更新 position', '整块替换 style', '带 entity:billboard 的类型重载', '旋转与像素偏移', '写入 meta', '再次 update 覆盖旧样式'],
  getLogs: `log('style.width=' + typed.style.width + '，rotation=' + typed.style.rotation + '，color=' + typed.style.color)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
}

const LABEL: EntityOpsKit = {
  key: 'label',
  label: '标注',
  styleName: 'LabelStyle',
  geometry: 'position',
  helper: `const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.label({
    id,
    position: at(dx, dy, 180),
    style: { text: 'Label 示例', ...style },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
  variants: [
    { key: 'text', note: '基础文字：text', style: "{ text: '标注文字' }" },
    { key: 'font', note: '字体：700 28px', style: "{ text: '粗体大字', font: '700 28px \"Microsoft YaHei\", sans-serif' }" },
    { key: 'filloutline', note: '填充 + 描边\nstyle: fill_and_outline', style: "{ text: '填充 + 描边', fillColor: '#ffcf70', outlineColor: '#020712', outlineWidth: 5, style: 'fill_and_outline' }" },
    { key: 'outline', note: '仅描边\nstyle: outline', style: "{ text: '仅描边', fillColor: '#ffffff', outlineColor: '#5ee8ff', outlineWidth: 3, style: 'outline' }" },
    { key: 'background', note: '胶囊背景 + padding', style: "{ text: '胶囊背景', showBackground: true, backgroundColor: '#07152bee', backgroundPadding: { x: 14, y: 8 }, fillColor: '#e5fbff' }" },
    { key: 'origin', note: '锚点 left/bottom + pixelOffset', style: "{ text: '锚点与偏移', horizontalOrigin: 'left', verticalOrigin: 'bottom', pixelOffset: { x: 12, y: -12 }, fillColor: '#5df2b3' }" },
    { key: 'scale', note: '缩放：scale 1.4', style: "{ text: '缩放 1.4', scale: 1.4, showBackground: true, backgroundColor: '#3b1d5ccc' }" },
  ],
  hiddenStyle: "{ text: '已隐藏', fillColor: '#ff6ec7' }",
  updateBody: `const a = 'atlas-label-up-a'
const b = 'atlas-label-up-b'
const c = 'atlas-label-up-c'
const d = 'atlas-label-up-d'

draw(a, '① 只更新 position：上移到更高处', -0.021, 0.004, { text: '① 原始标注' })
draw(b, '② 只更新 style：加粗放大 + 金色', -0.007, 0.004, { text: '② 只改样式' })
draw(c, '③ 三参类型重载：胶囊背景 + meta', 0.007, 0.004, { text: '③ 类型重载' })
draw(d, '④ 再次 update：缩放 1.5 + 像素偏移', 0.021, 0.004, { text: '④ 再次更新' })

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.014, 290) })

// ② 只换 style：text 是必填字段
map.entity.update(b, {
  style: { text: '② 字体 → 28px', font: '700 28px "Microsoft YaHei", sans-serif', fillColor: '#ffcf70', outlineColor: '#020712', outlineWidth: 5, style: 'fill_and_outline' },
})

// ③ 三参类型重载：胶囊背景 + 像素内边距 + meta
map.entity.update(c, 'entity:label', {
  style: {
    text: '③ 胶囊背景标注',
    font: '700 20px "Microsoft YaHei", sans-serif',
    fillColor: '#e5fbff',
    showBackground: true,
    backgroundColor: '#07152bee',
    backgroundPadding: { x: 14, y: 8 },
  },
  meta: { revision: 2 },
})

// ④ 再次更新：放大、右移并换色
map.entity.update(d, { style: { text: '④ 再次更新：scale 1.5', scale: 1.5, pixelOffset: { x: 16, y: 0 }, fillColor: '#5df2b3' } })

const info = map.entity.get(c, 'entity:label')
log('update 后 text=' + info.style.text + '，showBackground=' + info.style.showBackground)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-label-up-tag', 'style 整块替换：text 是必填字段必须重复；未写的字段回默认', 0, -0.008, '#ffe7b0')`,
  updateSummary: '4 个不同更新剧本：移动位置、字体放大染色、胶囊背景 + meta、再次缩放并偏移。',
  updateScenarios: ['只更新 position', '整块替换 style', '带 entity:label 的类型重载', '胶囊背景与内边距', '写入 meta', '再次 update 覆盖旧样式'],
  getLogs: `log('style.text=' + JSON.stringify(typed.style.text) + '，font=' + typed.style.font)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
}

/** 前 4 个实体类型的变体目录（其余见 entity-kits-b / c / d）。 */
export const KITS_A: EntityOpsKit[] = [POLYLINE, POLYGON, BILLBOARD, LABEL]
