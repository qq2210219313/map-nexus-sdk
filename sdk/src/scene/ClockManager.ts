import * as Cesium from 'cesium'
import type { ClockInfo, EventHandler } from '../types/public'
import type { SceneContext } from './context'

/** 时钟管理：读写可序列化 ClockInfo */
export class ClockManager {
  private readonly ctx: SceneContext
  private readonly removeTick: () => void
  private lastEmitAt = 0

  constructor(ctx: SceneContext) {
    this.ctx = ctx
    this.removeTick = ctx.viewer.clock.onTick.addEventListener(() => {
      const changed = ctx.bus.hasListeners('clock', 'change')
      if (!changed) return
      const throttle = ctx.config.get('clockChangeThrottleMs')
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
      if (throttle > 0 && now - this.lastEmitAt < throttle) return
      this.lastEmitAt = now
      ctx.bus.emit('clock', 'change', { snapshot: this.get() })
    })
    ctx.onDestroy(() => this.removeTick())
  }

  get(): ClockInfo {
    this.ctx.assertAlive()
    const clock = this.ctx.viewer.clock
    return {
      startTime: Cesium.JulianDate.toIso8601(clock.startTime),
      stopTime: Cesium.JulianDate.toIso8601(clock.stopTime),
      currentTime: Cesium.JulianDate.toIso8601(clock.currentTime),
      multiplier: clock.multiplier,
      shouldAnimate: clock.shouldAnimate,
      clockRange: clockRangeToString(clock.clockRange),
      clockStep: clockStepToString(clock.clockStep),
    }
  }

  set(patch: Partial<ClockInfo>): void {
    this.ctx.assertAlive()
    if (!patch || typeof patch !== 'object') throw new TypeError('clock 参数必须是对象')
    const clock = this.ctx.viewer.clock
    if (patch.startTime !== undefined) clock.startTime = parseIsoDate(patch.startTime, 'startTime')
    if (patch.stopTime !== undefined) clock.stopTime = parseIsoDate(patch.stopTime, 'stopTime')
    if (patch.currentTime !== undefined) clock.currentTime = parseIsoDate(patch.currentTime, 'currentTime')
    if (patch.multiplier !== undefined) {
      if (typeof patch.multiplier !== 'number' || !Number.isFinite(patch.multiplier)) {
        throw new TypeError('multiplier 必须是有限数字')
      }
      clock.multiplier = patch.multiplier
    }
    if (patch.shouldAnimate !== undefined) {
      if (typeof patch.shouldAnimate !== 'boolean') throw new TypeError('shouldAnimate 必须是布尔值')
      clock.shouldAnimate = patch.shouldAnimate
    }
    if (patch.clockRange !== undefined) clock.clockRange = parseClockRange(patch.clockRange)
    if (patch.clockStep !== undefined) clock.clockStep = parseClockStep(patch.clockStep)
    this.emitChange()
  }

  start(): void {
    this.ctx.assertAlive()
    this.ctx.viewer.clock.shouldAnimate = true
    this.emitChange()
  }

  pause(): void {
    this.ctx.assertAlive()
    this.ctx.viewer.clock.shouldAnimate = false
    this.emitChange()
  }

  on(action: string, handler: EventHandler): string {
    this.ctx.assertAlive()
    return this.ctx.bus.on(action.includes(':') ? action : `clock:${action}`, handler)
  }

  off(token: string): void {
    this.ctx.bus.off(token)
  }

  private emitChange(): void {
    if (!this.ctx.bus.hasListeners('clock', 'change')) return
    this.ctx.bus.emit('clock', 'change', { snapshot: this.get() })
  }
}

function parseIsoDate(value: unknown, label: string): Cesium.JulianDate {
  if (typeof value !== 'string') throw new TypeError(`clock.${label} 必须是 ISO 8601 字符串`)
  try {
    const result = Cesium.JulianDate.fromIso8601(value)
    if (!result) throw new Error('empty')
    return result
  } catch {
    throw new TypeError(`clock.${label} 不是合法时间: ${value}`)
  }
}

function clockRangeToString(range: Cesium.ClockRange): ClockInfo['clockRange'] {
  if (range === Cesium.ClockRange.UNBOUNDED) return 'UNBOUNDED'
  if (range === Cesium.ClockRange.CLAMPED) return 'CLAMPED'
  return 'LOOP_STOP'
}

function clockStepToString(step: Cesium.ClockStep): ClockInfo['clockStep'] {
  if (step === Cesium.ClockStep.TICK_DEPENDENT) return 'TICK_DEPENDENT'
  if (step === Cesium.ClockStep.SYSTEM_CLOCK_MULTIPLIER) return 'SYSTEM_CLOCK_MULTIPLIER'
  return 'SYSTEM_CLOCK'
}

function parseClockRange(value: unknown): Cesium.ClockRange {
  if (value === 'UNBOUNDED') return Cesium.ClockRange.UNBOUNDED
  if (value === 'CLAMPED') return Cesium.ClockRange.CLAMPED
  if (value === 'LOOP_STOP') return Cesium.ClockRange.LOOP_STOP
  throw new TypeError('clockRange 必须是 UNBOUNDED/CLAMPED/LOOP_STOP')
}

function parseClockStep(value: unknown): Cesium.ClockStep {
  if (value === 'TICK_DEPENDENT') return Cesium.ClockStep.TICK_DEPENDENT
  if (value === 'SYSTEM_CLOCK_MULTIPLIER') return Cesium.ClockStep.SYSTEM_CLOCK_MULTIPLIER
  if (value === 'SYSTEM_CLOCK') return Cesium.ClockStep.SYSTEM_CLOCK
  throw new TypeError('clockStep 必须是 TICK_DEPENDENT/SYSTEM_CLOCK_MULTIPLIER/SYSTEM_CLOCK')
}
