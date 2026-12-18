import type * as Cesium from 'cesium'
import type { Config } from '../map/Config'
import type { EventBus } from '../map/EventBus'
import type { IdGenerator } from '../common/id'

export interface SceneContext {
  viewer: Cesium.Viewer
  bus: EventBus
  config: Config
  ids: IdGenerator
  assertAlive: () => void
  onDestroy: (dispose: () => void) => void
}
