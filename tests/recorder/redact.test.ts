import { describe, expect, it } from 'vitest'
import { redactSeatInfoEntry, SessionPseudonymizer } from '@/recorder/redact'

describe('SessionPseudonymizer', () => {
  it('deterministically maps player IDs within a session and resets across sessions', () => {
    const pseudonymizer = new SessionPseudonymizer()

    expect(pseudonymizer.pseudonymizePlayerId(12345678)).toBe(900_000_001)
    expect(pseudonymizer.pseudonymizePlayerId(87654321)).toBe(900_000_002)
    expect(pseudonymizer.pseudonymizePlayerId(12345678)).toBe(900_000_001)
    expect(pseudonymizer.pseudonymizePlayerId(0)).toBe(0)

    pseudonymizer.reset()
    expect(pseudonymizer.pseudonymizePlayerId(87654321)).toBe(900_000_001)
  })
})

describe('field redaction rules', () => {
  it.each([
    [
      { seat_id: 3, user_temp_id: 666888999 },
      { seat_id: 3, user_temp_id: 900_000_001 }
    ],
    [
      { SeatID: 3, ClientID: 666888999 },
      { SeatID: 3, ClientID: 900_000_001 }
    ]
  ])('preserves seat fields and maps the player ID: %j', (rawSeat, expected) => {
    const { entry, redactedCount } = redactSeatInfoEntry(
      rawSeat,
      new SessionPseudonymizer(),
      (obj, key) => obj[key]
    )

    expect(entry).toEqual(expected)
    expect(redactedCount).toBe(1)
  })
})
