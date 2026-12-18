import type { CesiumMap, EntityStyleMap, TypedEntityInfo } from '../../src/index'

// 仅做类型检查，不参与运行时测试
declare const map: CesiumMap

const point = map.entity.get('point-1', 'entity:point')
if (point) {
  const pixelSize: number | undefined = point.style.pixelSize
  const type: 'entity:point' = point.type
  void pixelSize
  void type
}

const pointDescriptor = map.entity.toDescriptor('point-1', 'entity:point')
if (pointDescriptor) {
  const pixelSize: number | undefined = pointDescriptor.style.pixelSize
  void pixelSize
}

map.entity.update('point-1', 'entity:point', { style: { pixelSize: 12, color: '#ff0000' } })
map.entity.update('point-1', { style: { pixelSize: 12 } })
map.primitive.update('box-1', 'primitive:box', {
  style: { dimensions: { length: 1, width: 2, height: 3 }, color: '#ffffff' },
})

const primitive = map.primitive.get('polygon-1', 'primitive:polygon')
if (primitive) {
  const outline: boolean | undefined = primitive.style.outline
  void outline
}

const pointStyle: EntityStyleMap['entity:point'] = { pixelSize: 8 }
void pointStyle

type PointInfo = TypedEntityInfo<'entity:point'>
declare const typedPoint: PointInfo
const typedType: 'entity:point' = typedPoint.type
void typedType

// @ts-expect-error entity:point 的 style 不接受 polygon 字段
map.entity.update('point-1', 'entity:point', { style: { fillColor: '#ff0000' } })

// @ts-expect-error primitive:box 的 style 不接受 pixelSize
map.primitive.update('box-1', 'primitive:box', { style: { pixelSize: 8 } })

// @ts-expect-error type 与 id 对应对象必须是 entity/primitive 类型
map.entity.get('unknown', 'tileset:tileset')
