import { describe, expect, it, vi } from 'vitest'
import { Config, DEFAULT_CONFIG } from '../../src/map/Config'
import { EventBus } from '../../src/map/EventBus'
import { IdGenerator, normalizeClientId } from '../../src/common/id'
import { SerializationError, normalizeMeta, toJsonValue } from '../../src/common/json'

describe('EventBus', () => {
  it('支持精确事件、模块通配与 onAny', () => {
    const bus = new EventBus()
    const exact = vi.fn()
    const wildcard = vi.fn()
    const any = vi.fn()
    bus.on('entity:add', exact)
    bus.on('entity:*', wildcard)
    bus.onAny(any)
    bus.emit('entity', 'add', { id: 'a' })
    expect(exact).toHaveBeenCalledTimes(1)
    expect(wildcard).toHaveBeenCalledTimes(1)
    expect(any).toHaveBeenCalledTimes(1)
    expect(exact.mock.calls[0]![0]).toMatchObject({ module: 'entity', action: 'add', id: 'a' })
  })

  it('onAny 默认不接收 sceneEvent/mouseEvent', () => {
    const bus = new EventBus()
    const any = vi.fn()
    bus.onAny(any)
    bus.emit('sceneEvent', 'postRender')
    bus.emit('mouseEvent', 'leftClick')
    expect(any).not.toHaveBeenCalled()
  })

  it('off 取消订阅，重复 off 安全', () => {
    const bus = new EventBus()
    const handler = vi.fn()
    const token = bus.on('layer:add', handler)
    bus.off(token)
    bus.off(token)
    bus.emit('layer', 'add')
    expect(handler).not.toHaveBeenCalled()
  })

  it('单个监听器抛错不影响其他监听器', () => {
    const bus = new EventBus()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const bad = vi.fn(() => {
      throw new Error('boom')
    })
    const good = vi.fn()
    bus.on('layer:add', bad)
    bus.on('layer:add', good)
    bus.emit('layer', 'add')
    expect(good).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('batch 内连续 add/remove 聚合为 batchAdd/batchRemove，其他动作保持顺序', () => {
    const bus = new EventBus()
    const add = vi.fn()
    const batchAdd = vi.fn()
    const update = vi.fn()
    bus.on('entity:add', add)
    bus.on('entity:batchAdd', batchAdd)
    bus.on('entity:update', update)
    bus.batch(() => {
      bus.emit('entity', 'add', { id: 'a' })
      bus.emit('entity', 'add', { id: 'b' })
      bus.emit('entity', 'update', { id: 'a' })
      bus.emit('entity', 'add', { id: 'c' })
    })
    expect(add).not.toHaveBeenCalled()
    expect(batchAdd).toHaveBeenCalledTimes(2)
    expect(batchAdd.mock.calls[0]![0].items.map((item: any) => item.id)).toEqual(['a', 'b'])
    expect(batchAdd.mock.calls[1]![0].items.map((item: any) => item.id)).toEqual(['c'])
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('嵌套 batch 只在最外层聚合', () => {
    const bus = new EventBus()
    const batchAdd = vi.fn()
    bus.on('entity:batchAdd', batchAdd)
    bus.batch(() => {
      bus.batch(() => {
        bus.emit('entity', 'add', { id: 'a' })
      })
      bus.emit('entity', 'add', { id: 'b' })
    })
    expect(batchAdd).toHaveBeenCalledTimes(1)
    expect(batchAdd.mock.calls[0]![0].items).toHaveLength(2)
  })

  it('batch 内抛错仍会 flush 已缓冲事件', () => {
    const bus = new EventBus()
    const batchAdd = vi.fn()
    bus.on('entity:batchAdd', batchAdd)
    expect(() =>
      bus.batch(() => {
        bus.emit('entity', 'add', { id: 'a' })
        throw new Error('failed')
      }),
    ).toThrow('failed')
    expect(batchAdd).toHaveBeenCalledTimes(1)
    expect(bus.isBatching).toBe(false)
  })

  it('hasListeners 考虑通配与 onAny', () => {
    const bus = new EventBus()
    expect(bus.hasListeners('camera', 'change')).toBe(false)
    bus.onAny(() => {})
    expect(bus.hasListeners('camera', 'change')).toBe(true)
    expect(bus.hasListeners('mouseEvent', 'leftClick')).toBe(false)
  })
})

describe('Config', () => {
  it('合并默认值并校验非法配置', () => {
    const config = new Config({ maxLayers: 5 })
    expect(config.get('maxLayers')).toBe(5)
    expect(config.get('maxEntitiesPerLayer')).toBe(DEFAULT_CONFIG.maxEntitiesPerLayer)
    config.set({ cameraChangeThrottleMs: 100 })
    expect(config.get('cameraChangeThrottleMs')).toBe(100)
    expect(() => config.set({ maxLayers: 0 })).toThrow()
    expect(() => config.set({ maxLayers: 1.5 })).toThrow()
    expect(() => config.set({ unknown: 1 } as never)).toThrow()
  })
})

describe('IdGenerator', () => {
  it('自动生成 id 带 clientId 前缀且递增', () => {
    const ids = new IdGenerator('A')
    expect(ids.next('entity')).toBe('A-entity-1')
    expect(ids.next('entity')).toBe('A-entity-2')
    expect(ids.next('layer')).toBe('A-layer-1')
  })

  it('默认 clientId 随机生成，显式 clientId 校验空白', () => {
    expect(normalizeClientId('client-1')).toBe('client-1')
    expect(normalizeClientId(undefined)).toMatch(/^c[0-9a-f]{8}$/)
    expect(() => normalizeClientId('  ')).toThrow()
    expect(() => normalizeClientId('a b')).toThrow()
  })
})

describe('JSON 可序列化校验', () => {
  it('接受纯 JSON 并深拷贝', () => {
    const source = { a: [1, 'x', null, true], nested: { b: 2 } }
    const cloned = toJsonValue(source)
    expect(cloned).toEqual(source)
    expect(cloned).not.toBe(source)
  })

  it('拒绝函数、NaN、Cesium 类对象、循环引用', () => {
    expect(() => toJsonValue({ fn: () => {} })).toThrow(SerializationError)
    expect(() => toJsonValue({ n: Number.NaN })).toThrow(SerializationError)
    expect(() => toJsonValue({ date: new Date() })).toThrow(SerializationError)
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    expect(() => toJsonValue(cyclic)).toThrow(SerializationError)
  })

  it('对象中 undefined 键被忽略，normalizeMeta 支持 undefined', () => {
    expect(toJsonValue({ a: 1, b: undefined })).toEqual({ a: 1 })
    expect(normalizeMeta(undefined)).toBeUndefined()
    expect(normalizeMeta({ a: 1 })).toEqual({ a: 1 })
  })
})
