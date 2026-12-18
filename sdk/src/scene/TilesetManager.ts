import { toJsonValue } from '../common/json'
import type { EntityRegistry } from '../entity/EntityRegistry'
import type { EventBus } from '../map/EventBus'
import type {
  EntityInfo,
  EntityUpdatePatch,
  EventHandler,
  JsonValue,
  TilesetAddOptions,
  TilesetUpdateOptions,
} from '../types/public'

/** 3D Tiles / 倾斜摄影管理：对象进注册表、绑定图层，可参与 onChange 同步 */
export class TilesetManager {
  constructor(
    private readonly registry: EntityRegistry,
    private readonly bus: EventBus,
    private readonly assertAlive: () => void,
  ) {}

  add(options: TilesetAddOptions): string {
    this.assertAlive()
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('tileset.add 参数必须是对象')
    }
    const source = options as unknown as Record<string, unknown>
    const allowed = new Set(['url', 'layerId', 'id', 'selfVisible', 'meta', 'tilesetOptions'])
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) throw new TypeError(`tileset.add 不支持字段 "${key}"`)
    }
    if (typeof options.url !== 'string' || options.url.length === 0) {
      throw new TypeError('tileset.add 缺少 url')
    }
    const style: Record<string, unknown> = { url: options.url }
    if (options.tilesetOptions !== undefined) {
      style.options = toJsonValue(options.tilesetOptions, 'tilesetOptions')
    }
    const createOptions: Record<string, unknown> = { style }
    if (options.id !== undefined) createOptions.id = options.id
    if (options.layerId !== undefined) createOptions.layerId = options.layerId
    if (options.selfVisible !== undefined) createOptions.selfVisible = options.selfVisible
    if (options.meta !== undefined) createOptions.meta = options.meta
    return this.registry.createObject('tileset:tileset', createOptions)
  }

  get(id: string): EntityInfo | null {
    this.assertAlive()
    const info = this.registry.get(id)
    if (!info) return null
    if (!info.type.startsWith('tileset:')) return null
    return info
  }

  list(): EntityInfo[] {
    this.assertAlive()
    return this.registry.listByModule('tileset')
  }

  remove(id: string): void {
    this.assertAlive()
    const info = this.requireTileset(id)
    void info
    this.registry.remove(id)
  }

  /** 更新 tileset 源配置；url/options 变化时后台重新加载，不阻塞当前调用 */
  update(id: string, patch: TilesetUpdateOptions): void {
    this.assertAlive()
    const info = this.requireTileset(id)
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new TypeError('tileset.update 参数必须是对象')
    }
    const source = patch as unknown as Record<string, unknown>
    const allowed = new Set(['url', 'tilesetOptions', 'meta'])
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) throw new TypeError(`tileset.update 不支持字段 "${key}"`)
    }
    let url = info.style.url
    if (typeof url !== 'string') throw new Error(`tileset "${id}" 缺少 url`)
    if ('url' in patch) {
      if (typeof patch.url !== 'string' || patch.url.length === 0) {
        throw new TypeError('tileset.update.url 必须是非空字符串')
      }
      url = patch.url
    }
    let options: JsonValue | undefined = info.style.options
    if ('tilesetOptions' in patch) {
      options = patch.tilesetOptions === undefined ? undefined : toJsonValue(patch.tilesetOptions, 'tilesetOptions')
    }
    const style: Record<string, unknown> = { url }
    if (options !== undefined) style.options = options
    const update: EntityUpdatePatch = { style: style as EntityUpdatePatch['style'] }
    if ('meta' in patch) update.meta = patch.meta
    this.registry.update(id, update)
  }

  setSelfVisible(id: string, visible: boolean): void {
    this.assertAlive()
    this.requireTileset(id)
    this.registry.setSelfVisible(id, visible)
  }

  changeLayer(id: string, targetLayerId: string): void {
    this.assertAlive()
    this.requireTileset(id)
    this.registry.changeLayer(id, targetLayerId)
  }

  on(action: string, handler: EventHandler): string {
    this.assertAlive()
    return this.bus.on(action.includes(':') ? action : `tileset:${action}`, handler)
  }

  off(token: string): void {
    this.bus.off(token)
  }

  private requireTileset(id: string): EntityInfo {
    const info = this.registry.get(id)
    if (!info) throw new Error(`对象 "${id}" 不存在`)
    if (!info.type.startsWith('tileset:')) throw new Error(`对象 "${id}" 不是 tileset 类型`)
    return info
  }
}
