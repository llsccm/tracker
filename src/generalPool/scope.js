import { field, positiveId, query, shadow } from './host'

const modeKeys = [
  'ModeID',
  'ModeId',
  'modeId',
  'modeID',
  'gameMode',
  'GameMode',
  '_gameMode',
  'resourceModeId',
  'mode_id',
  'game_mode',
  '_modeId',
  'mode'
]
const sectionKeys = [
  'Section',
  'section',
  'SectionID',
  'sectionId',
  '_section',
  'resourceSectionId',
  'section_id',
  'sectionID'
]

function pair(object) {
  const mode = positiveId(field(object, ...modeKeys))
  const raw = field(object, ...sectionKeys)
  if (mode && /^\d{1,7}$/.test(String(raw))) return { mode, section: Number(raw) }
}

function uniqueScope(sources) {
  const pairs = new Map()
  for (const value of sources) {
    const scope = pair(value)
    if (!scope) continue
    pairs.set(scope.mode + '/' + scope.section, scope)
  }
  if (pairs.size > 1) return { error: '检测到多个场次，请打开游戏原生将池核对' }
  return pairs.values().next().value
}

function scopeFromWindow(win) {
  const vo = field(win, 'vo', '_vo')
  return uniqueScope([
    win,
    vo,
    field(vo, 'info'),
    field(win, 'info'),
    field(win, 'modeVO', 'modeVo')
  ])
}

export function resolvePoolMode(env, manual) {
  const win = env.poolWindow
  const selected =
    manual === '74/4'
      ? { mode: 74, section: 4 }
      : manual === '161/3'
        ? { mode: 161, section: 3 }
        : null
  const scope = win ? scopeFromWindow(win) : selected
  if (!scope)
    return {
      error: win ? '原生将池场次尚未确定，请刷新' : '自动识别需要打开游戏原生将池，也可手选场次'
    }
  if (scope.error) return scope
  const { mode, section } = scope
  if (selected && (mode !== selected.mode || section !== selected.section)) {
    return { error: '原生将池与所选场次不同，请切回自动识别' }
  }
  // 计数器内部按场次查找 VO。只在临时接收者上观察结果，不替换游戏方法。
  let captured
  const receiver = shadow(env.shield, 'GetHasGeneralNumByModeIdAndSectionByVO', (...args) => {
    captured = args.find((arg) => arg?.InFactGeneralList != null)
    return 0
  })
  query(receiver, 'GetHasGeneralNumByModeIdAndSection', [mode, section])
  const vo = captured ?? env.modeVO
  const id = positiveId(vo?.Id)
  if (!id || !vo.InFactGeneralList || (!captured && !pair(vo)))
    return { error: '本场武将配置尚未加载，请打开游戏原生将池' }
  const actualMode = field(vo, ...modeKeys)
  const actualSection = field(vo, ...sectionKeys)
  const windowId = positiveId(field(win, 'vo', '_vo')?.Id)
  if (
    (actualMode != null && Number(actualMode) !== mode) ||
    (actualSection != null && Number(actualSection) !== section) ||
    (windowId && windowId !== id)
  )
    return { error: '场次与将池配置冲突，请重新读取' }
  return { mode, section, vo, id }
}
