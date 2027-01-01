import { clamp } from '@/utils/math'
import { DoudizhuState } from './doudizhuState'
import { POKER_RANK_LABELS, POKER_RANK_ORDER, decodePokerCardId } from '@/utils/pokerCard'

const TRACKER_ID = 'sgs-ddz-tracker'
const STYLE_ID = 'sgs-ddz-tracker-style'
const SPELL_LABELS = {
  1: '仁德',
  2: '武圣',
  3: '观星',
  4: '冲阵',
  5: '铁骑',
  6: '奇才',
  7: '制衡',
  8: '奇袭',
  9: '克己',
  10: '苦肉',
  11: '英姿',
  12: '国色',
  13: '连营',
  14: '奸雄',
  15: '反馈',
  16: '刚烈',
  17: '突袭',
  18: '遗计',
  19: '洛神',
  20: '急救',
  21: '无双',
  22: '闭月',
  23: '烈弓',
  24: '奇谋',
  25: '严整',
  26: '红颜',
  27: '不屈',
  28: '鬼道',
  29: '蛊惑',
  30: '伪帝',
  31: '妄尊',
  32: '天义',
  33: '猛进',
  34: '双雄',
  35: '血裔',
  36: '断粮',
  37: '暴虐',
  38: '缔盟',
  39: '享乐',
  40: '激昂',
  41: '化身',
  42: '丰姿',
  43: '伏骑',
  44: '节命',
  45: '挑衅',
  46: '破军',
  47: '权计',
  100: '强易'
}
const state = new DoudizhuState()
const viewMountListeners = new Set()
const tracker = {
  bottomDom: null,
  seatDoms: {
    0: null,
    1: null,
    2: null
  },
  mountTimer: 0
}

function getCardsText(cardIds, formatCard) {
  const suitOrder = { 4: 0, 1: 1, 3: 2, 2: 3 }
  const cards = Array.from(cardIds, formatCard).filter(Boolean)
  cards.sort((left, right) => {
    const rankDiff =
      POKER_RANK_ORDER.indexOf(left.displayRank ?? left.rank) -
      POKER_RANK_ORDER.indexOf(right.displayRank ?? right.rank)
    if (rankDiff !== 0) return rankDiff
    const colorDiff = (suitOrder[left.suit] ?? 99) - (suitOrder[right.suit] ?? 99)
    if (colorDiff !== 0) return colorDiff
    return left.cardId - right.cardId
  })
  return cards.map((card) => card.displayText ?? card.text)
}

function getHandCardsText(cardIds, isExtra = null) {
  return getCardsText(cardIds, (id) => {
    const card = state.getHandCard(id)
    return card && (isExtra == null || card.isExtra === isExtra) ? card : null
  })
}

function getSpellAreasText(seat) {
  if (!seat) return []
  return Object.keys(seat.spellAreas)
    .map((areaId) => Number(areaId))
    .filter((areaId) => areaId > 0)
    .sort((left, right) => left - right)
    .map((areaId) => {
      const cards = getCardsText(seat.spellAreas[areaId], decodePokerCardId)
      return {
        areaId,
        cards
      }
    })
    .filter((area) => area.cards.length)
}

function getCanvasMetrics() {
  const canvas = document.querySelector('canvas')
  const rect = canvas?.getBoundingClientRect()
  if (!rect || rect.width <= 0 || rect.height <= 0) return null
  return rect
}

function updateResponsiveVars() {
  const canvas = getCanvasMetrics()
  if (!canvas) return
  const root = document.documentElement
  const bottomWidth = clamp(canvas.width * 0.42, 420, 560)
  const seatWidth = clamp(canvas.width * 0.1, 108, 180)
  const panelPadY = clamp(canvas.height * 0.004, 2, 4)
  const panelPadX = clamp(canvas.width * 0.006, 6, 10)
  const titleSize = clamp(canvas.width * 0.009, 10, 12)
  const textSize = clamp(canvas.width * 0.0085, 10, 12)
  const gap = clamp(canvas.width * 0.0035, 2, 4)
  const topGap = clamp(canvas.height * 0.015, 8, 16)
  const sideGap = clamp(canvas.width * 0.008, 8, 16)

  root.style.setProperty('--ddz-bottom-width', `${bottomWidth}px`)
  root.style.setProperty('--ddz-seat-width', `${seatWidth}px`)
  root.style.setProperty('--ddz-panel-pad-y', `${panelPadY}px`)
  root.style.setProperty('--ddz-panel-pad-x', `${panelPadX}px`)
  root.style.setProperty('--ddz-title-size', `${titleSize}px`)
  root.style.setProperty('--ddz-text-size', `${textSize}px`)
  root.style.setProperty('--ddz-gap', `${gap}px`)
  root.style.setProperty('--ddz-top-gap', `${topGap}px`)
  root.style.setProperty('--ddz-side-gap', `${sideGap}px`)
}

function getBottomAnchor() {
  const canvas = getCanvasMetrics()
  if (!canvas) return null
  return {
    left: canvas.left + canvas.width / 2,
    top: canvas.top + clamp(canvas.height * 0.005, 3, 5)
  }
}

function getSeatSide(seat) {
  const mySeat = state.seats[state.myid]
  if (!seat || !mySeat || seat.seat === state.myid) return null
  if (seat.order == null || mySeat.order == null) return null
  const rightOrder = mySeat.order === 3 ? 1 : mySeat.order + 1
  const leftOrder = mySeat.order === 1 ? 3 : mySeat.order - 1
  if (seat.order === leftOrder) return 'left'
  if (seat.order === rightOrder) return 'right'
  return null
}

function getOpponentAnchor(side, dom = null) {
  const canvas = getCanvasMetrics()
  if (!canvas) return null
  if (side !== 'left' && side !== 'right') return null
  const gap = clamp(canvas.width * 0.008, 8, 16) + 16
  const halfWidth = (dom?.offsetWidth || 0) / 2
  const sideX =
    side === 'left' ? canvas.left + halfWidth + gap : canvas.left + canvas.width - halfWidth - gap
  return {
    left: sideX,
    top: canvas.top + canvas.height * 0.42
  }
}

function clearDom(key, seat = null) {
  if (key === 'bottom') {
    const mounted = tracker.bottomDom != null
    tracker.bottomDom?.remove?.()
    tracker.bottomDom = null
    if (mounted) viewMountListeners.forEach((listener) => listener(false))
    return
  }
  tracker.seatDoms[seat]?.remove?.()
  tracker.seatDoms[seat] = null
}

function syncMountedDom() {
  if (!state.active) {
    clearAllDom()
    stopMountTimer()
    return
  }
  if (!getCanvasMetrics()) {
    clearAllDom()
    return
  }
  if (
    !tracker.bottomDom?.isConnected ||
    Object.values(tracker.seatDoms).some((dom) => dom && !dom.isConnected)
  ) {
    renderTracker()
    return
  }

  updateResponsiveVars()
  if (tracker.bottomDom) {
    const anchor = getBottomAnchor()
    if (!anchor) {
      clearDom('bottom')
    } else {
      tracker.bottomDom.style.left = `${anchor.left}px`
      tracker.bottomDom.style.top = `${anchor.top}px`
    }
  }

  Object.keys(tracker.seatDoms).forEach((seat) => {
    const dom = tracker.seatDoms[seat]
    if (!dom) return
    const seatData = state.seats[seat]
    const anchor = getOpponentAnchor(getSeatSide(seatData), dom)
    if (!anchor) {
      clearDom('seat', Number(seat))
      return
    }
    dom.style.left = `${anchor.left}px`
    dom.style.top = `${anchor.top}px`
  })
}

function ensureMountTimer() {
  if (tracker.mountTimer || typeof window === 'undefined') return
  tracker.mountTimer = window.setInterval(syncMountedDom, 200)
}

function ensureStyle() {
  const style = document.getElementById(STYLE_ID) || document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
		[id^="${TRACKER_ID}"] {
			position: fixed;
			z-index: 2147483647;
			transform: translateX(-50%);
			padding: var(--ddz-panel-pad-y, 6px) var(--ddz-panel-pad-x, 8px);
			border-radius: 6px;
			background: linear-gradient(180deg, rgba(16, 22, 28, 0.94), rgba(29, 40, 48, 0.94));
			color: #f5efe4;
			border: 1px solid rgba(255, 219, 160, 0.35);
			box-shadow: 0 12px 36px rgba(0, 0, 0, 0.35);
			font: var(--ddz-text-size, 11px)/1.4 "Helvetica Neue", "PingFang SC", sans-serif;
			pointer-events: none;
		}
		#${TRACKER_ID} {
			width: var(--ddz-bottom-width, 152px);
			display: flex;
			align-items: center;
			gap: var(--ddz-gap, 3px);
			padding-top: 1px;
			padding-bottom: 1px;
		}
		[id^="${TRACKER_ID}-seat-"] {
			width: var(--ddz-seat-width, 132px);
		}
		[id^="${TRACKER_ID}"] * {
			box-sizing: border-box;
		}
		[id^="${TRACKER_ID}"] .ddz-title {
			font-weight: 700;
			margin-bottom: 0;
			font-size: var(--ddz-title-size, 11px);
			color: rgba(255, 219, 160, 0.92);
			white-space: nowrap;
		}
		[id^="${TRACKER_ID}"] .ddz-grid {
			display: grid;
			grid-template-columns: repeat(15, minmax(0, 1fr));
			flex: 1 1 auto;
			gap: var(--ddz-gap, 3px);
		}
		[id^="${TRACKER_ID}"] .ddz-cell {
			padding: calc(var(--ddz-gap, 3px) + 1px) 2px;
			border-radius: 6px;
			text-align: center;
			background: rgba(255, 255, 255, 0.06);
		}
		[id^="${TRACKER_ID}"] .ddz-rank {
			font-weight: 700;
			font-size: var(--ddz-text-size, 11px);
		}
		[id^="${TRACKER_ID}"] .ddz-count {
			margin-top: 1px;
			font-size: var(--ddz-text-size, 11px);
			color: rgba(255, 219, 160, 0.92);
		}
		[id^="${TRACKER_ID}"] .ddz-rank-warn {
			color: #ff6b6b;
			font-weight: 700;
		}
		[id^="${TRACKER_ID}"] .ddz-seat {
			min-width: 0;
		}
		[id^="${TRACKER_ID}"] .ddz-seat-head {
			display: flex;
			justify-content: space-between;
			margin-bottom: 4px;
			font-weight: 700;
		}
		[id^="${TRACKER_ID}"] .ddz-seat-count {
			font-size: 11px;
			color: rgba(245, 239, 228, 0.72);
		}
		[id^="${TRACKER_ID}"] .ddz-seat-cards {
			line-height: 1.55;
			word-break: break-all;
		}
		[id^="${TRACKER_ID}"] .ddz-card {
			display: inline-block;
			white-space: nowrap;
			word-break: normal;
		}
		[id^="${TRACKER_ID}"] .ddz-candidates {
			color: #c7b3ef;
		}
		[id^="${TRACKER_ID}"] .ddz-seat-spells {
			margin-top: 6px;
			display: flex;
			flex-direction: column;
			gap: 4px;
		}
		[id^="${TRACKER_ID}"] .ddz-spell-row {
			line-height: 1.55;
			word-break: break-all;
			color: rgba(255, 219, 160, 0.92);
		}
		[id^="${TRACKER_ID}"] .ddz-empty {
			color: rgba(245, 239, 228, 0.5);
		}
	`
  if (!style.isConnected) document.head.appendChild(style)
}

function ensureBottomDom() {
  if (tracker.bottomDom?.isConnected) return tracker.bottomDom
  ensureStyle()
  const root = document.createElement('div')
  root.id = TRACKER_ID
  root.innerHTML = `
		<div class="ddz-grid" data-remaining-grid></div>
	`
  document.body.appendChild(root)
  tracker.bottomDom = root
  viewMountListeners.forEach((listener) => listener(true))
  ensureMountTimer()
  return root
}

function ensureSeatDom(seat) {
  if (tracker.seatDoms[seat]?.isConnected) return tracker.seatDoms[seat]
  ensureStyle()
  const root = document.createElement('div')
  root.id = `${TRACKER_ID}-seat-${seat}`
  root.className = 'ddz-seat'
  document.body.appendChild(root)
  tracker.seatDoms[seat] = root
  ensureMountTimer()
  return root
}

function renderBottomTracker(inferred) {
  const anchor = getBottomAnchor()
  if (!anchor) {
    clearDom('bottom')
    return
  }
  updateResponsiveVars()
  const root = ensureBottomDom()
  const rankCounts = state.getRemainingRankCounts()
  const possibleBombRanks = new Set(state.getPossibleBombRanks(inferred))
  root.querySelector('[data-remaining-grid]').innerHTML = POKER_RANK_ORDER.map(
    (rankName) => `
		<div class="ddz-cell">
			<div class="ddz-rank ${possibleBombRanks.has(rankName) ? 'ddz-rank-warn' : ''}">${POKER_RANK_LABELS[rankName]}</div>
			<div class="ddz-count">${rankCounts[rankName] || 0}</div>
		</div>
	`
  ).join('')
  root.style.left = `${anchor.left}px`
  root.style.top = `${anchor.top}px`
}

function renderSeatTracker(seat, inferredIds) {
  updateResponsiveVars()
  const root = ensureSeatDom(seat.seat)
  const knownIds = new Set([...seat.knownIds, ...inferredIds])
  const candidateIds = state.getHandCandidateIds(seat.seat)
  const groups = [
    { isExtra: false, label: '明牌' },
    { isExtra: true, label: '额外牌' }
  ].map(({ isExtra, label }) => ({
    label,
    cards: getHandCardsText(knownIds, isExtra),
    candidates: getHandCardsText(candidateIds, isExtra)
  }))
  const candidateText = groups
    .filter((group) => group.candidates.length)
    .map((group) => `${group.label}：${renderCardFaces(group.candidates)}`)
    .join('；')
  const spellAreas = getSpellAreasText(seat)
  root.innerHTML = `
		<div class="ddz-seat-head">
			<span class="ddz-title">${seat.order ?? seat.seat}号位</span>
			<span class="ddz-seat-count">已知${groups.reduce((count, group) => count + group.cards.length, 0)}张</span>
		</div>
		${groups.map(({ label, cards }) => `<div class="ddz-seat-cards ${cards.length ? '' : 'ddz-empty'}">${label}：${cards.length ? renderCardFaces(cards) : '无'}</div>`).join('')}
		${candidateText ? `<div class="ddz-seat-cards ddz-candidates">候选：${candidateText}</div>` : ''}
		<div class="ddz-seat-spells ${spellAreas.length ? '' : 'ddz-empty'}">${spellAreas.length ? spellAreas.map((area) => `<div class="ddz-spell-row">${SPELL_LABELS[area.areaId] || `spell ${area.areaId}`}: ${renderCardFaces(area.cards)}</div>`).join('') : '暂无已知技能牌'}</div>
	`
  const anchor = getOpponentAnchor(getSeatSide(seat), root)
  if (!anchor) {
    clearDom('seat', seat.seat)
    return
  }
  root.style.left = `${anchor.left}px`
  root.style.top = `${anchor.top}px`
}

function renderCardFaces(cards) {
  return cards.map((card) => `<span class="ddz-card">${card}</span>`).join(' ')
}

function renderTracker() {
  if (!state.active || !getCanvasMetrics()) {
    clearAllDom()
    return
  }

  const inferred = state.getInferredHands()
  renderBottomTracker(inferred)
  Object.values(state.seats).forEach((seat) => {
    if (state.myid == null || seat.seat === state.myid || seat.order == null) {
      clearDom('seat', seat.seat)
      return
    }
    const cards = getHandCardsText(seat.knownIds)
    const spellAreas = getSpellAreasText(seat)
    if (
      !cards.length &&
      !inferred[seat.seat].size &&
      !state.getHandCandidateIds(seat.seat).length &&
      !spellAreas.length &&
      seat.role === 'unknown'
    ) {
      clearDom('seat', seat.seat)
      return
    }
    renderSeatTracker(seat, inferred[seat.seat])
  })
}

function clearAllDom() {
  clearDom('bottom')
  clearDom('seat', 0)
  clearDom('seat', 1)
  clearDom('seat', 2)
}

function stopMountTimer() {
  if (!tracker.mountTimer || typeof window === 'undefined') return
  window.clearInterval(tracker.mountTimer)
  tracker.mountTimer = 0
}

export function isDoudizhuTrackerActive() {
  return state.active
}

export function subscribeDoudizhuViewMount(listener) {
  viewMountListeners.add(listener)
  listener(tracker.bottomDom?.isConnected ?? false)
  return () => viewMountListeners.delete(listener)
}

export function resetDoudizhuTracker() {
  clearAllDom()
  stopMountTimer()
  state.reset()
}

export function getDoudizhuSnapshot() {
  const snapshot = state.getSnapshot()
  return {
    ...snapshot,
    seats: Object.fromEntries(
      Object.entries(snapshot.seats).map(([seatId, seat]) => [
        seatId,
        {
          ...seat,
          knownCards: getHandCardsText(seat.knownIds),
          inferredCards: getHandCardsText(seat.inferredIds),
          candidateCards: getHandCardsText(seat.candidateIds),
          spellAreas: Object.fromEntries(
            getSpellAreasText(state.seats[seatId]).map((area) => [area.areaId, area.cards])
          )
        }
      ])
    )
  }
}

export function handleDoudizhuMessage(arg) {
  const event = state.handleMessage(arg)
  if (!event) return
  if (event.type === 'start' || event.type === 'end') {
    clearAllDom()
    stopMountTimer()
  }
  if (event.type === 'end') return
  // 协议可能早于 canvas 就绪到达，重试挂载不能依赖已有面板节点。
  ensureMountTimer()
  renderTracker()
}
