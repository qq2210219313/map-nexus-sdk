import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type {
  EventHandler,
  PostProcessAddOptions,
  PostProcessAmbientOcclusionOptions,
  PostProcessBloomOptions,
  PostProcessBuiltinInfo,
  PostProcessBuiltinSetOptions,
  PostProcessTonemapper,
} from '../types/public'
import type { SceneContext } from './context'

interface PostProcessState {
  id: string
  stage: Cesium.PostProcessStage
  options: PostProcessAddOptions
}

export interface PostProcessInfo extends PostProcessAddOptions {
  id: string
}

const TONEMAPPERS: readonly PostProcessTonemapper[] = [
  'pbrNeutral',
  'aces',
  'filmic',
  'reinhard',
  'modifiedReinhard',
]
const BUILTIN_KEYS = ['hdr', 'tonemapper', 'exposure', 'fxaa', 'bloom', 'ambientOcclusion'] as const
const BLOOM_KEYS = ['enabled', 'contrast', 'brightness', 'delta', 'sigma', 'stepSize', 'glowOnly'] as const
const AO_KEYS = [
  'enabled',
  'intensity',
  'bias',
  'lengthCap',
  'directionCount',
  'stepCount',
  'ambientOcclusionOnly',
] as const

/** 后处理管理（地图级，不进内容同步） */
export class PostProcessManager {
  private readonly ctx: SceneContext
  private readonly stages = new Map<string, PostProcessState>()

  constructor(ctx: SceneContext) {
    this.ctx = ctx
    ctx.onDestroy(() => {
      for (const state of this.stages.values()) {
        if (!ctx.viewer.isDestroyed() && ctx.viewer.scene.postProcessStages.contains(state.stage)) {
          ctx.viewer.scene.postProcessStages.remove(state.stage)
        }
      }
      this.stages.clear()
    })
  }

  add(options: PostProcessAddOptions): string {
    this.ctx.assertAlive()
    const normalized = normalizePostProcessOptions(options)
    const stage = this.createStage(normalized)
    this.ctx.viewer.scene.postProcessStages.add(stage)
    const id = this.ctx.ids.next('postProcess')
    this.stages.set(id, { id, stage, options: normalized })
    this.ctx.bus.emit('postProcess', 'add', { id, snapshot: this.snapshot(id) })
    return id
  }

  remove(id: string): void {
    this.ctx.assertAlive()
    const state = this.require(id)
    this.ctx.viewer.scene.postProcessStages.remove(state.stage)
    this.stages.delete(id)
    this.ctx.bus.emit('postProcess', 'remove', { id, snapshot: state.options })
  }

  update(id: string, patch: Partial<PostProcessAddOptions>): void {
    this.ctx.assertAlive()
    const state = this.require(id)
    if (!patch || typeof patch !== 'object') throw new TypeError('postProcess update 参数必须是对象')
    const merged = normalizePostProcessOptions({ ...state.options, ...patch })
    this.ctx.viewer.scene.postProcessStages.remove(state.stage)
    const stage = this.createStage(merged)
    this.ctx.viewer.scene.postProcessStages.add(stage)
    state.stage = stage
    state.options = merged
    this.ctx.bus.emit('postProcess', 'update', { id, snapshot: this.snapshot(id) })
  }

  /**
   * 设置 Cesium 原生内置后处理（FXAA / HBAO / Bloom / HDR 色调映射与曝光）。
   * 仅改传入字段；内置后处理是集合上的固定单例，不进入 add/remove/list 的自定义 stage 列表。
   */
  setBuiltin(options: PostProcessBuiltinSetOptions): void {
    this.ctx.assertAlive()
    const patch = normalizePostProcessBuiltinSetOptions(options)
    const scene = this.ctx.viewer.scene
    if (patch.hdr === true && !scene.highDynamicRangeSupported) {
      throw new Error('当前 WebGL 上下文不支持高动态范围渲染，无法开启 postProcess.hdr')
    }
    const before = this.getBuiltin()
    try {
      this.applyBuiltinPatch(patch)
    } catch (error) {
      try {
        this.applyBuiltinInfo(before)
      } catch {
        // 保留原始异常；恢复失败不应覆盖更有价值的设置错误。
      }
      throw error
    }
    this.ctx.bus.emit('postProcess', 'change', { snapshot: this.getBuiltin() })
  }

  /** 读取 Cesium 原生内置后处理的当前有效配置 */
  getBuiltin(): PostProcessBuiltinInfo {
    this.ctx.assertAlive()
    const scene = this.ctx.viewer.scene
    const stages = scene.postProcessStages
    const bloom = stages.bloom
    const ao = stages.ambientOcclusion
    return {
      hdr: scene.highDynamicRange,
      tonemapper: fromCesiumTonemapper(stages.tonemapper),
      exposure: stages.exposure,
      fxaa: stages.fxaa.enabled,
      bloom: {
        enabled: bloom.enabled,
        contrast: bloom.uniforms.contrast,
        brightness: bloom.uniforms.brightness,
        delta: bloom.uniforms.delta,
        sigma: bloom.uniforms.sigma,
        stepSize: bloom.uniforms.stepSize,
        glowOnly: bloom.uniforms.glowOnly,
      },
      ambientOcclusion: {
        enabled: ao.enabled,
        intensity: ao.uniforms.intensity,
        bias: ao.uniforms.bias,
        lengthCap: ao.uniforms.lengthCap,
        directionCount: ao.uniforms.directionCount,
        stepCount: ao.uniforms.stepCount,
        ambientOcclusionOnly: ao.uniforms.ambientOcclusionOnly,
      },
    }
  }

  list(): PostProcessInfo[] {
    this.ctx.assertAlive()
    return [...this.stages.values()].map((state) => ({ id: state.id, ...toJsonValue<PostProcessAddOptions>(state.options, 'postProcess options') }))
  }

  get(id: string): PostProcessInfo | null {
    this.ctx.assertAlive()
    const state = this.stages.get(id)
    return state ? { id, ...toJsonValue<PostProcessAddOptions>(state.options, 'postProcess options') } : null
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `postProcess:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  private createStage(options: PostProcessAddOptions): Cesium.PostProcessStage {
    return new Cesium.PostProcessStage({
      fragmentShader: options.fragmentShader,
      uniforms: options.uniforms,
      textureScale: options.textureScale,
      sampleMode:
        options.sampleMode === 'nearest'
          ? Cesium.PostProcessStageSampleMode.NEAREST
          : Cesium.PostProcessStageSampleMode.LINEAR,
    })
  }

  private snapshot(id: string): PostProcessInfo {
    const state = this.require(id)
    return { id, ...toJsonValue<PostProcessAddOptions>(state.options, 'postProcess options') }
  }

  private require(id: string): PostProcessState {
    const state = this.stages.get(id)
    if (!state) throw new Error(`后处理 "${id}" 不存在`)
    return state
  }

  private applyBuiltinPatch(patch: PostProcessBuiltinSetOptions): void {
    const scene = this.ctx.viewer.scene
    const stages = scene.postProcessStages
    if (patch.tonemapper !== undefined) stages.tonemapper = toCesiumTonemapper(patch.tonemapper)
    if (patch.exposure !== undefined) stages.exposure = patch.exposure
    if (patch.hdr !== undefined) scene.highDynamicRange = patch.hdr
    if (patch.fxaa !== undefined) stages.fxaa.enabled = patch.fxaa
    if (patch.bloom) {
      if (patch.bloom.contrast !== undefined) stages.bloom.uniforms.contrast = patch.bloom.contrast
      if (patch.bloom.brightness !== undefined) stages.bloom.uniforms.brightness = patch.bloom.brightness
      if (patch.bloom.delta !== undefined) stages.bloom.uniforms.delta = patch.bloom.delta
      if (patch.bloom.sigma !== undefined) stages.bloom.uniforms.sigma = patch.bloom.sigma
      if (patch.bloom.stepSize !== undefined) stages.bloom.uniforms.stepSize = patch.bloom.stepSize
      if (patch.bloom.glowOnly !== undefined) stages.bloom.uniforms.glowOnly = patch.bloom.glowOnly
      if (patch.bloom.enabled !== undefined) stages.bloom.enabled = patch.bloom.enabled
    }
    if (patch.ambientOcclusion) {
      if (patch.ambientOcclusion.intensity !== undefined) {
        stages.ambientOcclusion.uniforms.intensity = patch.ambientOcclusion.intensity
      }
      if (patch.ambientOcclusion.bias !== undefined) stages.ambientOcclusion.uniforms.bias = patch.ambientOcclusion.bias
      if (patch.ambientOcclusion.lengthCap !== undefined) {
        stages.ambientOcclusion.uniforms.lengthCap = patch.ambientOcclusion.lengthCap
      }
      if (patch.ambientOcclusion.directionCount !== undefined) {
        stages.ambientOcclusion.uniforms.directionCount = patch.ambientOcclusion.directionCount
      }
      if (patch.ambientOcclusion.stepCount !== undefined) {
        stages.ambientOcclusion.uniforms.stepCount = patch.ambientOcclusion.stepCount
      }
      if (patch.ambientOcclusion.ambientOcclusionOnly !== undefined) {
        stages.ambientOcclusion.uniforms.ambientOcclusionOnly =
          patch.ambientOcclusion.ambientOcclusionOnly
      }
      if (patch.ambientOcclusion.enabled !== undefined) {
        stages.ambientOcclusion.enabled = patch.ambientOcclusion.enabled
      }
    }
  }

  private applyBuiltinInfo(info: PostProcessBuiltinInfo): void {
    const scene = this.ctx.viewer.scene
    const stages = scene.postProcessStages
    stages.tonemapper = toCesiumTonemapper(info.tonemapper)
    stages.exposure = info.exposure
    scene.highDynamicRange = info.hdr
    stages.fxaa.enabled = info.fxaa
    stages.bloom.uniforms.contrast = info.bloom.contrast
    stages.bloom.uniforms.brightness = info.bloom.brightness
    stages.bloom.uniforms.delta = info.bloom.delta
    stages.bloom.uniforms.sigma = info.bloom.sigma
    stages.bloom.uniforms.stepSize = info.bloom.stepSize
    stages.bloom.uniforms.glowOnly = info.bloom.glowOnly
    stages.bloom.enabled = info.bloom.enabled
    stages.ambientOcclusion.uniforms.intensity = info.ambientOcclusion.intensity
    stages.ambientOcclusion.uniforms.bias = info.ambientOcclusion.bias
    stages.ambientOcclusion.uniforms.lengthCap = info.ambientOcclusion.lengthCap
    stages.ambientOcclusion.uniforms.directionCount = info.ambientOcclusion.directionCount
    stages.ambientOcclusion.uniforms.stepCount = info.ambientOcclusion.stepCount
    stages.ambientOcclusion.uniforms.ambientOcclusionOnly = info.ambientOcclusion.ambientOcclusionOnly
    stages.ambientOcclusion.enabled = info.ambientOcclusion.enabled
  }
}

function normalizePostProcessOptions(options: unknown): PostProcessAddOptions {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('postProcess 参数必须是对象')
  }
  const source = options as Record<string, unknown>
  if (typeof source.fragmentShader !== 'string' || source.fragmentShader.length === 0) {
    throw new TypeError('postProcess.fragmentShader 必须是非空字符串')
  }
  const allowed = new Set(['fragmentShader', 'uniforms', 'textureScale', 'sampleMode'])
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`postProcess 不支持字段 "${key}"`)
  }
  if (source.textureScale !== undefined) {
    if (typeof source.textureScale !== 'number' || !Number.isFinite(source.textureScale) || source.textureScale <= 0) {
      throw new TypeError('postProcess.textureScale 必须是正数')
    }
  }
  if (source.sampleMode !== undefined && source.sampleMode !== 'nearest' && source.sampleMode !== 'linear') {
    throw new TypeError('postProcess.sampleMode 必须是 nearest 或 linear')
  }
  return toJsonValue<PostProcessAddOptions>(source, 'postProcess options')
}

/** 校验并归一化 Cesium 原生内置后处理配置入口（仅保留显式提供的字段） */
export function normalizePostProcessBuiltinSetOptions(options: unknown): PostProcessBuiltinSetOptions {
  const source = asRecord(options, 'postProcess builtin 参数')
  assertAllowed(source, BUILTIN_KEYS, 'postProcess builtin')
  const result: PostProcessBuiltinSetOptions = {}
  assignBoolean(result, 'hdr', source.hdr, 'postProcess.hdr')
  assignBoolean(result, 'fxaa', source.fxaa, 'postProcess.fxaa')
  assignNumber(result, 'exposure', source.exposure, 'postProcess.exposure', { exclusiveMin: 0 })
  if (source.tonemapper !== undefined) {
    if (!TONEMAPPERS.includes(source.tonemapper as PostProcessTonemapper)) {
      throw new TypeError(`postProcess.tonemapper 必须是 ${TONEMAPPERS.join('、')}`)
    }
    result.tonemapper = source.tonemapper as PostProcessTonemapper
  }
  if (source.bloom !== undefined) result.bloom = normalizeBloomOptions(source.bloom)
  if (source.ambientOcclusion !== undefined) {
    result.ambientOcclusion = normalizeAmbientOcclusionOptions(source.ambientOcclusion)
  }
  return result
}

function normalizeBloomOptions(value: unknown): PostProcessBloomOptions {
  const source = asRecord(value, 'postProcess.bloom')
  assertAllowed(source, BLOOM_KEYS, 'postProcess.bloom')
  const result: PostProcessBloomOptions = {}
  assignBoolean(result, 'enabled', source.enabled, 'postProcess.bloom.enabled')
  assignBoolean(result, 'glowOnly', source.glowOnly, 'postProcess.bloom.glowOnly')
  assignNumber(result, 'contrast', source.contrast, 'postProcess.bloom.contrast')
  assignNumber(result, 'brightness', source.brightness, 'postProcess.bloom.brightness')
  assignNumber(result, 'delta', source.delta, 'postProcess.bloom.delta', { exclusiveMin: 0 })
  assignNumber(result, 'sigma', source.sigma, 'postProcess.bloom.sigma', { exclusiveMin: 0 })
  assignNumber(result, 'stepSize', source.stepSize, 'postProcess.bloom.stepSize', { exclusiveMin: 0 })
  return result
}

function normalizeAmbientOcclusionOptions(value: unknown): PostProcessAmbientOcclusionOptions {
  const source = asRecord(value, 'postProcess.ambientOcclusion')
  assertAllowed(source, AO_KEYS, 'postProcess.ambientOcclusion')
  const result: PostProcessAmbientOcclusionOptions = {}
  assignBoolean(result, 'enabled', source.enabled, 'postProcess.ambientOcclusion.enabled')
  assignBoolean(
    result,
    'ambientOcclusionOnly',
    source.ambientOcclusionOnly,
    'postProcess.ambientOcclusion.ambientOcclusionOnly',
  )
  assignNumber(result, 'intensity', source.intensity, 'postProcess.ambientOcclusion.intensity', { min: 0 })
  assignNumber(result, 'bias', source.bias, 'postProcess.ambientOcclusion.bias', { min: 0 })
  assignNumber(result, 'lengthCap', source.lengthCap, 'postProcess.ambientOcclusion.lengthCap', { exclusiveMin: 0 })
  assignNumber(result, 'directionCount', source.directionCount, 'postProcess.ambientOcclusion.directionCount', {
    integer: true,
    min: 1,
  })
  assignNumber(result, 'stepCount', source.stepCount, 'postProcess.ambientOcclusion.stepCount', {
    integer: true,
    min: 1,
  })
  return result
}

function toCesiumTonemapper(value: PostProcessTonemapper): Cesium.Tonemapper {
  switch (value) {
    case 'aces':
      return Cesium.Tonemapper.ACES
    case 'filmic':
      return Cesium.Tonemapper.FILMIC
    case 'reinhard':
      return Cesium.Tonemapper.REINHARD
    case 'modifiedReinhard':
      return Cesium.Tonemapper.MODIFIED_REINHARD
    default:
      return Cesium.Tonemapper.PBR_NEUTRAL
  }
}

function fromCesiumTonemapper(value: Cesium.Tonemapper): PostProcessTonemapper {
  switch (value) {
    case Cesium.Tonemapper.ACES:
      return 'aces'
    case Cesium.Tonemapper.FILMIC:
      return 'filmic'
    case Cesium.Tonemapper.REINHARD:
      return 'reinhard'
    case Cesium.Tonemapper.MODIFIED_REINHARD:
      return 'modifiedReinhard'
    default:
      return 'pbrNeutral'
  }
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} 必须是对象`)
  }
  return value as Record<string, unknown>
}

function assertAllowed(source: Record<string, unknown>, allowed: readonly string[], label: string): void {
  const allowedSet = new Set(allowed)
  for (const key of Object.keys(source)) {
    if (!allowedSet.has(key)) throw new TypeError(`${label} 不支持字段 "${key}"`)
  }
}

function assignBoolean<T extends object>(target: T, key: keyof T & string, value: unknown, label: string): void {
  if (value === undefined) return
  if (typeof value !== 'boolean') throw new TypeError(`${label} 必须是布尔值`)
  ;(target as Record<string, unknown>)[key] = value
}

function assignNumber<T extends object>(
  target: T,
  key: keyof T & string,
  value: unknown,
  label: string,
  options: { min?: number; exclusiveMin?: number; integer?: boolean } = {},
): void {
  if (value === undefined) return
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${label} 必须是有限数字`)
  if (options.integer && !Number.isInteger(value)) throw new TypeError(`${label} 必须是整数`)
  if (options.min !== undefined && value < options.min) throw new TypeError(`${label} 不能小于 ${options.min}`)
  if (options.exclusiveMin !== undefined && value <= options.exclusiveMin) {
    throw new TypeError(`${label} 必须大于 ${options.exclusiveMin}`)
  }
  ;(target as Record<string, unknown>)[key] = value
}
