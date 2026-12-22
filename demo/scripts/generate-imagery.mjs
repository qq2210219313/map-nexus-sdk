/**
 * 生成 ImageryManager 示例使用的本地影像瓦片（无网络依赖）。
 *
 * 在 Web Mercator 第 12 级，瓦片 (2047|2048, 2047|2048) 正好拼出原点周围
 * 约 ±0.088° 的一整块区域。这里生成两套 512×512 的图案并切成 4 张 256×256
 * 瓦片，Demo 里用 /imagery/<palette>/{z}/{x}/{y}.png 的 url 模板加载。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { deflateSync } from 'node:zlib'

const outRoot = resolve(import.meta.dirname, '../public/imagery')
const SIZE = 256
const LEVEL = 12
const TILE_X = [2047, 2048]
const TILE_Y = [2047, 2048]
const CANVAS = SIZE * 2

const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  CRC_TABLE[n] = c >>> 0
}

function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

function encodePng(rgba, width, height) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const offset = y * (width * 4 + 1)
    raw[offset] = 0 // filter: none
    rgba.copy(raw, offset + 1, y * width * 4, (y + 1) * width * 4)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function clamp(value) {
  return Math.max(0, Math.min(255, Math.round(value)))
}

function mix(a, b, t) {
  return a.map((value, index) => value + (b[index] - value) * t)
}

function renderCanvas(palette) {
  const rgba = Buffer.alloc(CANVAS * CANVAS * 4)
  const center = (CANVAS - 1) / 2
  for (let y = 0; y < CANVAS; y += 1) {
    for (let x = 0; x < CANVAS; x += 1) {
      const dx = x - center
      const dy = y - center
      const distance = Math.sqrt(dx * dx + dy * dy)

      // 径向渐变底色
      const glow = Math.max(0, 1 - distance / 300)
      let color = mix(palette.edge, palette.glow, glow ** 1.6)

      // 32px 网格
      if (x % 32 === 0 || y % 32 === 0) color = mix(color, palette.grid, 0.42)

      // 四道同心圆环
      for (const radius of [44, 96, 152, 212]) {
        const band = Math.abs(distance - radius)
        if (band < 2.4) color = mix(color, palette.ring, 0.88 - band * 0.22)
      }

      // 中心十字准星
      if (Math.abs(dx) < 1.6 && distance < 34) color = palette.ring
      if (Math.abs(dy) < 1.6 && distance < 34) color = palette.ring

      // 角落斜纹
      if (x + y < 64 && (x + y) % 12 < 4) color = mix(color, palette.grid, 0.3)

      const offset = (y * CANVAS + x) * 4
      rgba[offset] = clamp(color[0])
      rgba[offset + 1] = clamp(color[1])
      rgba[offset + 2] = clamp(color[2])
      rgba[offset + 3] = 255
    }
  }
  return rgba
}

const palettes = {
  a: { edge: [4, 14, 34], glow: [24, 118, 176], grid: [70, 180, 220], ring: [205, 247, 255] },
  b: { edge: [22, 8, 38], glow: [140, 75, 190], grid: [230, 170, 110], ring: [255, 236, 200] },
}

for (const [name, palette] of Object.entries(palettes)) {
  const canvas = renderCanvas(palette)
  for (let col = 0; col < 2; col += 1) {
    for (let row = 0; row < 2; row += 1) {
      const tile = Buffer.alloc(SIZE * SIZE * 4)
      for (let y = 0; y < SIZE; y += 1) {
        const srcStart = ((row * SIZE + y) * CANVAS + col * SIZE) * 4
        canvas.copy(tile, y * SIZE * 4, srcStart, srcStart + SIZE * 4)
      }
      const dir = resolve(outRoot, name, String(LEVEL), String(TILE_X[col]))
      mkdirSync(dir, { recursive: true })
      const file = resolve(dir, `${TILE_Y[row]}.png`)
      writeFileSync(file, encodePng(tile, SIZE, SIZE))
      console.log(`generated ${name}/{z}/${TILE_X[col]}/${TILE_Y[row]}.png`)
    }
  }
}
