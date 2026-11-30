import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

/**
 * Admin-only actions (for example reopening a closed day) can be done from
 * any staff login by typing an admin's password in a popup. The password is
 * checked once; a short-lived signed cookie then says "this user was cleared
 * by an admin" for a few minutes. Nothing about the admin's own session is
 * touched: staying signed in as reception, the person simply unlocks the
 * action.
 */

export const ELEVATION_COOKIE = 'kal_admin_ok'
export const ELEVATION_MINUTES = 10

function secret(): string {
  return process.env.STAFF_ELEVATION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'dev-only-secret'
}

function sign(userId: string, exp: number): string {
  return createHmac('sha256', secret()).update(`${userId}.${exp}`).digest('hex')
}

/** The cookie value that clears `userId` until `exp` (ms since epoch). */
export function makeElevationToken(userId: string, exp: number): string {
  return `${exp}.${sign(userId, exp)}`
}

/** True when `token` was made for `userId` and has not run out. */
export function isElevationValid(userId: string, token: string | undefined, nowMs = Date.now()): boolean {
  if (!token) return false
  const [expText, sig] = token.split('.')
  const exp = Number(expText)
  if (!Number.isFinite(exp) || exp < nowMs || !sig) return false
  const expected = sign(userId, exp)
  if (sig.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
}

export async function hasElevation(userId: string): Promise<boolean> {
  const store = await cookies()
  return isElevationValid(userId, store.get(ELEVATION_COOKIE)?.value)
}

export async function grantElevation(userId: string): Promise<void> {
  const store = await cookies()
  const exp = Date.now() + ELEVATION_MINUTES * 60_000
  store.set(ELEVATION_COOKIE, makeElevationToken(userId, exp), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ELEVATION_MINUTES * 60,
  })
}

export async function clearElevation(): Promise<void> {
  const store = await cookies()
  store.delete(ELEVATION_COOKIE)
}
