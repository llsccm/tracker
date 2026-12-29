import { Zone } from './Zone'
import { ExchangeBatch } from './ExchangeBatch'
import type { Card } from './Card'
import type { ZoneHost } from '../room/cardHost'
export class ExchangeZone extends Zone {
  private readonly exchangeBatches = new Map<string, ExchangeBatch>()
  constructor(room: ZoneHost<Zone>) {
    super('exchange', room)
  }
  getExchangeBatch(key: string): ExchangeBatch {
    if (this.zoneID !== 'exchange') throw new Error('命名交换批次只能属于 exchange 区')
    let batch = this.exchangeBatches.get(key)
    if (!batch) {
      batch = new ExchangeBatch(key, this)
      this.exchangeBatches.set(key, batch)
    }
    return batch
  }
  deleteExchangeBatch(key: string): void {
    this.exchangeBatches.get(key)?.clear()
    this.exchangeBatches.delete(key)
  }
  completeExchangeMove(): void {
    this.exchangeBatches.forEach((batch) => batch.completeMove())
  }
  protected override replaceReferences(previous: Card, next: Card): void {
    this.exchangeBatches.forEach((batch) => batch.replaceCard(previous, next))
  }
  override clear(): void {
    this.exchangeBatches.forEach((batch) => batch.clear())
    this.exchangeBatches.clear()
    super.clear()
  }
}
