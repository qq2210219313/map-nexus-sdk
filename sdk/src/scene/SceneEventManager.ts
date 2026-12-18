import type { SceneContext } from './context'

interface SceneEventRecord {
  remove: () => void
}

/** 场景事件：只透传原始事件，不纳入 onAny、不进同步 */
export class SceneEventManager {
  private readonly ctx: SceneContext
  private readonly handlers = new Map<string, SceneEventRecord>()
  private seq = 0

  constructor(ctx: SceneContext) {
    this.ctx = ctx
    ctx.onDestroy(() => this.clear())
  }

  on(type: string, cb: (event: unknown) => void): string {
    this.ctx.assertAlive()
    if (typeof cb !== 'function') throw new TypeError('sceneEvent 回调必须是函数')
    const remove = this.resolveEvent(type, cb)
    this.seq += 1
    const token = `scene-${this.seq}`
    this.handlers.set(token, { remove })
    return token
  }

  off(token: string): void {
    const record = this.handlers.get(token)
    if (!record) return
    record.remove()
    this.handlers.delete(token)
  }

  private resolveEvent(type: string, cb: (event: unknown) => void): () => void {
    const { viewer } = this.ctx
    const invoke = (event: unknown): void => {
      try {
        cb(event)
      } catch (error) {
        console.error(`[xingshu-sdk] sceneEvent(${type}) 回调执行失败`, error)
      }
    }
    switch (type) {
      case 'postRender':
        return viewer.scene.postRender.addEventListener(invoke)
      case 'preRender':
        return viewer.scene.preRender.addEventListener(invoke)
      case 'preUpdate':
        return viewer.scene.preUpdate.addEventListener(invoke)
      case 'postUpdate':
        return viewer.scene.postUpdate.addEventListener(invoke)
      case 'renderError':
        return viewer.scene.renderError.addEventListener(invoke)
      case 'cameraChanged':
        return viewer.camera.changed.addEventListener(invoke)
      case 'cameraMoveStart':
        return viewer.camera.moveStart.addEventListener(invoke)
      case 'cameraMoveEnd':
        return viewer.camera.moveEnd.addEventListener(invoke)
      case 'morphStart':
        return viewer.scene.morphStart.addEventListener(invoke)
      case 'morphComplete':
        return viewer.scene.morphComplete.addEventListener(invoke)
      case 'tileLoadProgress':
        return viewer.scene.globe.tileLoadProgressEvent.addEventListener((remaining: number) => invoke(remaining))
      default:
        throw new Error(
          `不支持的场景事件类型 "${type}"，支持: postRender/preRender/preUpdate/postUpdate/renderError/cameraChanged/cameraMoveStart/cameraMoveEnd/morphStart/morphComplete/tileLoadProgress`,
        )
    }
  }

  private clear(): void {
    for (const record of this.handlers.values()) {
      try {
        record.remove()
      } catch {
        // 忽略清理异常
      }
    }
    this.handlers.clear()
  }
}
