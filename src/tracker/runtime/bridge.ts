import { resetGameUIState } from '@/appState/lifecycle'
import { applyGameStateEffects } from '@/runtime/gameStateEffects'
import { Game } from '../Game'
import { TrackerController } from './trackerController'
import { mount, scheduleRender, unmount, updateSeatLabel } from '../view'
import { trackerLogger } from '@/utils/logger'
import type { TrackerView } from '../types/controller'

const trackerView = {
  mount,
  scheduleRender,
  unmount,
  updateSeatLabel
} as TrackerView

let readSeatUIs: () => unknown = () => {}

export function setTrackerSeatUIReader(reader: () => unknown): void {
  readSeatUIs = reader
}

Game.setLifecycleListener((event) => {
  if (event.type === 'beginPlayback') resetGameUIState()
  applyGameStateEffects(Game, event)
})

Game.setGeneralChangeListener((player) => {
  tracker.updateTrackerSeatLabel(player.seatID)
})

export const tracker = new TrackerController({
  view: trackerView,
  gameState: Game,
  getSeatUIs: () => readSeatUIs(),
  logger: trackerLogger
})
