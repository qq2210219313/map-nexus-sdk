import * as Cesium from 'cesium'
import type { LayerManager } from '../layer/LayerManager'
import type { EntityRegistry } from '../entity/EntityRegistry'
import type {
  Cartesian3Like,
  EntityInfo,
  LngLatHeight,
  MouseEventPayload,
  PickResult,
} from '../types/public'
import { cartesianToLngLat, fromCartesian3Like, toCartesian3Like } from '../utils/coord'

type MouseType = 'leftClick' | 'rightClick' | 'move'

interface MouseSubscription {
  type: MouseType
  callback: (payload: MouseEventPayload) => void
}

const MOUSE_EVENT_TYPE: Record<MouseType, number> = {
  leftClick: Cesium.ScreenSpaceEventType.LEFT_CLICK,
  rightClick: Cesium.ScreenSpaceEventType.RIGHT_CLICK,
  move: Cesium.ScreenSpaceEventType.MOUSE_MOVE,
}

const MOUSE_POSITION_KEY: Record<MouseType, 'position' | 'endPosition'> = {
  leftClick: 'position',
  rightClick: 'position',
  move: 'endPosition',
}

/** 鼠标事件与拾取（不纳入 onAny、不进同步；不承担坐标转换） */
export class MouseEventManager {
  private readonly handler: Cesium.ScreenSpaceEventHandler
  private readonly subscriptions = new Map<string, MouseSubscription>()
  private readonly activeTypes = new Set<MouseType>()
  private seq = 0

  constructor(
    private readonly viewer: Cesium.Viewer,
    private readonly registry: EntityRegistry,
    private readonly layer: LayerManager,
    private readonly assertAlive: () => void,
    private readonly resolveExternalEntity?: (entity: Cesium.Entity) => EntityInfo | null,
  ) {
    this.handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)
  }

  leftClick(cb: (e: MouseEventPayload) => void): string {
    return this.subscribe('leftClick', cb)
  }

  unLeftClick(token: string): void {
    this.unsubscribe('leftClick', token)
  }

  rightClick(cb: (e: MouseEventPayload) => void): string {
    return this.subscribe('rightClick', cb)
  }

  unRightClick(token: string): void {
    this.unsubscribe('rightClick', token)
  }

  move(cb: (e: MouseEventPayload) => void): string {
    return this.subscribe('move', cb)
  }

  unMove(token: string): void {
    this.unsubscribe('move', token)
  }

  /** 通用取消订阅（等价于对应的 unXxx） */
  off(token: string): void {
    const record = this.subscriptions.get(token)
    if (!record) return
    this.unsubscribe(record.type, token)
  }

  pick(screen: { x: number; y: number }): PickResult[] {
    this.assertAlive()
    if (!screen || typeof screen.x !== 'number' || typeof screen.y !== 'number') {
      throw new TypeError('pick 需要 { x, y } 屏幕坐标')
    }
    const windowPosition = new Cesium.Cartesian2(screen.x, screen.y)
    const picked = this.viewer.scene.drillPick(windowPosition, 10)
    const worldCartesian = this.pickWorldPosition(windowPosition, picked)
    const world: Cartesian3Like = worldCartesian
      ? toCartesian3Like(worldCartesian)
      : { x: 0, y: 0, z: 0 }
    const result: PickResult[] = []
    const seen = new Set<string>()
    for (const item of picked) {
      const pickedEntity = resolvePickedEntity(item)
      let info: EntityInfo | null = null
      let key = ''
      if (pickedEntity && this.resolveExternalEntity) {
        const feature = this.resolveExternalEntity(pickedEntity)
        if (feature) {
          info = feature
          key = `feature:${(feature as { dataSourceId?: string }).dataSourceId ?? ''}:${feature.id}`
        }
      }
      if (!info) {
        const objectId = resolvePickedObjectId(item)
        if (!objectId || !this.registry.has(objectId)) continue
        info = this.registry.get(objectId)
        if (info) key = `object:${info.id}`
      }
      if (!info) continue
      if (seen.has(key)) continue
      // 隐藏图层中的对象不返回（防御性过滤，不依赖 Cesium 拾取细节）
      if (!this.layer.isVisible(info.layerId)) continue
      seen.add(key)
      result.push({ ...info, screen: { x: screen.x, y: screen.y }, mouse: { x: screen.x, y: screen.y }, world })
    }
    return result
  }

  /** @internal 地图销毁时调用 */
  destroy(): void {
    this.subscriptions.clear()
    this.activeTypes.clear()
    try {
      if (!this.handler.isDestroyed()) this.handler.destroy()
    } catch {
      // 忽略销毁异常
    }
  }

  private subscribe(type: MouseType, cb: (payload: MouseEventPayload) => void): string {
    this.assertAlive()
    if (typeof cb !== 'function') throw new TypeError('鼠标事件回调必须是函数')
    if (!this.activeTypes.has(type)) {
      this.handler.setInputAction((movement: unknown) => this.handleInput(type, movement), MOUSE_EVENT_TYPE[type])
      this.activeTypes.add(type)
    }
    this.seq += 1
    const token = `mouse-${this.seq}`
    this.subscriptions.set(token, { type, callback: cb })
    return token
  }

  private unsubscribe(type: MouseType, token: string): void {
    const record = this.subscriptions.get(token)
    if (!record) return
    if (record.type !== type) {
      throw new Error(`订阅 ${token} 不是 ${type} 事件`)
    }
    this.subscriptions.delete(token)
    let remaining = false
    for (const current of this.subscriptions.values()) {
      if (current.type === type) {
        remaining = true
        break
      }
    }
    if (!remaining) {
      this.activeTypes.delete(type)
      try {
        this.handler.removeInputAction(MOUSE_EVENT_TYPE[type])
      } catch {
        // 地图可能已销毁
      }
    }
  }

  private handleInput(type: MouseType, movement: unknown): void {
    if (this.viewer.isDestroyed()) return
    const source = movement as Record<string, unknown>
    const position = source[MOUSE_POSITION_KEY[type]] as Cesium.Cartesian2 | undefined
    if (!position) return
    const payload: MouseEventPayload = {
      screen: { x: position.x, y: position.y },
      ...(source.pointerEvent ? { nativeEvent: source.pointerEvent as MouseEvent } : {}),
    }
    const cartesian = this.pickWorldPosition(position, [])
    if (cartesian) {
      payload.cartesian = toCartesian3Like(cartesian)
      payload.lngLat = cartesianToLngLat(cartesian)
    }
    for (const subscription of [...this.subscriptions.values()]) {
      if (subscription.type !== type) continue
      try {
        subscription.callback(payload)
      } catch (error) {
        console.error('[xingshu-sdk] 鼠标事件回调执行失败', error)
      }
    }
  }

  private pickWorldPosition(
    windowPosition: Cesium.Cartesian2,
    picked: readonly unknown[],
  ): Cesium.Cartesian3 | undefined {
    const { scene, camera } = this.viewer
    try {
      const depth = scene.pickPosition(windowPosition)
      if (depth) return depth
    } catch {
      // pickPosition 需要 depthTexture 支持，失败时走地球表面拾取
    }
    const ray = camera.getPickRay(windowPosition)
    if (ray) {
      const globeHit = scene.globe.pick(ray, scene)
      if (globeHit) return globeHit
    }
    for (const item of picked) {
      const position = (item as { position?: unknown })?.position
      if (position && typeof position === 'object' && 'x' in position && 'y' in position && 'z' in position) {
        return position as Cesium.Cartesian3
      }
    }
    return undefined
  }
}

function resolvePickedObjectId(picked: unknown): string | null {
  if (!picked || typeof picked !== 'object') return null
  const id = (picked as { id?: unknown }).id
  if (typeof id === 'string') return id
  if (id && typeof id === 'object' && typeof (id as { id?: unknown }).id === 'string') {
    return (id as { id: string }).id
  }
  return null
}

function resolvePickedEntity(picked: unknown): Cesium.Entity | null {
  if (!picked || typeof picked !== 'object') return null
  const id = (picked as { id?: unknown }).id
  return id instanceof Cesium.Entity ? id : null
}

export type { EntityInfo, LngLatHeight }
