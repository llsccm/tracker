import type { Card } from '../model/Card'
import type { SeatID } from '../types/primitives'
import type { ConstraintGroup } from '../constraint/ConstraintGroup'

export type CardInstanceStatus = 0 | 1 | 2 | 3

export type QueryDimension =
  | 'nameIndex'
  | 'colorIndex'
  | 'numberIndex'
  | 'typeIndex'
  | 'statusIndex'

export interface AmbiguousKnownItem {
  card: Card
  candidateSeats: SeatID[]
  groups: ConstraintGroup[]
  description: string
}
