import type { AmbiguousDiscardRecycleGroup } from '../identity/types'

export interface ShufflePileOptions {
  cardCount?: number | null
  ambiguousDiscardRecycleGroups?: readonly AmbiguousDiscardRecycleGroup[]
}
