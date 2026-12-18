import * as Cesium from 'cesium'
import type {
  Cartesian3Like,
  LngLatHeight,
  PositionInput,
  TimePositionSample,
  TimePositionSampleInput,
} from '../types/public'

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** 将用户传入的坐标归一化为 { lng, lat, height } */
export function normalizePosition(input: PositionInput, label = 'position'): LngLatHeight {
  let lng: unknown
  let lat: unknown
  let height: unknown = 0
  if (Array.isArray(input)) {
    if (input.length < 2 || input.length > 3) {
      throw new TypeError(`${label} 数组形式必须是 [lng, lat] 或 [lng, lat, height]`)
    }
    ;[lng, lat, height = 0] = input as readonly [unknown, unknown, unknown?]
  } else if (input && typeof input === 'object') {
    const source = input as { lng?: unknown; lat?: unknown; height?: unknown }
    lng = source.lng
    lat = source.lat
    height = source.height ?? 0
  } else {
    throw new TypeError(`${label} 必须是 { lng, lat, height? } 或 [lng, lat, height?]`)
  }
  if (!isFiniteNumber(lng) || !isFiniteNumber(lat) || !isFiniteNumber(height)) {
    throw new TypeError(`${label} 的 lng/lat/height 必须是有限数字`)
  }
  if (lng < -180 || lng > 180) throw new RangeError(`${label}.lng 必须在 [-180, 180] 之间`)
  if (lat < -90 || lat > 90) throw new RangeError(`${label}.lat 必须在 [-90, 90] 之间`)
  return { lng, lat, height }
}

export function normalizePositions(input: PositionInput[] | undefined, label = 'positions'): LngLatHeight[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new TypeError(`${label} 必须是非空坐标数组`)
  }
  return input.map((item, index) => normalizePosition(item, `${label}[${index}]`))
}

export function toCartesian3(position: LngLatHeight): Cesium.Cartesian3 {
  return Cesium.Cartesian3.fromDegrees(position.lng, position.lat, position.height ?? 0)
}

export function toCartesian3Like(cartesian: Cesium.Cartesian3): Cartesian3Like {
  return { x: cartesian.x, y: cartesian.y, z: cartesian.z }
}

export function fromCartesian3Like(cartesian: Cartesian3Like): Cesium.Cartesian3 {
  if (
    !cartesian ||
    !isFiniteNumber(cartesian.x) ||
    !isFiniteNumber(cartesian.y) ||
    !isFiniteNumber(cartesian.z)
  ) {
    throw new TypeError('笛卡尔坐标必须是 { x, y, z } 有限数字')
  }
  return new Cesium.Cartesian3(cartesian.x, cartesian.y, cartesian.z)
}

export function cartesianToLngLat(cartesian: Cesium.Cartesian3): LngLatHeight {
  const cartographic = Cesium.Ellipsoid.WGS84.cartesianToCartographic(cartesian)
  if (!cartographic) throw new Error('无法将笛卡尔坐标转换为经纬度')
  return {
    lng: Cesium.Math.toDegrees(cartographic.longitude),
    lat: Cesium.Math.toDegrees(cartographic.latitude),
    height: cartographic.height,
  }
}

export function normalizeSamples(input: unknown, label = 'samples'): TimePositionSample[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new TypeError(`${label} 必须是非空采样数组`)
  }
  const result: TimePositionSample[] = []
  let previous: Cesium.JulianDate | null = null
  input.forEach((item, index) => {
    const itemLabel = `${label}[${index}]`
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new TypeError(`${itemLabel} 必须是 { time, position }`)
    }
    const source = item as Record<string, unknown>
    for (const key of Object.keys(source)) {
      if (key !== 'time' && key !== 'position') {
        throw new TypeError(`${itemLabel} 包含不支持的字段 "${key}"`)
      }
    }
    if (typeof source.time !== 'string') throw new TypeError(`${itemLabel}.time 必须是 ISO 8601 字符串`)
    let julian: Cesium.JulianDate
    try {
      julian = Cesium.JulianDate.fromIso8601(source.time)
      if (!julian) throw new Error('empty')
    } catch {
      throw new TypeError(`${itemLabel}.time 不是合法时间: ${source.time}`)
    }
    if (previous && Cesium.JulianDate.compare(julian, previous) <= 0) {
      throw new RangeError(`${itemLabel}.time 必须严格晚于上一个采样时间`)
    }
    previous = julian
    const position = normalizePosition(source.position as PositionInput, `${itemLabel}.position`)
    result.push({ time: Cesium.JulianDate.toIso8601(julian), position })
  })
  return result
}

export type { TimePositionSampleInput }
