import { field, flag, positiveId, query, shadow } from './host'
import { resolvePoolMode } from './scope'

function readScheme(runtime, shield, mode, section, target) {
  const model = query(shield, 'GetShieldGeneralGameModelNode', [mode, section])
  const bound = positiveId(field(model, 'scheme_id', 'SchemeId', 'schemeId'))
  if (!bound) return { error: '未读取到当前场次绑定的将池' }
  const schemes = runtime.collectionValues(shield.clientSchemeList)
  const scheme =
    Array.isArray(shield.clientSchemeList) && !schemes.length
      ? undefined
      : (schemes.find((entry) => Number(entry?.scheme_id) === target) ??
        query(shield, 'GetShieldGeneralSChemeNode', [target]))
  if (Number(scheme?.scheme_id) !== target)
    return { error: '方案尚未加载，请先打开游戏原生将池，再刷新' }
  if (['locked', 'is_locked', 'isLocked'].some((key) => flag(scheme[key]) === true)) {
    return { error: `将池 ${target} 已锁定` }
  }
  return { bound }
}

function readIds(runtime, collection) {
  const values = runtime.collectionValues(collection)
  const ids = values.map((item) =>
    positiveId(typeof item === 'object' ? field(item, 'Id', 'GeneralID', 'id') : item)
  )
  if (ids.includes(undefined) || ids.length !== new Set(ids).size) return null
  return new Set(ids)
}

// 用绑定方案观察参数次序。目标不同时，在临时接收者上重跑原计数器。
function readSwitches(shield, modeId, ids, bound, target) {
  const calls = []
  const observer = shadow(shield, 'GetShieldGeneralState', (...args) => {
    calls.push(args)
    return query(shield, 'GetShieldGeneralState', args)
  })
  let openCount = query(observer, 'GetNowOpenGeneralCntById', [modeId])
  const index = [0, 1].find(
    (i) =>
      calls.length > 1 &&
      calls.every((args) => Number(args[i]) === bound) &&
      calls.some((args) => Number(args[1 - i]) !== bound && ids.has(Number(args[1 - i])))
  )
  const states = new Map()
  if (index === undefined) return { states, openCount: target === bound ? openCount : undefined }

  if (target !== bound) {
    let queriedTarget = false
    const selected = shadow(shield, 'GetShieldGeneralState', (...args) => {
      args[index] = target
      queriedTarget = true
      return query(shield, 'GetShieldGeneralState', args)
    })
    openCount = query(selected, 'GetNowOpenGeneralCntById', [modeId])
    if (!queriedTarget) openCount = undefined
  }
  for (const id of ids) {
    const args = index === 0 ? [target, id] : [id, target]
    states.set(id, flag(query(shield, 'GetShieldGeneralState', args)))
  }
  return { states, openCount, schemeArgument: index + 1 }
}

function itemId(item) {
  const info = field(item, 'GeneralInfo', 'generalInfo', '_generalInfo', 'GeneralConfig')
  const keys = [
    'GeneralID',
    'GeneralId',
    'generalID',
    'generalId',
    '_generalID',
    '_generalId',
    'uGeneralId'
  ]
  return positiveId(field(item, ...keys)) ?? positiveId(field(info, ...keys, 'Id', 'ID', 'id'))
}

function inventory(runtime, own, ids) {
  const found = new Map()
  const roots = [field(own, 'SelfGeneralDict'), own.selfGeneralDict]
  const seen = new Set()
  for (const root of roots) {
    const pending = [root]
    while (pending.length) {
      const entry = pending.pop()
      if (!entry || typeof entry !== 'object' || seen.has(entry)) continue
      seen.add(entry)
      if (seen.size > 30000) return null
      if ('IsForever' in entry || 'CheckIsClosed' in entry) {
        const id = itemId(entry)
        if (ids.has(id)) found.set(id, entry)
      } else {
        for (const child of runtime.collectionValues(entry)) pending.push(child)
      }
    }
  }
  return found
}

function itemFlag(item, key) {
  const value = field(item, key)
  return flag(typeof value === 'function' ? query(item, key, []) : value)
}

// 只有切换将池时才传入上次的状态。其他操作始终重新定位游戏环境。
export function readPoolState(runtime, target, manual, previous) {
  if (
    previous &&
    previous.manual === manual &&
    previous.pool.target !== target &&
    !previous.pool.error &&
    !previous.pool.issues.length &&
    previous.stage === runtime.stage
  ) {
    const pool = readGeneralPool(runtime, previous.env, target, manual, previous.pool)
    if (!pool.error && !pool.issues.length) return { ...previous, pool }
  }
  const env = runtime.getPoolEnvironment()
  const pool = readGeneralPool(runtime, env, target, manual)
  return { pool, manual, env, stage: env?.stage, shield: env?.shield, own: env?.own }
}

function matchesInventory(previous, counts, ids, fixed) {
  return (
    previous.mode === counts.mode &&
    previous.section === counts.section &&
    previous.modeId === counts.modeId &&
    previous.bound === counts.bound &&
    previous.owned === counts.ownedCount &&
    previous.rows.length === ids.size &&
    previous.rows.every((row) => ids.has(row.id) && row.fixed === fixed.has(row.id))
  )
}

function readInventoryRows(runtime, own, ids, fixed, states, target) {
  const items = inventory(runtime, own, ids)
  if (!items) return null
  const rows = []
  for (const id of ids) {
    const direct = query(own, 'getOwnGeneral', [id])
    const item = itemId(direct) === id ? direct : items.get(id)
    const forever = itemFlag(item, 'IsForever')
    const permanent = forever ?? flag(query(own, 'HasGeneral', [id]))
    const usable = itemFlag(item, 'CanUse')
    const mandatory = fixed.has(id)
    const state = states.get(id)
    const closed = mandatory ? false : (state ?? flag(query(item, 'CheckIsClosed', [target])))
    rows.push({ id, permanent, usable, fixed: mandatory, closed })
  }
  rows.sort((a, b) => a.id - b.id)
  return rows
}

/** 同步读取当前大厅快照。返回值不持有宿主对象，未核实的数据仅供显示。 */
export function readGeneralPool(runtime, env, target, manual = '', previous) {
  if (!env) return { error: 'Laya 舞台尚未就绪' }
  const { shield, own } = env
  if (env.ambiguous) return { error: '检测到多个将池窗口，请等待切场完成后刷新' }
  if (env.sceneManager?.IsGameScene) return { error: '请返回大厅读取将池' }
  if (!shield || !own) return { error: '未找到管理器，请打开游戏原生将池后刷新' }
  if (![1, 2, 3].includes(target)) return { error: '请选择将池一至三' }
  const scope = resolvePoolMode(env, manual)
  if (scope.error) return scope
  const { mode, section, vo, id: modeId } = scope
  const modeInfo = { mode, section, modeId }
  const scheme = readScheme(runtime, shield, mode, section, target)
  if (scheme.error) return scheme
  const { bound } = scheme
  const schemeInfo = { ...modeInfo, bound }
  const ids = readIds(runtime, vo.InFactGeneralList)
  const fixed = readIds(runtime, vo.CantCloseGeneralList)
  if (!ids || !fixed) return { error: '模式武将名单包含无效或重复 ID' }
  if (!ids.size) return { error: '模式武将名单为空' }
  for (const id of fixed) ids.add(id)
  const minimum = positiveId(vo.MinGOpen)
  const { states, openCount, schemeArgument } = readSwitches(shield, modeId, ids, bound, target)
  const ownedCount = query(shield, 'GetHasGeneralNumByModeIdAndSection', [mode, section])
  const counts = { ...schemeInfo, schemeArgument, ownedCount, openCount }
  // 已核实快照中的归属和可用性可跨方案复用，开关必须取本次查询结果。
  if (previous && !matchesInventory(previous, counts, ids, fixed)) {
    return { error: '将池信息已变化，请刷新' }
  }
  const rows = previous
    ? previous.rows.map((row) => ({
        ...row,
        closed: row.fixed ? false : states.get(row.id)
      }))
    : readInventoryRows(runtime, own, ids, fixed, states, target)
  if (!rows) return { error: '库存过大，未能完整读取' }
  const owned = rows.filter((row) => row.permanent)
  const enabled = owned.filter((row) => row.closed === false)
  const unknown = rows.filter(
    (row) => row.permanent === null || (row.permanent && !row.fixed && states.get(row.id) == null)
  )
  const issues = []
  if (mode === 161 && section === 3 && (!minimum || !fixed.size))
    issues.push('缺少强制名单或最低人数')
  else if (!fixed.size && runtime.collectionValues(env.poolWindow?.cantCloseList).length)
    issues.push('原生窗口显示有强制武将，模式名单尚未加载完整')
  if (!schemeArgument) issues.push('未确认方案参数位置')
  if (unknown.length) issues.push(`${unknown.length} 名武将的归属或方案开关未核实`)
  if (ownedCount !== owned.length)
    issues.push(`永久拥有 ${owned.length}，游戏计数 ${ownedCount ?? '未知'}`)
  if (openCount !== enabled.length)
    issues.push(`开启 ${enabled.length}，游戏计数 ${openCount ?? '未知'}`)
  return {
    ...counts,
    target,
    minimum,
    rows,
    issues,
    owned: owned.length,
    enabled: enabled.length,
    fixedOpen: enabled.filter((row) => row.fixed).length
  }
}

export function exportGeneralPool(pool) {
  if (!pool || pool.error || pool.issues.length) return { error: '将池尚未核实，无法导出' }
  const enabledIds = pool.rows
    .filter((row) => row.permanent && row.closed === false)
    .map((row) => row.id)
  if (!enabledIds.length) return { error: '没有可导出的武将' }
  return {
    format: 'sgsol-pool/v1',
    mode: pool.mode,
    section: pool.section,
    sourceScheme: pool.target,
    enabledIds
  }
}
