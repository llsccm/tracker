import { getCardFaceHtml } from '@/utils'
import type { Card } from '@/tracker/model/Card'
import type { CardInstance, CardInstanceStatus } from '../projection/CardCounter'
import type { Room } from '../Room'
import { getCardLocationDescription } from '../helper/cardDescription'

interface CardButtonOptions {
  ambiguous?: boolean
}

const STATUS_COLORS = ['', 'cyan', '#23201d', 'green']
const STATUS_LABELS = ['牌堆', '', '弃牌堆', '销毁']
const CARD_BUTTON_CLASS = 'shoupai'
const RED_CARD_CLASS = 'red-card'
const UNKNOWN_CARD_CLASS = 'unknown-card'

export function getCardRenderKey(card: Card, room: Room, ambiguous = false): string {
  return JSON.stringify([
    card.id,
    card.isKnown,
    card.subZone,
    card.spellID,
    card.color,
    getCardFaceHtml(card),
    getCardLocationDescription(card, room),
    ambiguous
  ])
}

export function getQueryRenderKey(
  inst: CardInstance,
  status: CardInstanceStatus,
  room: Room
): string {
  const card = room.cardIndex.get(inst.id)
  return JSON.stringify([
    inst.id,
    status,
    inst.color,
    getCardFaceHtml(inst),
    status === 1 && card ? getCardLocationDescription(card, room) : STATUS_LABELS[status]
  ])
}

/**
 * 为重构版 Card 实例生成手牌/公共区用的 shoupai 按钮
 * tooltip 走 getCardLocationDescription(card, room)，不依赖旧版 cardManager.findKZ
 * @param doc - 目标 document（iframe.contentDocument）
 */
export function createCardButton(
  doc: Document,
  card: Card,
  room: Room,
  options: CardButtonOptions = {}
): HTMLButtonElement {
  const button = doc.createElement('button')
  button.classList.add(CARD_BUTTON_CLASS)
  button.id = 'card' + card.id
  button.classList.toggle(RED_CARD_CLASS, card.color > 0 && card.color <= 2)
  button.innerHTML = getCardFaceHtml(card)
  button.title = getCardLocationDescription(card, room)

  if (options.ambiguous) {
    button.classList.add('candidate-card')
    button.setAttribute('aria-disabled', 'true')
  }

  return button
}

/**
 * 生成暗牌占位按钮（连续暗牌合并为一张）
 */
export function createUnknownButton(doc: Document, count: number | null): HTMLButtonElement {
  const button = doc.createElement('button')
  button.classList.add(CARD_BUTTON_CLASS, UNKNOWN_CARD_CLASS)
  button.disabled = true
  button.innerHTML = count === null ? '?' : count > 1 ? `${count}` : '暗'
  button.title = count === null ? '暗牌数量未知' : `${count} 张暗牌`
  return button
}

/**
 * 生成查询面板的单卡按钮，按位置状态着色
 * @param key - 位置状态（0 牌堆 / 1 场上 / 2 弃牌 / 3 销毁）
 */
export function createQueryButton(
  doc: Document,
  inst: CardInstance,
  key: CardInstanceStatus,
  room?: Room
): HTMLButtonElement {
  const button = doc.createElement('button')
  button.classList.add(CARD_BUTTON_CLASS)
  button.classList.toggle(RED_CARD_CLASS, inst.color > 0 && inst.color <= 2)
  button.id = 'Qcard' + inst.id
  button.innerHTML = getCardFaceHtml(inst)
  button.style.backgroundColor = STATUS_COLORS[key] ?? ''

  if (key === 1) {
    const card = room?.cardIndex.get(inst.id)
    button.title = card && room ? getCardLocationDescription(card, room) : ''
  } else {
    button.title = STATUS_LABELS[key] ?? ''
  }

  return button
}
