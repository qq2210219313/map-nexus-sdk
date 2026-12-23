import { KITS_A, type EntityOpsKit } from './entity-ops'
import { KITS_B } from './entity-kits-b'
import { KITS_C } from './entity-kits-c'
import { KITS_D } from './entity-kits-d'

/** 16 个非 point 实体类型的通用方法演示目录，顺序与 entity.ts 的 ADD_SPECS 一致。 */
export const ENTITY_OPS_KITS: EntityOpsKit[] = [...KITS_A, ...KITS_B, ...KITS_C, ...KITS_D]

export function getOpsKit(key: string): EntityOpsKit {
  const kit = ENTITY_OPS_KITS.find((item) => item.key === key)
  if (!kit) throw new Error(`缺少实体类型的通用方法演示定义：${key}`)
  return kit
}
