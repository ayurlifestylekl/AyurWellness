import { describe, it, expect } from 'vitest'
import { splitVisits, visitRow } from '@/lib/staff/visit-split'
import type { PatientVisit } from '@/lib/staff/patients'

const v = (id: string, whenISO: string, status: PatientVisit['status'], treatmentName = 'Abhyanga'): PatientVisit => ({
  id, whenISO, status, treatmentName, bookingKind: 'treatment', patientName: 'Aina Test', therapistName: 'T1', clinicalNotes: null, consultationOutcome: null,
})

describe('splitVisits', () => {
  const now = '2026-12-07T04:00:00.000Z'
  it('puts future live bookings in upcoming, soonest first, and finished ones in past, newest first', () => {
    const { upcoming, past } = splitVisits([
      v('a', '2026-12-20T02:00:00.000Z', 'confirmed'),
      v('b', '2026-12-10T02:00:00.000Z', 'scheduled'),
      v('c', '2026-12-01T02:00:00.000Z', 'completed'),
      v('d', '2026-11-01T02:00:00.000Z', 'completed'),
      v('e', '2026-12-15T02:00:00.000Z', 'cancelled'),
      v('f', '2026-12-07T05:00:00.000Z', 'completed'),
    ], now)
    expect(upcoming.map((x) => x.id)).toEqual(['b', 'a'])
    expect(past.map((x) => x.id)).toEqual(['f', 'c', 'd'])
  })
  it('formats the row in Malaysia time', () => {
    const r = visitRow(v('a', '2026-12-07T02:30:00.000Z', 'confirmed'))
    expect(r.day).toBe('Monday')
    expect(r.date).toContain('2026')
    expect(r.therapy).toBe('Abhyanga')
  })
})

describe('isPastVisit', () => {
  it('counts finished or earlier-dated visits as past, not today or pending ones', async () => {
    const { isPastVisit } = await import('@/lib/staff/visit-split')
    expect(isPastVisit({ status: 'completed', appointmentDatetime: '2026-12-20T02:00:00Z' }, '2026-12-07')).toBe(true)
    expect(isPastVisit({ status: 'confirmed', appointmentDatetime: '2026-12-06T02:00:00Z' }, '2026-12-07')).toBe(true)
    expect(isPastVisit({ status: 'confirmed', appointmentDatetime: '2026-12-07T02:00:00Z' }, '2026-12-07')).toBe(false)
    expect(isPastVisit({ status: 'pending', appointmentDatetime: '2026-12-01T02:00:00Z' }, '2026-12-07')).toBe(false)
  })
})
