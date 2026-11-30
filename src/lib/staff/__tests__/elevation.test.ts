import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({}) }))
import { isElevationValid, makeElevationToken } from '../elevation'
import { roleAllowed, isClinical } from '../roles'

describe('admin elevation token', () => {
  const now = 1_000_000
  it('accepts a fresh token for the same user only', () => {
    const t = makeElevationToken('u1', now + 60_000)
    expect(isElevationValid('u1', t, now)).toBe(true)
    expect(isElevationValid('u2', t, now)).toBe(false)
  })
  it('rejects expired, missing or tampered tokens', () => {
    const t = makeElevationToken('u1', now + 60_000)
    expect(isElevationValid('u1', t, now + 120_000)).toBe(false)
    expect(isElevationValid('u1', undefined, now)).toBe(false)
    expect(isElevationValid('u1', t.replace(/.$/, 'x'), now)).toBe(false)
    expect(isElevationValid('u1', `${now + 9_999_999}.${t.split('.')[1]}`, now)).toBe(false)
  })
})

describe('combined role', () => {
  it('passes where front desk or doctor is allowed, not admin-only', () => {
    expect(roleAllowed('front_desk_doctor', ['front_desk'])).toBe(true)
    expect(roleAllowed('front_desk_doctor', ['doctor'])).toBe(true)
    expect(roleAllowed('front_desk_doctor', ['admin'])).toBe(false)
    expect(roleAllowed('front_desk', ['doctor'])).toBe(false)
  })
  it('reads clinical records', () => {
    expect(isClinical('front_desk_doctor')).toBe(true)
    expect(isClinical('front_desk')).toBe(false)
  })
})
