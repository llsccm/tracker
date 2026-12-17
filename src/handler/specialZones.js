import { isSpecialZoneMove } from '../tracker/protocol/openingFlowRules'

// handled 只表示跳过外围局流/UI 副作用，移动与开局标记归一由 Controller 统一提交。
export function handleSpecialZones(context) {
  return { handled: isSpecialZoneMove(context.patched) }
}
