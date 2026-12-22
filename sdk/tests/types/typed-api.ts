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

map.primitive.label({ position: [0, 0, 0], style: { text: 'label' } })
map.primitive.model({ position: [0, 0, 0], style: { uri: '/model.gltf' } })
map.primitive.plane({ position: [0, 0, 0], style: { dimensions: { x: 1, y: 2 }, normal: { x: 0, y: 0, z: 1 } } })
map.primitive.path({ samples: [{ time: '2026-01-01T00:00:00Z', position: [0, 0, 0] }], style: { width: 2 } })
map.primitive.particleSystem({ position: [0, 0, 0], style: { image: '/particle.png' } })
map.primitive.particle({ position: [0, 0, 0], style: { image: '/particle.png' } })
map.primitive.update('label-1', 'primitive:label', { style: { text: 'updated', font: '16px sans-serif' } })
map.primitive.update('model-1', 'primitive:model', { style: { uri: '/model.gltf', scale: 2 } })
const primitiveLabel = map.primitive.get('label-1', 'primitive:label')
if (primitiveLabel) {
  const text: string = primitiveLabel.style.text
  void text
}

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
