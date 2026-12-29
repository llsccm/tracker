import { UI } from './state'

export function resetGameUIState(): void {
  UI.seatUIs = []
  UI.friendGeneral = 0
}
