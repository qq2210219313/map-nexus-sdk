import type { EntityOpsKit } from './entity-ops'

export const KITS_D: EntityOpsKit[] = [
  {
    key: 'path',
    label: '轨迹',
    styleName: 'PathStyle',
    geometry: 'samples',
    helper: `map.clock.set({
  startTime: '2026-01-01T00:00:00Z',
  stopTime: '2026-01-01T00:20:00Z',
  currentTime: '2026-01-01T00:16:00Z',
  multiplier: 1,
  shouldAnimate: false,
})

const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.path({
    id,
    samples: [
      { time: '2026-01-01T00:10:00Z', position: at(dx - 0.0055, dy - 0.003, 140) },
      { time: '2026-01-01T00:12:00Z', position: at(dx - 0.002, dy + 0.003, 320) },
      { time: '2026-01-01T00:14:00Z', position: at(dx + 0.0015, dy - 0.002, 180) },
      { time: '2026-01-01T00:16:00Z', position: at(dx + 0.0055, dy + 0.003, 380) },
    ],
    style: { width: 6, color: '#ffcf70', leadTime: 0, trailTime: 1200, resolution: 30, ...style },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'linear', note: 'linear 线性插值', style: "{ interpolation: { type: 'linear' } }" },
      { key: 'lagrange', note: 'lagrange 3 阶插值', style: "{ interpolation: { type: 'lagrange', degree: 3 } }" },
      { key: 'hermite', note: 'hermite 2 阶插值', style: "{ interpolation: { type: 'hermite', degree: 2 } }" },
      { key: 'thick', note: '加粗 + 半透明：width 12', style: "{ width: 12, color: '#5ee8ff99' }" },
      { key: 'tail', note: '短尾迹：trailTime 300', style: '{ trailTime: 300 }' },
      { key: 'bidirectional', note: '双向时间窗：lead + trail = 300', style: '{ leadTime: 300, trailTime: 300 }' },
      { key: 'resolution', note: 'resolution 5 + 距离显隐', style: "{ width: 4, color: '#a78bfa', resolution: 5, distanceDisplayCondition: { near: 0, far: 30000 } }" },
    ],
    hiddenStyle: "{ width: 7, color: '#ff6ec7' }",
    updateBody: `const a = 'atlas-path-up-a'
const b = 'atlas-path-up-b'
const c = 'atlas-path-up-c'
const d = 'atlas-path-up-d'

draw(a, '① 只更新 samples：换成另一条轨迹', -0.021, 0.002, {})
draw(b, '② 只更新 style：加粗为 10 + 青色', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：samples + style + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：trailTime 300 → 短尾迹', 0.021, 0.002, {})

// ① 只换 samples：时间保持同一时间窗
map.entity.update(a, {
  samples: [
    { time: '2026-01-01T00:10:00Z', position: at(-0.026, 0.004, 260) },
    { time: '2026-01-01T00:12:00Z', position: at(-0.024, 0.016, 120) },
    { time: '2026-01-01T00:14:00Z', position: at(-0.018, 0.008, 340) },
    { time: '2026-01-01T00:16:00Z', position: at(-0.016, 0.016, 200) },
  ],
})

// ② 只换 style：整块替换
map.entity.update(b, {
  style: { width: 10, color: '#5ee8ff', trailTime: 1200, resolution: 30, interpolation: { type: 'linear' } },
})

// ③ 三参类型重载：新轨迹 + hermite 插值 + meta
map.entity.update(c, 'entity:path', {
  samples: [
    { time: '2026-01-01T00:10:00Z', position: at(0.002, 0.004, 260) },
    { time: '2026-01-01T00:12:00Z', position: at(0.006, 0.016, 120) },
    { time: '2026-01-01T00:14:00Z', position: at(0.010, 0.008, 340) },
    { time: '2026-01-01T00:16:00Z', position: at(0.014, 0.016, 200) },
  ],
  style: {
    width: 8,
    color: '#ff6ec7',
    leadTime: 0,
    trailTime: 1200,
    resolution: 20,
    interpolation: { type: 'hermite', degree: 2 },
  },
  meta: { revision: 2 },
})

// ④ 再次更新：缩短尾迹，只显示最近 300 秒
map.entity.update(d, {
  style: {
    width: 7,
    color: '#5df2b3',
    trailTime: 300,
    resolution: 20,
    interpolation: { type: 'linear' },
  },
})

const info = map.entity.get(c, 'entity:path')
log('update 后 samples=' + info.samples.length + '，color=' + info.style.color + '，trailTime=' + info.style.trailTime)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-path-up-tag', 'path 用 samples 更新轨迹；clock 当前 00:16，trailTime 决定可见尾迹长度', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：换轨迹采样、加粗换色、新轨迹 + hermite + meta、再次缩短 trailTime。',
    updateScenarios: ['只更新 samples', '整块替换 style', '带 entity:path 的类型重载', 'hermite 插值与 resolution', '写入 meta', '再次 update 缩短尾迹'],
    getLogs: `log('style.color=' + typed.style.color + '，trailTime=' + typed.style.trailTime + '，interpolation=' + typed.style.interpolation.type)
log('samples=' + typed.samples.length + ' 个，meta=' + JSON.stringify(typed.meta))`,
  },
  {
    key: 'particleSystem',
    label: '粒子系统',
    styleName: 'ParticleSystemStyle',
    geometry: 'position',
    helper: `// 粒子系统的发射由 Cesium 时钟驱动：时钟暂停时不会产生新粒子，先让时钟走起来
map.clock.set({ shouldAnimate: true, multiplier: 1 })

const draw = (id, note, dx, dy, style, extra = {}, tint = '#d8f8ff') => {
  map.entity.particleSystem({
    id,
    position: at(dx, dy, 230),
    style: {
      image: SPARK_IMAGE,
      startColor: '#7ef4ff',
      endColor: '#a978ff00',
      startScale: 0.6,
      endScale: 1.8,
      minimumParticleLife: 1.2,
      maximumParticleLife: 2.8,
      minimumSpeed: 18,
      maximumSpeed: 70,
      minimumImageSize: { x: 6, y: 6 },
      maximumImageSize: { x: 26, y: 26 },
      emissionRate: 24,
      emitter: { type: 'sphere', radius: 24 },
      ...style,
    },
    ...extra,
  })
  caption(id + '-label', note, dx, dy - 0.0075, tint)
}`,
    variants: [
      { key: 'sphere', note: '球形 radius 24\n青色粒子', style: '{}' },
      { key: 'circle', note: '圆形 radius 80\n暖色粒子', style: "{ emitter: { type: 'circle', radius: 80 }, startColor: '#ffd27e', endColor: '#ff8a2b00', emissionRate: 36 }" },
      { key: 'cone', note: '锥形 angle 25°\n向上喷射', style: "{ emitter: { type: 'cone', angle: 25 }, minimumSpeed: 34, maximumSpeed: 90 }" },
      { key: 'box', note: '盒形 120×120×40', style: "{ emitter: { type: 'box', length: 120, width: 120, height: 40 } }" },
      { key: 'pink', note: '粉紫配色\n更小粒子', style: "{ startColor: '#ff9be8', endColor: '#ff3fae00', minimumImageSize: { x: 4, y: 4 }, maximumImageSize: { x: 18, y: 18 }, emissionRate: 32 }" },
      { key: 'burst', note: 'bursts 爆发\nlifetime 8', style: "{ bursts: [{ time: 1, minimum: 12, maximum: 20 }], lifetime: 8, loop: true }" },
      { key: 'meters', note: 'sizeInMeters\n30–90 米粒子', style: "{ sizeInMeters: true, minimumImageSize: { x: 30, y: 30 }, maximumImageSize: { x: 90, y: 90 }, minimumSpeed: 30, maximumSpeed: 100 }" },
    ],
    hiddenStyle: "{ startColor: '#ff6ec7', endColor: '#ff6ec700' }",
    updateBody: `const a = 'atlas-particleSystem-up-a'
const b = 'atlas-particleSystem-up-b'
const c = 'atlas-particleSystem-up-c'
const d = 'atlas-particleSystem-up-d'

draw(a, '① 只更新 position：上移到 340 米', -0.021, 0.002, {})
draw(b, '② 只更新 style：换成锥形 + 暖色 + 50/s', -0.007, 0.002, {})
draw(c, '③ 三参类型重载：球形发射器 + bursts + meta', 0.007, 0.002, {})
draw(d, '④ 再次 update：更小更慢的绿色粒子', 0.021, 0.002, {})

// ① 只改位置
map.entity.update(a, { position: at(-0.021, 0.014, 340) })

// ② 只换 style：image / emitter / 颜色 / 尺寸 / emissionRate 整套替换
map.entity.update(b, {
  style: {
    image: SPARK_IMAGE,
    startColor: '#ffcf70',
    endColor: '#ff6ec700',
    startScale: 0.5,
    endScale: 2.4,
    minimumParticleLife: 1,
    maximumParticleLife: 2.4,
    minimumSpeed: 20,
    maximumSpeed: 80,
    minimumImageSize: { x: 8, y: 8 },
    maximumImageSize: { x: 32, y: 32 },
    emissionRate: 50,
    emitter: { type: 'cone', angle: 24 },
    loop: true,
  },
})

// ③ 三参类型重载：球形发射器 + bursts + lifetime + meta
map.entity.update(c, 'entity:particleSystem', {
  style: {
    image: SPARK_IMAGE,
    startColor: '#7ef4ff',
    endColor: '#a978ff00',
    startScale: 0.6,
    endScale: 1.8,
    minimumParticleLife: 1.2,
    maximumParticleLife: 2.8,
    minimumSpeed: 18,
    maximumSpeed: 70,
    minimumImageSize: { x: 6, y: 6 },
    maximumImageSize: { x: 26, y: 26 },
    emissionRate: 30,
    emitter: { type: 'sphere', radius: 40 },
    bursts: [{ time: 1, minimum: 12, maximum: 20 }],
    loop: true,
    lifetime: 12,
  },
  meta: { revision: 2 },
})

// ④ 再次更新：更小更慢的绿色粒子
map.entity.update(d, {
  style: {
    image: SPARK_IMAGE,
    startColor: '#5df2b3',
    endColor: '#5df2b300',
    startScale: 0.4,
    endScale: 1.2,
    minimumParticleLife: 1.5,
    maximumParticleLife: 3.2,
    minimumSpeed: 10,
    maximumSpeed: 40,
    minimumImageSize: { x: 4, y: 4 },
    maximumImageSize: { x: 16, y: 16 },
    emissionRate: 22,
    emitter: { type: 'circle', radius: 60 },
  },
})

const info = map.entity.get(c, 'entity:particleSystem')
log('update 后 emissionRate=' + info.style.emissionRate + '，emitter.type=' + info.style.emitter.type)
log('meta=' + JSON.stringify(info.meta))
caption('atlas-particleSystem-up-tag', 'particleSystem 同样走统一的 update：整块替换 style 后会重建运行时粒子系统', 0, -0.008, '#ffe7b0')`,
    updateSummary: '4 个不同更新剧本：上移发射器、换锥形 + 暖色 + 高频、球形 + bursts + meta、再次改成慢速绿色。',
    updateScenarios: ['只更新 position', '整块替换 style', '带 entity:particleSystem 的类型重载', 'emitter 与 emissionRate', '写入 meta', '再次 update 覆盖旧样式'],
    getLogs: `log('style.emitter.type=' + typed.style.emitter.type + '，emissionRate=' + typed.style.emissionRate)
log('position.height=' + typed.position.height + '，meta=' + JSON.stringify(typed.meta))`,
  },
]
