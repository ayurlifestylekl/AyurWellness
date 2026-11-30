import { describe, expect, it, vi } from 'vitest'
import { isReadyToRun, getOperationalActionState } from '@/lib/booking/operations'

vi.mock('server-only', () => ({}))
import { carryProfileChange, profileIdentity } from '../patients'

describe('a booking made at the centre needs no approval', () => {
  it('is ready when it has its therapist, or is a consultation', () => {
    expect(isReadyToRun({ status: 'scheduled', bookingKind: 'treatment', assignedTherapistCode: 'M01' })).toBe(true)
    expect(isReadyToRun({ status: 'scheduled', bookingKind: 'consultation', assignedTherapistCode: null })).toBe(true)
  })
  it('still needs approval without a therapist, or when it is a web request', () => {
    expect(isReadyToRun({ status: 'scheduled', bookingKind: 'treatment', assignedTherapistCode: null })).toBe(false)
    expect(isReadyToRun({ status: 'pending', bookingKind: 'treatment', assignedTherapistCode: 'M01' })).toBe(false)
  })
  it('check-in is offered for it, and blocked without a therapist', () => {
    expect(getOperationalActionState({ status: 'scheduled', bookingKind: 'treatment', assignedTherapistCode: 'M01' }).blocked).toBe(false)
    expect(getOperationalActionState({ status: 'scheduled', bookingKind: 'treatment', assignedTherapistCode: null }).blocked).toBe(true)
  })
})

// A tiny stand-in for the database: tables of rows with the few query methods these helpers use.
function fakeDb(tables: Record<string, Record<string, unknown>[]>) {
  const updates: { table: string; patch: Record<string, unknown>; ids: string[] }[] = []
  const from = (table: string) => {
    let rows = tables[table].map((r) => ({ ...r }))
    const q: Record<string, unknown> = {
      select: () => q,
      limit: () => q,
      ilike: (col: string, pat: string) => {
        const digits = pat.replace(/\D/g, '')
        rows = rows.filter((r) => String(r[col] ?? '').replace(/\D/g, '').includes(digits))
        return q
      },
      update: (patch: Record<string, unknown>) => ({
        in: async (_c: string, ids: string[]) => {
          updates.push({ table, patch, ids })
          return { error: null }
        },
      }),
      then: (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(res),
    }
    return q
  }
  return { db: { from } as never, updates }
}

const profile = { id: 'p1', full_name: 'AKHIL HARIKUMARANTHAMPY SREELATHA', phone: '0102823518', email: null, gender: 'male', date_of_birth: null, address: null, conditions: null, allergies: null, medications: null, notes: null, created_at: '', updated_at: '' }

describe('a booking typed as "Akhil" finds the saved profile', () => {
  it('returns the profile name and id for the same phone and first name', async () => {
    const { db } = fakeDb({ patients: [profile] })
    expect(await profileIdentity(db, { phone: '+60 10-282 3518', name: 'AKHIL' })).toEqual({ id: 'p1', name: 'AKHIL HARIKUMARANTHAMPY SREELATHA' })
  })
  it('does not merge a different first name on the same phone', async () => {
    const { db } = fakeDb({ patients: [profile] })
    expect(await profileIdentity(db, { phone: '0102823518', name: 'Meera' })).toBeNull()
  })
  it('returns nothing without a phone', async () => {
    const { db } = fakeDb({ patients: [profile] })
    expect(await profileIdentity(db, { phone: null, name: 'AKHIL' })).toBeNull()
  })
})

describe('correcting a profile carries to its bookings', () => {
  it('renames only the bookings that belonged to the old details', async () => {
    const { db, updates } = fakeDb({
      appointments: [
        { id: 'a1', patient_name: 'AKHIL', patient_phone: '0102823518' },
        { id: 'a2', patient_name: 'Akhil Kumar', patient_phone: '+60 10-282 3518' },
        { id: 'a3', patient_name: 'Meera', patient_phone: '0102823518' },
      ],
    })
    const n = await carryProfileChange(db, { phone: '0102823518', fullName: 'AKHIL' }, { phone: '0102823518', fullName: 'Akhil Harikumaranthampy Sreelatha' })
    expect(n).toBe(2)
    expect(updates[0].ids.sort()).toEqual(['a1', 'a2'])
    expect(updates[0].patch).toEqual({ patient_name: 'Akhil Harikumaranthampy Sreelatha', patient_phone: '0102823518' })
  })
  it('does nothing when nothing changed', async () => {
    const { db, updates } = fakeDb({ appointments: [{ id: 'a1', patient_name: 'AKHIL', patient_phone: '0102823518' }] })
    expect(await carryProfileChange(db, { phone: '0102823518', fullName: 'AKHIL' }, { phone: '0102823518', fullName: 'AKHIL' })).toBe(0)
    expect(updates).toHaveLength(0)
  })
})
