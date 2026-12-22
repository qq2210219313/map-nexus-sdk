/**
 * 生成 Demo 自带的「信号信标」低模 glTF 2.0 资源。
 * 不依赖任何第三方建模工具或素材，输出：
 *   demo/public/models/signal-beacon.gltf
 *   demo/public/models/signal-beacon.bin
 *
 * 运行：node scripts/generate-model.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const outputDir = resolve(import.meta.dirname, '../public/models')
const bufferChunks = []
const bufferViews = []
const accessors = []
let byteLength = 0

function appendBytes(bytes) {
  const padding = (4 - (byteLength % 4)) % 4
  if (padding > 0) {
    bufferChunks.push(Buffer.alloc(padding))
    byteLength += padding
  }
  const offset = byteLength
  bufferChunks.push(bytes)
  byteLength += bytes.byteLength
  return offset
}

function addAccessor(typedArray, { type, componentType, target, includeBounds = false }) {
  const offset = appendBytes(Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength))
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: typedArray.byteLength, target })
  const components = type === 'VEC3' ? 3 : 1
  const accessor = {
    bufferView: bufferViews.length - 1,
    componentType,
    count: typedArray.length / components,
    type,
  }
  if (includeBounds) {
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < typedArray.length; i += 3) {
      for (let k = 0; k < 3; k += 1) {
        min[k] = Math.min(min[k], typedArray[i + k])
        max[k] = Math.max(max[k], typedArray[i + k])
      }
    }
    accessor.min = min
    accessor.max = max
  }
  accessors.push(accessor)
  return accessors.length - 1
}

function flatTriangles(triangles) {
  const positions = []
  const normals = []
  for (const [a, b, c] of triangles) {
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = c[0] - a[0]
    const vy = c[1] - a[1]
    const vz = c[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const length = Math.hypot(nx, ny, nz) || 1
    nx /= length
    ny /= length
    nz /= length
    for (const p of [a, b, c]) {
      positions.push(p[0], p[1], p[2])
      normals.push(nx, ny, nz)
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(Array.from({ length: positions.length / 3 }, (_, index) => index)),
  }
}

function octahedron(center, radiusXZ, halfHeight) {
  const [cx, cy, cz] = center
  const top = [cx, cy + halfHeight, cz]
  const bottom = [cx, cy - halfHeight, cz]
  const ring = [
    [cx + radiusXZ, cy, cz],
    [cx, cy, cz + radiusXZ],
    [cx - radiusXZ, cy, cz],
    [cx, cy, cz - radiusXZ],
  ]
  const triangles = []
  for (let i = 0; i < 4; i += 1) {
    const current = ring[i]
    const next = ring[(i + 1) % 4]
    triangles.push([top, next, current])
    triangles.push([bottom, current, next])
  }
  return flatTriangles(triangles)
}

function torus(center, majorRadius, tubeRadius, radialSegments, tubularSegments) {
  const positions = []
  const normals = []
  const indices = []
  for (let i = 0; i <= radialSegments; i += 1) {
    const theta = (i / radialSegments) * Math.PI * 2
    const cosTheta = Math.cos(theta)
    const sinTheta = Math.sin(theta)
    for (let j = 0; j <= tubularSegments; j += 1) {
      const phi = (j / tubularSegments) * Math.PI * 2
      const cosPhi = Math.cos(phi)
      const sinPhi = Math.sin(phi)
      const radius = majorRadius + tubeRadius * cosPhi
      positions.push(
        center[0] + radius * cosTheta,
        center[1] + tubeRadius * sinPhi,
        center[2] + radius * sinTheta,
      )
      normals.push(cosPhi * cosTheta, sinPhi, cosPhi * sinTheta)
    }
  }
  for (let i = 0; i < radialSegments; i += 1) {
    for (let j = 0; j < tubularSegments; j += 1) {
      const a = i * (tubularSegments + 1) + j
      const b = (i + 1) * (tubularSegments + 1) + j
      const c = b + 1
      const d = a + 1
      indices.push(a, b, c, a, c, d)
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  }
}

function merge(parts) {
  let vertexOffset = 0
  const positions = []
  const normals = []
  const indices = []
  for (const part of parts) {
    for (let i = 0; i < part.positions.length; i += 1) positions.push(part.positions[i])
    for (let i = 0; i < part.normals.length; i += 1) normals.push(part.normals[i])
    for (let i = 0; i < part.indices.length; i += 1) indices.push(part.indices[i] + vertexOffset)
    vertexOffset += part.positions.length / 3
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  }
}

function primitive(geometry, material) {
  const position = addAccessor(geometry.positions, {
    type: 'VEC3',
    componentType: 5126,
    target: 34962,
    includeBounds: true,
  })
  const normal = addAccessor(geometry.normals, {
    type: 'VEC3',
    componentType: 5126,
    target: 34962,
  })
  const indices = addAccessor(geometry.indices, {
    type: 'SCALAR',
    componentType: 5123,
    target: 34963,
  })
  return {
    attributes: { POSITION: position, NORMAL: normal },
    indices,
    material,
    mode: 4,
  }
}

// 材质 0：紫晶核心；材质 1：青色能量环；材质 2：金色星屑
const core = merge([
  octahedron([0, 0.15, 0], 0.92, 1.55),
  octahedron([0, 2.35, 0], 0.34, 0.72),
  octahedron([0, -2.05, 0], 0.26, 0.58),
])
const ring = torus([0, 0.15, 0], 1.82, 0.075, 72, 8)
const shards = merge([
  octahedron([1.82, 0.15, 0], 0.23, 0.44),
  octahedron([0, 0.15, 1.82], 0.23, 0.44),
  octahedron([-1.82, 0.15, 0], 0.23, 0.44),
  octahedron([0, 0.15, -1.82], 0.23, 0.44),
])

const gltf = {
  asset: {
    version: '2.0',
    generator: 'xingshu-sdk-demo / generate-model.mjs',
    copyright: 'Xingshu SDK Demo. Generated in-repo; free to reuse.',
  },
  scene: 0,
  scenes: [{ name: 'SignalBeacon', nodes: [0] }],
  nodes: [{ name: 'SignalBeacon', mesh: 0 }],
  meshes: [
    {
      name: 'SignalBeacon',
      primitives: [primitive(core, 0), primitive(ring, 1), primitive(shards, 2)],
    },
  ],
  materials: [
    {
      name: 'AmethystCore',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.43, 0.29, 0.96, 1],
        metallicFactor: 0.55,
        roughnessFactor: 0.24,
      },
      emissiveFactor: [0.075, 0.035, 0.3],
    },
    {
      name: 'CyanEnergyRing',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.16, 0.84, 1, 1],
        metallicFactor: 0.65,
        roughnessFactor: 0.2,
      },
      emissiveFactor: [0.025, 0.36, 0.52],
    },
    {
      name: 'GoldenShards',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 0.63, 0.24, 1],
        metallicFactor: 0.6,
        roughnessFactor: 0.26,
      },
      emissiveFactor: [0.25, 0.105, 0.015],
    },
  ],
  accessors,
  bufferViews,
  buffers: [{ uri: 'signal-beacon.bin', byteLength }],
}

mkdirSync(outputDir, { recursive: true })
const binary = Buffer.concat(bufferChunks, byteLength)
writeFileSync(resolve(outputDir, 'signal-beacon.bin'), binary)
writeFileSync(resolve(outputDir, 'signal-beacon.gltf'), `${JSON.stringify(gltf, null, 2)}\n`)
console.log(`generated signal-beacon.gltf + signal-beacon.bin (${byteLength} bytes)`)
