import { CardConfig } from '@/config'
import { n2N } from '@/utils'
import { CARD_INSTANCE_STATUS } from '../projection/CardCounter'
import type { CardInstanceStatus, QueryDimension } from '../projection/CardCounter'
import type { Room } from '../Room'
import type { CardID } from '../types/primitives'

const COLOR_MAP = ['', 'heart', 'diamond', 'spade', 'club', 'hongsha', 'heisha']
const DISCARD_FILTERS = [
  { color: 0, label: '全部', title: '全部弃牌' },
  { color: 1, label: '♥', title: '红桃' },
  { color: 2, label: '♦', title: '方片' },
  { color: 3, label: '♠', title: '黑桃' },
  { color: 4, label: '♣', title: '梅花' }
]
type QueryCallback = (
  dimension: QueryDimension,
  key: string | number,
  status?: CardInstanceStatus
) => void

/**
 * 生成统计面板的牌名、点数与弃牌堆花色分类按钮
 * onclick 调用 onQuery 触发查询面板渲染
 */
export function buildCardTypeButtons(room: Room, doc: Document, onQuery: QueryCallback): void {
  const counter = room.counter
  const instance = CardConfig.GetInstance()

  for (const id of ['type1', 'type2', 'type3', 'type4', 'discardFilters']) {
    doc.getElementById(id)?.replaceChildren()
  }

  for (const name of Object.keys(counter.nameIndex)) {
    const ids = counter.nameIndex[name]
    if (!ids || !ids.size) continue
    const sampleId = [...ids][0]
    const type = instance.getCard(sampleId)?.type ?? 1
    const container = doc.getElementById('type' + type)
    if (!container) continue

    const button = doc.createElement('button')
    button.id = name
    button.className = 'cardType'
    button.textContent = name
    button.onclick = () => onQuery('nameIndex', name)
    container.appendChild(button)
  }

  const numberContainer = doc.getElementById('type4')
  for (let number = 0; number < counter.numberIndex.length; number++) {
    const set = counter.numberIndex[number]
    if (!set || !set.size) continue
    if (!numberContainer) break

    const button = doc.createElement('button')
    button.id = 'number' + number
    button.className = 'cardType'
    button.textContent = number === 0 ? '闪电牌' : String(n2N(number))
    button.onclick = () => onQuery('numberIndex', number)
    numberContainer.appendChild(button)
  }

  const discardContainer = doc.getElementById('discardFilters')
  if (!discardContainer) return
  for (const { color, label, title } of DISCARD_FILTERS) {
    const button = doc.createElement('button')
    button.type = 'button'
    button.id = 'discardColor' + color
    button.className = 'cardType'
    button.textContent = label
    button.title = title
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => {
      if (color === 0) {
        onQuery('statusIndex', CARD_INSTANCE_STATUS.DISCARD)
        return
      }
      onQuery('colorIndex', color, CARD_INSTANCE_STATUS.DISCARD)
    }
    discardContainer.appendChild(button)
  }
}

/**
 * 刷新牌堆剩余统计与弃牌堆花色计数
 * 口径对齐旧版 CardCounterView.resetStatistics
 */
export function renderStatistics(room: Room, doc: Document): void {
  const counter = room.counter
  const hasFullHistory = room.trackingMode === 'full'

  const pileSet = counter.statusIndex[CARD_INSTANCE_STATUS.UNKNOWN]

  for (const name of Object.keys(counter.nameIndex)) {
    const n = countInSet(counter.nameIndex[name], pileSet)
    const lb = doc.getElementById(name)
    if (!lb) continue
    lb.textContent = hasFullHistory && n > 1 ? n + name : name
    lb.className = n > 0 ? 'cardType active' : 'cardType inactive'
  }

  for (let number = 0; number < counter.numberIndex.length; number++) {
    const set = counter.numberIndex[number]
    if (!set || !set.size) continue
    const n = countInSet(set, pileSet)
    const lb = doc.getElementById('number' + number)
    if (!lb) continue
    const numText = number === 0 ? '电' : String(n2N(number))
    lb.textContent = hasFullHistory && n > 1 ? `${numText}*${n}` : numText
    lb.className = n > 0 ? 'cardType active' : 'cardType inactive'
  }

  for (let c = 1; c <= 6; c++) {
    const set = counter.colorIndex[c]
    if (!set) continue
    const n = countInSet(set, pileSet)
    const lb = doc.getElementById(COLOR_MAP[c])
    if (!lb) continue
    lb.innerHTML = lb.innerHTML.replace(/-?\d+|\?/, hasFullHistory ? String(n) : '?')
  }

  const discardSet = counter.statusIndex[CARD_INSTANCE_STATUS.DISCARD]
  const query = counter.currentQuery
  const showingDiscard =
    query?.status === CARD_INSTANCE_STATUS.DISCARD ||
    (query?.dimension === 'statusIndex' && query.key === CARD_INSTANCE_STATUS.DISCARD)
  const selectedColor = query?.dimension === 'colorIndex' ? query.key : 0
  for (const { color, label, title } of DISCARD_FILTERS) {
    const button = doc.getElementById('discardColor' + color)
    if (!button) continue
    const count = color === 0 ? discardSet.size : countInSet(counter.colorIndex[color], discardSet)
    button.textContent = color === 0 ? label : `${label} ${count}`
    button.className = count > 0 ? 'cardType active' : 'cardType inactive'
    button.title = `${title}：${count} 张`
    button.setAttribute('aria-label', `${title}：${count} 张`)
    button.setAttribute('aria-pressed', String(showingDiscard && selectedColor === color))
  }
}

/** 统计某倒排索引集与状态集交集中的卡牌数量 */
function countInSet(set: Set<CardID>, target: Set<CardID>): number {
  let n = 0
  for (const id of set) if (target.has(id)) n++
  return n
}
