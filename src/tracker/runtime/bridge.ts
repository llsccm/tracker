import { Game } from '../Game'
import { TrackerController } from './trackerController'
import * as view from '../view'
import { trackerLogger } from '@/utils/logger'
import type { TrackerView } from '../types/controller'

let readSeatUIs: () => unknown = () => {}

export function setTrackerSeatUIReader(reader: () => unknown): void {
  readSeatUIs = reader
}

Game.setGeneralChangeListener((player) => {
  tracker.updateTrackerSeatLabel(player.seatID)
})

export const tracker = new TrackerController({
  view: view as TrackerView,
  gameState: Game,
  getSeatUIs: () => readSeatUIs(),
  logger: trackerLogger
})
