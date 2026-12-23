import type { DemoMethod, ParamDoc } from './types'
import { INIT_METHOD_ID, createDefaultInitValues, initValuesToCreateMapOptions } from './map-init'
import {
  DEMO_CONFIG,
  SAMPLE_TILE_PRIMARY_TEMPLATE,
} from '../map-config'

/**
 * 表单视图里的「示例入参」。
 * 默认示例与方法示例保持一致；其余方法按入参文档生成一份可直接阅读的 JSON 结构。
 */
const SAMPLES: Record<string, unknown> = {
  [INIT_METHOD_ID]: initValuesToCreateMapOptions(createDefaultInitValues()),
  'map.entity.point.add': {
    options: {
      id: 'atlas-param-alpha',
      position: { lng: 0, lat: 0.0045, height: 70 },
      style: {
        pixelSize: 24,
        color: '#ff6ec7aa',
        outlineColor: '#ffffff',
        outlineWidth: 3,
        heightReference: 'none',
        disableDepthTestDistance: 50000000,
        scaleByDistance: { nearValue: 1.8, near: 1800, far: 8000, farValue: 0.55 },
        distanceDisplayCondition: { near: 0, far: 30000 },
      },
      layerId: 'layer-main',
      selfVisible: true,
      meta: { case: 'alpha' },
    },
  },
  'map.entity.point.update': {
    id: 'atlas-update-b',
    type: 'entity:point',
    patch: {
      position: { lng: -0.012, lat: 0.008, height: 160 },
      style: {
        pixelSize: 42,
        color: '#ff6ec7',
        outlineColor: '#fff3fc',
        outlineWidth: 4,
      },
      meta: { revision: 2, changed: 'style + position + meta' },
    },
  },
  'map.primitive.box.add': {
    options: {
      id: 'atlas-primitive-box-a',
      position: [-0.011, 0, 150],
      style: {
        dimensions: { length: 480, width: 380, height: 260 },
        color: '#347affbb',
        outline: true,
        outlineColor: '#dbfbff',
        outlineWidth: 3,
        orientation: { heading: 24, pitch: 0, roll: 0 },
      },
    },
  },
  'map.primitive.box.update': {
    id: 'atlas-primitive-update',
    type: 'primitive:box',
    patch: {
      position: [0.006, 0, 190],
      style: {
        dimensions: { length: 640, width: 420, height: 360 },
        color: '#bb72ffbb',
        outline: true,
        outlineColor: '#f4edff',
        outlineWidth: 4,
        orientation: { heading: 28, pitch: 0, roll: 0 },
      },
      meta: { revision: 2 },
    },
  },
  'map.layer.add': {
    options: {
      id: 'atlas-layer-full',
      name: '霓虹试验场',
      description: '显式传入 LayerAddOptions 全部字段',
      visible: true,
      meta: { theme: 'cyber', order: 2 },
    },
  },
  'map.imagery.add': {
    options: {
      type: 'url',
      template: SAMPLE_TILE_PRIMARY_TEMPLATE,
      visible: true,
      minimumLevel: 12,
      maximumLevel: 12,
      rectangle: { west: -0.084, south: -0.084, east: 0.084, north: 0.084 },
    },
  },
  'map.imagery.update': {
    id: 'imagery-1',
    patch: { type: 'url', template: SAMPLE_TILE_PRIMARY_TEMPLATE, visible: true },
  },
  'map.dataSource.add': {
    options: {
      id: 'atlas-geojson',
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'atlas-star-a' }, geometry: { type: 'Point', coordinates: [0, 0] } }] },
      layerId: 'layer-main',
      meta: { atlas: true },
      options: { strokeWidth: 5, markerSize: 22, clampToGround: false },
    },
  },
  'map.postProcess.add': {
    options: {
      fragmentShader: '/* 径向色散 + 扫描线 + 暗角 GLSL，完整源码见右侧代码实验室 */',
      uniforms: { amount: 1.35 },
      textureScale: 1.0,
      sampleMode: 'linear',
    },
  },
  'map.postProcess.update': {
    id: 'postProcess-1',
    patch: {
      fragmentShader: '/* 完整 GLSL 见右侧代码实验室 */',
      uniforms: { amount: 2.1 },
      textureScale: 1.0,
      sampleMode: 'linear',
    },
  },
}

function parseLiteralDefault(value: string | undefined): { hit: boolean; value?: unknown } {
  if (value === undefined) return { hit: false }
  const trimmed = value.trim()
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return { hit: true, value: trimmed.slice(1, -1) }
  }
  if (trimmed === 'true') return { hit: true, value: true }
  if (trimmed === 'false') return { hit: true, value: false }
  if (trimmed === 'null') return { hit: true, value: null }
  if (trimmed === '[]') return { hit: true, value: [] }
  if (trimmed === '{}') return { hit: true, value: {} }
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return { hit: true, value: Number(trimmed) }
  return { hit: false }
}

function lastSegment(name: string): string {
  return name.slice(name.lastIndexOf('.') + 1)
}

function valueForParam(paramDoc: ParamDoc): unknown {
  const literal = parseLiteralDefault(paramDoc.defaultValue)
  if (literal.hit) return literal.value

  const key = lastSegment(paramDoc.name)
  const type = paramDoc.type
  if (type.includes('=>')) return '<callback: (event) => void>'
  if (paramDoc.name === 'id' || paramDoc.name.endsWith('.id')) return 'atlas-demo'
  if (key === 'layerId' || key === 'targetLayerId') return 'layer-main'
  if (key === 'position') {
    return paramDoc.name.includes('raw.') ? [0, 0, 100] : { lng: 0, lat: 0, height: 90 }
  }
  if (key === 'positions') return [[-0.012, -0.008, 0], [0.012, 0.008, 80]]
  if (key === 'samples') {
    return [
      { time: '2026-01-01T00:00:00Z', position: [0, 0, 60] },
      { time: '2026-01-01T00:10:00Z', position: [0.01, 0.01, 120] },
    ]
  }
  if (key === 'meta') return { source: 'method-atlas' }
  if (key === 'url') return DEMO_CONFIG.tilesetUrl
  if (key === 'template') return SAMPLE_TILE_PRIMARY_TEMPLATE
  if (key === 'event') return 'entity:add'
  if (key === 'type' && type.includes("'")) return [...type.matchAll(/'([^']+)'/g)][0]?.[1] ?? 'url'
  if (key === 'color' || key === 'fillColor' || key === 'outlineColor' || key === 'backgroundColor' || key === 'startColor' || key === 'endColor' || key === 'colorValue') {
    return key === 'outlineColor' ? '#ffffff' : '#5ee8ff'
  }
  if (key === 'font') return '600 14px "Microsoft YaHei", sans-serif'
  if (key === 'text') return 'METHOD ATLAS'
  if (key === 'image' || key === 'uri') return DEMO_CONFIG.modelUrl
  if (key === 'name') return 'atlas-demo'
  if (key === 'description') return 'method atlas example'
  if (key.endsWith('Time')) return '2026-01-01T00:00:00Z'
  if (type === 'number' || type.startsWith('number')) {
    if (key === 'pixelSize') return 24
    if (key === 'width') return 8
    if (key === 'height') return 120
    if (key === 'outlineWidth') return 2
    if (key === 'pixelRange') return 44
    if (key === 'duration') return 0.8
    if (key === 'far') return 30000
    if (key === 'near') return 0
    return 1
  }
  if (type === 'boolean' || type.startsWith('boolean')) return true
  if (type.includes('JsonValue') || type === 'unknown') return { source: 'method-atlas' }
  if (type.includes('Record<')) return {}
  if (type.includes('[]') || type.endsWith('[]')) return []
  if (type.startsWith('{') || type.includes('Options') || type.startsWith('Partial<')) return {}
  if (type.includes('string') || type.includes('ISO 8601')) return '<string>'
  if (type.includes('|')) return [...type.matchAll(/'([^']+)'/g)][0]?.[1] ?? '<value>'
  return '<value>'
}

function setNested(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.')
  let cursor = target
  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index]!
    const current = cursor[part]
    if (!current || typeof current !== 'object' || Array.isArray(current)) cursor[part] = {}
    cursor = cursor[part] as Record<string, unknown>
  }
  cursor[parts[parts.length - 1]!] = value
}

/** 把该方法的参数文档映射为一份示例调用参数 JSON。 */
function buildExampleInput(method: DemoMethod): unknown {
  const manual = SAMPLES[method.id]
  if (manual !== undefined) return manual
  const sample: Record<string, unknown> = {}
  for (const paramDoc of method.params) {
    // options 的根节点由子字段自动创建；不再额外覆盖成占位对象。
    if (paramDoc.name === 'options') continue
    if (paramDoc.type === 'object') continue
    setNested(sample, paramDoc.name, valueForParam(paramDoc))
  }
  return sample
}

export function exampleInputJson(method: DemoMethod): string {
  return JSON.stringify(buildExampleInput(method), null, 2)
}
