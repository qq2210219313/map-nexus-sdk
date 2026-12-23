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

map.tileset.add({
  url: '/tiles/tileset.json',
  tileStyle: { color: 'color("orange")' },
  clippingPlanes: { planes: [{ normal: { x: 0, y: 0, z: 1 }, distance: 10 }] },
})
map.tileset.setStyle('tiles-1', { show: '${Height} > 0' })
map.tileset.update('tiles-1', {
  tileStyle: null,
  customShader: {
    lightingModel: 'unlit',
    uniforms: { u_color: { type: 'vec4', value: [0.1, 0.6, 0.9, 1] } },
    fragmentShaderText:
      'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) { material.diffuse = u_color.rgb; }',
  },
})
map.tileset.update('tiles-1', { clippingPlanes: null })
const tileStyle: 'unlit' | 'pbr' | undefined = map.tileset.getCustomShader('tiles-1')?.lightingModel
void tileStyle
const clipped = map.tileset.getClippingPlanes('tiles-1')
if (clipped) {
  const distance: number = clipped.planes[0].distance
  void distance
}
const tilePicks = map.tileset.pick({ x: 10, y: 20 }, { limit: 5, tilesetId: 'tiles-1' })
for (const tilePick of tilePicks) {
  const featureId: number = tilePick.featureId
  const tilesetId: string = tilePick.tilesetId
  void featureId
  void tilesetId
}
for (const pick of map.mouseEvent.pick({ x: 10, y: 20 })) {
  if (pick.type === 'tileset:feature') {
    const properties = pick.properties
    void properties
  }
}

map.atmosphere.set({
  sky: { show: true, perFragment: true, lightIntensity: 50, hueShift: 0.1 },
  ground: { lightIntensity: 10, brightnessShift: 0.05 },
  content: { dynamicLighting: 'sun', saturationShift: -0.1 },
})
map.atmosphere.update({ sky: { show: false } })
const atmosphere = map.atmosphere.get()
const atmosphereLight: number = atmosphere.sky.lightIntensity
const atmosphereDynamicLighting: 'none' | 'scene' | 'sun' = atmosphere.content.dynamicLighting
void atmosphereLight
void atmosphereDynamicLighting
// @ts-expect-error 动态大气光照枚举不接受其他字符串
map.atmosphere.set({ content: { dynamicLighting: 'moon' } })

map.fog.set({ enabled: true, density: 0.001, heightFalloff: 0.5 })
map.fog.update({ renderable: false })
const fog = map.fog.get()
const fogDensity: number = fog.density
void fogDensity
// @ts-expect-error fog 不包含 color 字段
map.fog.set({ color: '#ffffff' })

map.shadow.set({ enabled: true, darkness: 0.4, size: 2048, softShadows: true })
map.shadow.update({ maximumDistance: 5000 })
const shadow = map.shadow.get()
const shadowSize: number = shadow.size
void shadowSize
// @ts-expect-error shadow 不包含 shadows 字段
map.shadow.set({ shadows: true })

map.postProcess.setBuiltin({
  hdr: true,
  tonemapper: 'aces',
  exposure: 1.2,
  fxaa: true,
  bloom: { enabled: true, contrast: 128, glowOnly: false },
  ambientOcclusion: { enabled: true, directionCount: 8, stepCount: 32 },
})
const builtin = map.postProcess.getBuiltin()
const tone: 'pbrNeutral' | 'aces' | 'filmic' | 'reinhard' | 'modifiedReinhard' = builtin.tonemapper
const exposure: number = builtin.exposure
void tone
void exposure
// @ts-expect-error tonemapper 枚举不接受 Cesium 原生大写名称
map.postProcess.setBuiltin({ tonemapper: 'ACES' })
