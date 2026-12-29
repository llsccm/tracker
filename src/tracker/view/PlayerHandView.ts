import { SkillsConfig } from '@/config'
import type { Card } from '../model/Card'
import type { Player } from '../model/Player'
import { getPanelContentInner } from '@/ui/frameContent'
import { checkEllipsisOverflow, invalidateEllipsisOverflow } from '@/ui/overflowEllipsis'
import { formatPlayerSeatLabel, getDisplayIdLabel } from '../helper/seatLabel'
import type { Room } from '../Room'
import { createCardButton, createUnknownButton, getCardRenderKey } from './cardButton'
import { MARK_SPELL_IDS } from './displayConfig'
import { reconcileRenderedItems, type RenderItem } from './renderItems'
import { getPileDisplayCards } from './pileOrder'

interface CardListOptions {
  ambiguous?: boolean
  unknownCountKnown?: boolean
}

type HandCardKind = 'known' | 'candidate'

/**
 * 按注册人数初始化手牌容器；后续按当前顺位绑定玩家并更新动态牌节点。
 */
export function initPlayerHandContainers(doc: Document, room: Room): void {
  const panel: HTMLElement | null = getPlayerHandPanel(doc)
  if (!panel) return

  panel.replaceChildren()

  const playerCount = Math.max(room.size, room.players.size)
  for (let displayID = 1; displayID <= playerCount; displayID++) {
    panel.appendChild(createPlayerHandContainer(doc, displayID))
  }
}

function createPlayerHandContainer(doc: Document, displayID: number): HTMLElement {
  const body = doc.createElement('div')
  body.className = 'order-body No' + displayID
  body.id = String(displayID)
  body.style.setProperty('--No-content', `'${getDisplayIdLabel(displayID)}号位'`)

  return body
}

/** 顺位变化时重新绑定容器、武将标签和手牌，隐藏多余的容器。 */
export function syncPlayerHandContainers(doc: Document, room: Room): boolean {
  const panel = getPlayerHandPanel(doc)
  if (!panel) return false

  const playersByDisplayID = new Map<number, Player>()
  for (const player of room.players.values()) {
    const viewID = room.getFixedViewId(player.seatID)
    if (viewID !== undefined) playersByDisplayID.set(viewID + 1, player)
  }

  let changed = false
  for (const container of panel.querySelectorAll<HTMLElement>(':scope > .order-body')) {
    const displayID = Number(container.id)
    const player = playersByDisplayID.get(displayID)
    const seatID = player ? String(player.seatID) : ''
    const display = player ? '' : 'none'
    if (player) {
      updatePlayerSeatLabel(
        doc,
        { fixedViewId: displayID, generals: player.generals },
        room.game.orderLabels
      )
    }
    if (container.dataset.seatId === seatID && container.style.display === display) continue

    container.dataset.seatId = seatID
    container.style.display = display
    // 只清除旧顺位的显示节点；调用方随后按 seatID 对应的 Player 数据全量重绘。
    container.replaceChildren()
    changed = true
  }
  return changed
}

/** 将玩家武将名和顺位标签写入主面板手牌容器。 */
export function updatePlayerSeatLabel(
  doc: Document,
  player: Pick<Player, 'fixedViewId' | 'generals'>,
  orderLabels: readonly string[]
): void {
  const fixedViewId = player.fixedViewId
  if (fixedViewId === undefined) return
  const container = doc.getElementById(String(fixedViewId))
  if (!container) return

  const label = `"${formatPlayerSeatLabel(player, { orderLabels })}"`
  if (container.style.getPropertyValue('--No-content') !== label) {
    container.style.setProperty('--No-content', label)
  }
}

/**
 * 渲染单个玩家的武将手牌明牌区：确定明牌 + 模糊明牌(候选席位角标) + 标记牌(按技能分组)
 * 容器 .order-body.No<order+1>，按 syncViewGroups 稳定顺序增量同步
 */
export function renderPlayerHand(doc: Document, player: Player, room: Room): void {
  const displayID = Number(player.fixedViewId)
  if (!Number.isFinite(displayID)) return

  const panel: HTMLElement | null = getPlayerHandPanel(doc)
  const body = panel?.querySelector<HTMLElement>(':scope > .order-body.No' + displayID)
  if (!body) return

  const items: RenderItem[] = []

  for (const card of player.knownHandCards) {
    items.push(createHandCardItem(doc, card, room, 'known'))
  }

  for (const card of player.candidateHandCards) {
    items.push(createHandCardItem(doc, card, room, 'candidate', true))
  }

  const markSpell: Partial<Record<number, string>> = SkillsConfig.GetInstance().markSpell

  player.markCards.forEach((cards, spellID) => {
    if (!MARK_SPELL_IDS.has(spellID)) return
    if (!cards || !cards.length) return
    const label = markSpell[spellID]
    items.push({
      key: 'mark:' + spellID,
      signature: JSON.stringify([
        label,
        cards.map((card) =>
          getCardRenderKey(
            card,
            room,
            card.locationCandidates.some((candidate) => candidate.type === 'player')
          )
        )
      ]),
      create: () => createMarkedCardNode(doc, spellID, cards, label, room)
    })
  })

  reconcileRenderedItems(body, items)
  syncSeatOverlayHand(doc, displayID, body)
}

function createHandCardItem(
  doc: Document,
  card: Card,
  room: Room,
  kind: HandCardKind,
  ambiguous = false
): RenderItem {
  return {
    key: 'hand:' + kind + ':' + card.id,
    signature: getCardRenderKey(card, room, ambiguous),
    create: () => createCardButton(doc, card, room, { ambiguous })
  }
}

function createMarkedCardNode(
  doc: Document,
  spellID: number,
  cards: readonly Card[],
  configuredLabel: string | undefined,
  room: Room
): HTMLElement {
  const markedCard = doc.createElement('div')
  markedCard.className = 'markedCard'

  const label = configuredLabel ?? String(spellID)
  const mark = doc.createElement('span')
  mark.className = 'mark'
  mark.textContent = label
  markedCard.appendChild(mark)

  cards.forEach((card) => {
    const button = createCardButton(doc, card, room, {
      ambiguous: card.locationCandidates.some((candidate) => candidate.type === 'player')
    })
    markedCard.appendChild(button)
  })

  return markedCard
}

function getPlayerHandPanel(doc: Document): HTMLElement | null {
  return getPanelContentInner(doc.getElementById('button')) as HTMLElement | null
}

/**
 * 渲染公共牌区：牌堆 → #paiduiCards，本回合弃牌 → #qipaiCards，场上模糊明牌 → #knownCards
 * 连续暗牌合并为单张占位按钮
 */
export function renderPublicZones(room: Room, doc: Document): void {
  const publicByZone = room.locationIndex.publicByZone
  const pileCards = publicByZone.get('pile') ?? room.getZone('pile').cards
  renderCardList(doc, room, 'paiduiCards', getPileDisplayCards(pileCards), {
    unknownCountKnown: room.isPileCountKnown
  })

  const timestamp = room.getCurrentTimestamp()
  const discardCards = (publicByZone.get('discard') ?? room.getZone('discard').cards).filter(
    (card) => card.turn === timestamp.turn && card.round === timestamp.round
  )
  renderCardList(doc, room, 'qipaiCards', discardCards)

  const fieldCards = room.ambiguousKnownIndex.getPublicFieldCandidateCards()
  renderCardList(doc, room, 'knownCards', fieldCards, { ambiguous: true })
}

/**
 * 将卡牌列表渲染进指定容器，连续暗牌合并为单张
 */
function renderCardList(
  doc: Document,
  room: Room,
  containerId: string,
  cards: Card[],
  options: CardListOptions = { ambiguous: false }
): void {
  const container = doc.getElementById(containerId)
  if (!container) return
  const items: RenderItem[] = []
  let i = 0
  while (i < cards.length) {
    const card = cards[i]
    if (card.isKnown) {
      items.push({
        key: 'card:' + card.id,
        signature: getCardRenderKey(card, room, options.ambiguous),
        create: () => createCardButton(doc, card, room, { ambiguous: options.ambiguous })
      })
      i++
    } else {
      let run = 1
      while (i + run < cards.length && !cards[i + run].isKnown) run++
      const count = options.unknownCountKnown === false ? null : run
      items.push({
        key: 'unknown:' + card.entityID,
        signature: String(count),
        create: () => createUnknownButton(doc, count)
      })
      i += run
    }
  }
  if (options.unknownCountKnown === false && cards.every((card) => card.isKnown)) {
    items.push({
      key: 'unknown:unobserved',
      signature: 'null',
      create: () => createUnknownButton(doc, null)
    })
  }
  reconcileRenderedItems(container, items)
}

function syncSeatOverlayHand(doc: Document, displayID: number, body: HTMLElement): void {
  const target = doc.querySelector<HTMLElement>('#seatUI #s' + displayID)
  if (!target) return

  const items = Array.from(body.querySelectorAll(':scope > [data-tracker-render-key]'), (node) => ({
    key: node.getAttribute('data-tracker-render-key')!,
    signature: node.getAttribute('data-tracker-render-signature')!,
    create: () => cloneRenderedNode(node)
  }))
  reconcileRenderedItems(target, items)
  checkSeatOverlayOverflow(target)
}

/** 清空座位镜像内容，并同步清掉可能残留的省略号标记。 */
export function clearSeatOverlayCards(orderBody: HTMLElement): void {
  invalidateEllipsisOverflow(orderBody)
  orderBody.querySelectorAll(':scope > .shoupai, :scope > .markedCard').forEach((e) => e.remove())
}

function cloneRenderedNode(node: Element): Element {
  const clone = node.cloneNode(true) as Element
  clone.removeAttribute('id')
  clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  return clone
}

/** 按当前布局刷新座位镜像省略号；清理/重绘会使未执行的测量失效。 */
export function checkSeatOverlayOverflow(orderBody: Element): void {
  checkEllipsisOverflow(orderBody)
}
