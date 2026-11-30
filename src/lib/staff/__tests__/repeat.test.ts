import { describe, expect, it } from 'vitest'
import { repeatDates } from '../repeat'

describe('repeatDates', () => {
  it('is just the one date for a one-off', () => {
    expect(repeatDates('2026-12-01', 'none', 5)).toEqual(['2026-12-01'])
  })
  it('repeats weekly and fortnightly across month and year ends', () => {
    expect(repeatDates('2026-12-22', 'weekly', 3)).toEqual(['2026-12-22', '2026-12-29', '2027-01-05'])
    expect(repeatDates('2026-12-22', 'fortnightly', 3)).toEqual(['2026-12-22', '2027-01-05', '2027-01-19'])
  })
  it('repeats monthly on the same day, clamped to short months', () => {
    expect(repeatDates('2026-11-30', 'monthly', 4)).toEqual(['2026-11-30', '2026-12-30', '2027-01-30', '2027-02-28'])
    expect(repeatDates('2026-10-15', 'monthly', 4)).toEqual(['2026-10-15', '2026-11-15', '2026-12-15', '2027-01-15'])
  })
  it('limits the count', () => {
    expect(repeatDates('2026-12-01', 'weekly', 99)).toHaveLength(12)
    expect(repeatDates('2026-12-01', 'weekly', 0)).toHaveLength(1)
  })
})
