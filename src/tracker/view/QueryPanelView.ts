import { CardConfig } from '@/config'
import { createQueryButton, getQueryRenderKey } from './cardButton'
import { reconcileRenderedItems, type RenderItem } from './renderItems'
import { CARD_INSTANCE_STATUS, CARD_INSTANCE_STATUSES } from '../projection/CardCounter'
import type { CardInstance } from '../projection/CardCounter'
import type { Room } from '../Room'

/**
 * 渲染查询详情面板：按 CardInstance.status 分四组（牌堆/场上/弃牌/销毁），
 * 顺序遵循 CardConfig.cardIDsOrder
 */
export function renderQueryPanel(room: Room, doc: Document): void {
  const div = doc.getElementById('cardTypeDetail')
  if (!div) return

  const counter = room.counter
  const query = counter.currentQuery
  const showingDiscard =
    query?.status === CARD_INSTANCE_STATUS.DISCARD ||
    (query?.dimension === 'statusIndex' && query.key === CARD_INSTANCE_STATUS.DISCARD)
  div.dataset.queryStatus = showingDiscard ? 'discard' : ''
  const querySet = counter.querySet
  if (querySet.size === 0) {
    div.replaceChildren()
    if (showingDiscard) div.textContent = '暂无符合条件的弃牌'
    return
  }

  const instance = CardConfig.GetInstance()
  const grouped = CARD_INSTANCE_STATUSES.map(() => [] as CardInstance[])
  // cardInstances getter 会刷新状态；这里复用同一快照，避免循环内重复更新。
  const cardInstances = counter.cardInstances

  instance.cardIDsOrder
    .filter((id) => querySet.has(id))
    .forEach((id) => {
      const inst = cardInstances[id]
      if (!inst) return
      grouped[inst.status]?.push(inst)
    })

  const items: RenderItem[] = []
  grouped.forEach((insts, index) => {
    const status = CARD_INSTANCE_STATUSES[index]
    insts.forEach((inst) => {
      items.push({
        key: 'query:' + inst.id,
        signature: getQueryRenderKey(inst, status, room),
        create: () => createQueryButton(doc, inst, status, room)
      })
    })
  })
  if (div.childElementCount === 0) div.textContent = ''
  reconcileRenderedItems(div, items)
}
