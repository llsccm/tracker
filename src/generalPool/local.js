import { sleep } from '@/utils'
import { positiveId } from './host'

export async function readPoolFile(file) {
  if (file.size > 256 * 1024) return { error: '文件超过 256 KiB，请选择将池 JSON' }
  try {
    return validatePoolData(JSON.parse(await file.text()))
  } catch {
    return { error: '无法读取将池文件，请检查 JSON 格式' }
  }
}

// 文件和浏览器备份共用入口，只保留名单契约中的字段。
export function validatePoolData(data) {
  if (data?.format !== 'sgsol-pool/v1' || !Array.isArray(data.enabledIds)) {
    return { error: '请选择 sgsol-pool/v1 将池名单' }
  }

  const { format, mode, section, sourceScheme, enabledIds } = data

  if (!Number.isSafeInteger(mode) || mode < 1 || !Number.isSafeInteger(section) || section < 0) {
    return { error: '名单缺少有效场次' }
  }

  if (!Number.isSafeInteger(sourceScheme) || sourceScheme < 1) {
    return { error: '名单缺少有效来源方案' }
  }

  if (!enabledIds.length || enabledIds.some((id) => !Number.isInteger(id) || !positiveId(id))) {
    return { error: '名单为空或包含无效武将 ID' }
  }

  if (new Set(enabledIds).size !== enabledIds.length) {
    return { error: '名单包含重复武将 ID' }
  }

  return { format, mode, section, sourceScheme, enabledIds: [...enabledIds] }
}

export function previewPool(pool, input) {
  if (!pool || pool.error || pool.issues.length) return { error: '请先核实当前将池' }

  const data = validatePoolData(input)
  if (data.error) return data

  if (data.mode !== pool.mode || data.section !== pool.section) {
    return { error: `名单属于 ${data.mode}/${data.section}，当前为 ${pool.mode}/${pool.section}` }
  }

  const wanted = new Set(data.enabledIds)
  const groups = { open: [], close: [], kept: [], fixed: [], unowned: [], unknown: [] }
  let unavailable

  for (const row of pool.rows) {
    const included = wanted.delete(row.id)

    if (!row.permanent) {
      if (included) groups.unowned.push(row.id)
      continue
    }

    if (row.fixed) {
      groups.fixed.push(row.id)
      continue
    }

    if (typeof row.closed !== 'boolean') return { error: `武将 #${row.id} 开关尚未核实` }

    if (included && row.closed) {
      groups.open.push(row.id)
    } else if (!included && !row.closed) {
      groups.close.push(row.id)
    } else {
      if (included) groups.kept.push(row.id)
      continue
    }

    if (!row.usable) unavailable ??= row.id
  }

  groups.unknown = [...wanted]
  const { open, close, kept } = groups
  // 本场未开通的武将计入名单人数，但不参与开关操作和实际开启人数复核。
  const validCount = data.enabledIds.length - groups.unknown.length
  const expected = pool.enabled + open.length - close.length
  let blocked

  if (!open.length && !close.length) blocked = '当前将池与名单一致，无需修改'
  else if (!open.length && !kept.length) blocked = '名单没有匹配可调整的永久武将，已停止'
  else if (!pool.minimum) blocked = '未取得最低开启人数，无法应用'
  else if (expected < pool.minimum && validCount < pool.minimum)
    blocked = `本场名单至少需要 ${pool.minimum} 名，还差 ${pool.minimum - validCount} 名`
  else if (unavailable) blocked = `无法确认武将 #${unavailable} 可操作，已停止`

  return { data, groups, expected, blocked }
}

function batchMethod(shield) {
  for (let object = shield; object; object = Object.getPrototypeOf(object)) {
    const descriptor = Object.getOwnPropertyDescriptor(object, 'SendClientShieldGeneralBatchReq')

    if (!descriptor) continue

    const fn = descriptor.value
    if (typeof fn !== 'function' || fn.length !== 3) return

    const source = Function.prototype.toString.call(fn).replace(/\s+/g, '')
    const args = source.match(/^[^(]*\(([\w$]+),([\w$]+),([\w$]+)\)\{/)

    if (
      args &&
      source.includes('CLIENT_SHIELD_GENERAL_BATCH_OPERATE_REQ') &&
      source.includes(
        `{scheme_id:${args[1]},general_close_list:${args[2]},general_open_list:${args[3]}}`
      )
    ) {
      return fn
    }

    return
  }
}

function sameContext(before, after) {
  return (
    before.stage === after?.stage &&
    before.shield === after?.shield &&
    before.own === after?.own &&
    ['mode', 'section', 'modeId', 'bound', 'target', 'minimum', 'schemeArgument'].every(
      (key) => before.pool[key] === after.pool?.[key]
    )
  )
}

// 只在用户确认后调用。一次提交，后续仅重读，不根据超时推断失败或重发。
export async function applyPool(before, data, read) {
  let sent = false

  try {
    const fresh = read()
    if (
      !sameContext(before, fresh) ||
      JSON.stringify(before.pool.rows) !== JSON.stringify(fresh.pool.rows)
    ) {
      return { error: '场次或将池已变化，请重新预览' }
    }

    const { pool, shield } = fresh
    const plan = previewPool(pool, data)
    if (plan.error || plan.blocked) return { error: plan.error ?? plan.blocked }

    const send = batchMethod(shield)

    if (!send || ![1, 2, 3].includes(pool.target)) {
      return { error: '无法核实批量接口或目标将池，未提交' }
    }

    if (shield.ShieldGeneralBatchState) return { error: '游戏正在处理其他批量操作，请稍后再试' }

    const { close, open, kept, fixed } = plan.groups
    const enabled = new Set([...open, ...kept, ...fixed])
    sent = true
    const result = send.call(shield, pool.target, close, open)

    if (result === false) return { error: '游戏未接受批量操作，未重发' }

    let rejected = false
    let pending = Boolean(result?.then)

    if (pending) {
      Promise.resolve(result).then(
        (value) => {
          pending = false
          rejected = value === false
        },
        () => {
          rejected = true
        }
      )
    }

    let stable = false
    let difference = ''

    for (const ms of [250, 400, 650, 900, 1200, 1600, 2000, 2500]) {
      await sleep(ms)

      if (rejected) return { error: '游戏未接受批量操作，未重发' }
      const after = read()
      if (!sameContext(fresh, after)) return { error: '已提交，场次或目标已变化，请重新核对' }

      const current = after.pool

      if (current.issues.length || pending) {
        stable = false
        difference = current.issues.join('，')
        continue
      }

      if (
        current.rows.length !== pool.rows.length ||
        current.rows.some((row, i) => {
          const old = pool.rows[i]
          return row.id !== old.id || row.permanent !== old.permanent || row.fixed !== old.fixed
        })
      ) {
        return { error: '已提交，武将名单已变化，请重新核对' }
      }

      const mismatches = current.rows.filter(
        (row) => row.permanent && row.closed !== !enabled.has(row.id)
      )

      const matched = current.enabled === plan.expected && !mismatches.length
      difference = mismatches.length
        ? `${mismatches.length} 名开关不符（${mismatches
            .slice(0, 3)
            .map((row) => '#' + row.id)
            .join('、')}）`
        : ''

      if (stable && matched) return { verified: after }

      stable = matched
    }

    return {
      error: ['已提交，尚未确认结果', difference, '请刷新核对，未自动重发']
        .filter(Boolean)
        .join('。')
    }
  } catch {
    return { error: sent ? '提交结果未知，请刷新核对。未自动重发' : '重新读取失败，未提交' }
  }
}
