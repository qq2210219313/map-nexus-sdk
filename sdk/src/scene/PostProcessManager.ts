import * as Cesium from 'cesium'
import { toJsonValue } from '../common/json'
import type { EventHandler, PostProcessAddOptions } from '../types/public'
import type { SceneContext } from './context'

interface PostProcessState {
  id: string
  stage: Cesium.PostProcessStage
  options: PostProcessAddOptions
}

export interface PostProcessInfo extends PostProcessAddOptions {
  id: string
}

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
