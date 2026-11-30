'use server'

import { cookies } from 'next/headers'
import { createClient as createSb } from '@supabase/supabase-js'
import { z } from 'zod'
import { requireStaff } from './guard'
import { grantElevation, hasElevation } from './elevation'

type Result = { ok: true } | { ok: false; error: string }

const FAILS = 'kal_admin_fails'
const MAX_FAILS = 5

/**
 * Check an admin's password and clear the signed-in staff member for admin
 * actions for a few minutes. Wrong passwords are slowed and, after a few, locked
 * for ten minutes.
 */
export async function unlockAdmin(password: string): Promise<Result> {
  const { db, userId } = await requireStaff()
  const parsed = z.string().min(1).max(200).safeParse(password)
  if (!parsed.success) return { ok: false, error: 'Enter the admin password.' }

  const store = await cookies()
  const fails = Number(store.get(FAILS)?.value ?? 0)
  if (fails >= MAX_FAILS) return { ok: false, error: 'Too many wrong passwords. Try again in ten minutes, or ask an admin.' }

  const { data: admins } = await db.from('users').select('id, email').eq('role', 'admin')
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  for (const a of (admins ?? []) as { id: string; email: string | null }[]) {
    if (!a.email) continue
    // A throwaway client: it never stores a session, so it cannot change who is signed in here.
    const sb = createSb(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await sb.auth.signInWithPassword({ email: a.email, password: parsed.data })
    if (!error && data.session) {
      // End the session we just made so no admin login is left behind (this one only, not the admin's own).
      await sb.auth.signOut({ scope: 'local' }).catch(() => {})
      await grantElevation(userId)
      store.delete(FAILS)
      console.info(`[elevation] user ${userId} cleared by admin ${a.id}`)
      return { ok: true }
    }
  }
  await new Promise((r) => setTimeout(r, 700))
  store.set(FAILS, String(fails + 1), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 })
  return { ok: false, error: 'That isn’t an admin password.' }
}

/** Whether the signed-in staff member is currently cleared for admin actions. */
export async function adminUnlocked(): Promise<boolean> {
  const { userId } = await requireStaff()
  return hasElevation(userId)
}
