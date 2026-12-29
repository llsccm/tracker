import type { CardID, SeatID } from '../types/primitives'

/** 每列是一张已展示的牌。非负值是从顶起的深度，负值是手牌位置。暗槽没有身份列。 */
export interface PileOrderGroup {
  ids: CardID[]
  rows: number[][]
}

export function handPosition(seat: SeatID): number {
  return -1 - seat
}

function distinct(rows: number[][]): number[][] {
  return [...new Map(rows.map((row) => [row.join(','), row])).values()]
}

export function selectColumns(group: PileOrderGroup, columns: number[]): PileOrderGroup {
  if (columns.length === group.ids.length && columns.every((column, i) => column === i))
    return group
  return {
    ids: columns.map((index) => group.ids[index]),
    rows: distinct(group.rows.map((row) => columns.map((index) => row[index])))
  }
}

/** 从确定端点连续取牌。批内公开 ID 只作为集合，协议无需给出批内顺序。 */
function takeOrdered(
  group: PileOrderGroup,
  start: number,
  count: number,
  destination: number,
  knownIDs: readonly CardID[]
): PileOrderGroup {
  const columns = knownIDs.map((id) => group.ids.indexOf(id))
  const otherCount = columns.filter((column) => column < 0).length
  const inRange = (depth: number) => depth >= start && depth < start + count
  const rows = group.rows.filter(
    (row) =>
      columns.every((column) => column < 0 || inRange(row[column])) &&
      count - row.filter(inRange).length >= otherCount
  )
  return {
    ids: group.ids,
    rows: distinct(
      rows.map((row) =>
        row.map((depth) =>
          inRange(depth) ? destination : depth >= start + count ? depth - count : depth
        )
      )
    )
  }
}

// 超出单批次预算就交给已有的位置候选和数量约束。
const MAX_JOINT_ROWS = 256

/** 无序选取 K 张，但所有未取牌在牌堆中的相对顺序保持不变。 */
export function takeSelection(
  sources: PileOrderGroup[],
  limit: number,
  count: number,
  destination: number,
  knownIDs: readonly CardID[],
  endpoint?: number
): PileOrderGroup | undefined {
  // 同一批的若干范围可能重叠。一个堆深只能由一张牌占用。
  let group = sources[0]
  for (const source of sources.slice(1)) {
    if (group.rows.length * source.rows.length > MAX_JOINT_ROWS) return
    const rows = group.rows.flatMap((row) =>
      source.rows
        .filter((other) => other.every((depth) => depth < 0 || !row.includes(depth)))
        .map((other) => row.concat(other))
    )
    group = { ids: group.ids.concat(source.ids), rows }
  }
  if (endpoint !== undefined || count === limit)
    return takeOrdered(group, endpoint ?? 0, count, destination, knownIDs)
  let rows = group.rows
  for (let taken = 0; taken < count; taken++) {
    const next = new Map<string, number[]>()
    const required = knownIDs[taken]
    const requiredColumn = required === undefined ? -1 : group.ids.indexOf(required)
    for (const row of rows) {
      const occupied = new Map<number, number>()
      // 每段连续暗槽只需尝试第一张；取走其中任一张对已展示身份的深度影响相同。
      const choices = new Set([0])
      row.forEach((depth, column) => {
        if (depth < 0 || depth >= limit - taken) return
        occupied.set(depth, column)
        choices.add(depth)
        choices.add(depth + 1)
      })
      for (const depth of choices) {
        if (depth >= limit - taken) continue
        const column = occupied.get(depth)
        if (requiredColumn >= 0 && column !== requiredColumn) continue
        if (required !== undefined && requiredColumn < 0 && column !== undefined) continue
        const updated = row.map((position) =>
          position === depth ? destination : position > depth ? position - 1 : position
        )
        next.set(updated.join(','), updated)
        if (next.size > MAX_JOINT_ROWS) return
      }
    }
    rows = [...next.values()]
  }
  return { ids: group.ids, rows }
}
