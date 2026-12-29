import type { Card } from '../model/Card'
import type { Player } from '../model/Player'
import type { RoomContext } from '../room/contracts'
import type { SeatID } from '../types/primitives'
export function syncPlayerViewGroups(room: RoomContext, seatIDs?: Iterable<SeatID>): void {
  const idx = room.locationIndex
  const targetPlayers =
    seatIDs === undefined
      ? Array.from(room.players.values())
      : Array.from(seatIDs, (seatID) => room.getPlayer(seatID)).filter((player): player is Player =>
          Boolean(player)
        )

  targetPlayers.forEach((player) => {
    const seat = player.seatID
    const knownHand = idx.knownHandBySeat.get(seat) ?? []
    const candidateHand = idx.candidateHandBySeat.get(seat) ?? []
    const equip = idx.equipBySeat.get(seat) ?? []
    const judge = idx.judgeBySeat.get(seat) ?? []
    const mark = idx.markBySeatAndSpell.get(seat) ?? new Map()

    player.knownHandCards = syncStableCardList(player.knownHandCards, knownHand)
    player.candidateHandCards = syncStableCardList(player.candidateHandCards, candidateHand)
    player.equipCards = syncStableCardList(player.equipCards, equip)
    player.judgeCards = syncStableCardList(player.judgeCards, judge)

    for (const spellID of player.markCards.keys()) {
      if (!mark.has(spellID)) {
        player.markCards.delete(spellID)
      }
    }

    mark.forEach((spellCards, spellID) => {
      player.markCards.set(
        spellID,
        syncStableCardList(player.markCards.get(spellID) ?? [], spellCards)
      )
    })
  })
}
function syncStableCardList(existingCards: Card[] = [], currentCards: Card[] = []): Card[] {
  const currentSet = new Set(currentCards)
  const existingSet = new Set(existingCards)
  const nextCards = existingCards.filter((card) => currentSet.has(card))

  currentCards.forEach((card) => {
    if (!existingSet.has(card)) {
      nextCards.push(card)
    }
  })

  return nextCards
}
