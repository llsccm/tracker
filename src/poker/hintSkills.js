// 斗地主武将规则表；数量参数和点数参数不属于使用次数。
const SKILL_USE_LIMITS = {
  0: 0,
  1: 3,
  2: 3,
  3: 2,
  4: 4,
  5: 2,
  6: 0,
  7: 3,
  8: 3,
  9: 3,
  10: 4,
  11: 0,
  12: 3,
  13: 4,
  14: 0,
  15: 2,
  16: 2,
  17: 3,
  18: 2,
  19: 0,
  20: 2,
  21: 6,
  22: 2,
  23: 4,
  24: 2,
  25: 2,
  26: 4,
  27: 5,
  28: 0,
  29: 2,
  30: 0,
  31: 0,
  32: 5,
  33: 4,
  34: 5,
  35: 0,
  36: 0,
  37: 1,
  38: 1,
  39: 4,
  40: 1,
  41: 0,
  42: 3,
  43: 0,
  44: 2,
  45: 2,
  46: 2,
  47: 5,
  48: 5,
  49: 0
}

export function getPokerHintSkills(generals, counts, landlord, pileCounts) {
  const effectiveSkill = generals.map((general, seat) => {
    if (general == null) throw new Error('等待三家武将技能同步')
    // 通知中的实际技能优先，强易是地主通用技能，不覆盖本身技能。
    const skill = general.skills.find((skill) => skill !== 100) ?? 0
    if (general.id === 8029 && (skill === 30 || skill === 31)) return seat === landlord ? 31 : 30
    return skill
  })
  const skillUsesLeft = effectiveSkill.map((skill, seat) => {
    const limit = SKILL_USE_LIMITS[skill]
    if (limit == null) throw new Error(`尚未配置技能 ${skill} 的使用次数`)
    // 不消耗局次数的被动技能不伪造一个有限的可用次数。
    return Math.max(0, limit - (counts[seat][skill] ?? 0))
  })
  return {
    generals: generals.map((general) => general.id),
    effectiveSkill,
    skillUsesLeft,
    pileCounts: [...pileCounts]
  }
}
