'use server'

import { revalidatePath } from 'next/cache'
import { requireStaff } from './guard'

type Ok = { ok: true }
type Err = { error: string }

/** Create a new therapist. Code is immutable after creation. */
export async function createTherapist(input: {
  code: string
  name: string
  gender: 'male' | 'female'
}): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  
  const code = input.code.trim().toUpperCase()
  const name = input.name.trim()
  
  if (!code || !/^[A-Z0-9_]{2,10}$/.test(code)) {
    return { error: 'Code must be 2-10 uppercase letters, numbers, or underscores.' }
  }
  if (!name) return { error: 'Name is required.' }
  if (input.gender !== 'male' && input.gender !== 'female') {
    return { error: 'Gender must be male or female.' }
  }
  
  const { error } = await db.from('therapists').insert({
    code,
    name,
    gender: input.gender,
    active: true,
  })
  
  if (error) {
    if (error.code === '23505') return { error: 'A therapist with this code already exists.' }
    return { error: error.message }
  }
  
  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}

/** Update a therapist's name. */
export async function updateTherapistName(code: string, name: string): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  
  const trimmed = name.trim()
  if (!trimmed) return { error: 'Name is required.' }
  
  const { error } = await db.from('therapists').update({ name: trimmed, updated_at: new Date().toISOString() }).eq('code', code)
  if (error) return { error: error.message }
  
  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}

/** Toggle a therapist's active status. */
export async function toggleTherapistActive(code: string, active: boolean): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  
  const { error } = await db.from('therapists').update({ active, updated_at: new Date().toISOString() }).eq('code', code)
  if (error) return { error: error.message }
  
  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}

/** Create a new Vaidya. Code is immutable after creation. */
export async function createVaidya(input: {
  code: string
  name: string
  publicFacing: boolean
}): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  
  const code = input.code.trim().toUpperCase()
  const name = input.name.trim()
  
  if (!code || !/^[A-Z0-9_]{2,10}$/.test(code)) {
    return { error: 'Code must be 2-10 uppercase letters, numbers, or underscores.' }
  }
  if (!name) return { error: 'Name is required.' }
  
  const { error } = await db.from('vaidyas').insert({
    code,
    name,
    public_facing: input.publicFacing,
    active: true,
  })
  
  if (error) {
    if (error.code === '23505') return { error: 'A Vaidya with this code already exists.' }
    return { error: error.message }
  }
  
  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}

/** Update a Vaidya's name. */
export async function updateVaidyaName(code: string, name: string): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  
  const trimmed = name.trim()
  if (!trimmed) return { error: 'Name is required.' }
  
  const { error } = await db.from('vaidyas').update({ name: trimmed, updated_at: new Date().toISOString() }).eq('code', code)
  if (error) return { error: error.message }
  
  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}

/** Toggle a Vaidya's active status. */
export async function toggleVaidyaActive(code: string, active: boolean): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  
  const { error } = await db.from('vaidyas').update({ active, updated_at: new Date().toISOString() }).eq('code', code)
  if (error) return { error: error.message }
  
  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}

/** Toggle a Vaidya's public_facing flag. */
export async function toggleVaidyaPublicFacing(code: string, publicFacing: boolean): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  
  const { error } = await db.from('vaidyas').update({ public_facing: publicFacing, updated_at: new Date().toISOString() }).eq('code', code)
  if (error) return { error: error.message }
  
  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}

const LIVE_STATUSES = ['pending', 'scheduled', 'awaiting_payment', 'confirmed', 'checked_in', 'in_progress']

/**
 * Remove a therapist or Vaidya from the roster for good. Refused while they
 * still have bookings to come (move those to someone else first). Past visits
 * keep the name they were seen by, so history is unchanged. Their leave and
 * blocked times go with them.
 */
export async function deleteStaffMember(kind: 'therapist' | 'vaidya', code: string): Promise<Ok | Err> {
  const { db } = await requireStaff(['admin', 'front_desk'])
  if (kind === 'vaidya' && code === 'VAIDYA') {
    return { error: 'This is the main Vaidya: consultations without a chosen Vaidya are booked against them, so they cannot be deleted. Rename or deactivate instead.' }
  }

  const { count, error: countError } = await db
    .from('appointments')
    .select('id', { count: 'exact', head: true })
    .eq('assigned_therapist_code', code)
    .in('status', LIVE_STATUSES)
    .gte('appointment_date_time', new Date(Date.now() - 12 * 3600_000).toISOString())
  if (countError) return { error: countError.message }
  if ((count ?? 0) > 0) {
    return { error: `${code} still has ${count} upcoming booking${count === 1 ? '' : 's'}. Move ${count === 1 ? 'it' : 'them'} to another ${kind === 'vaidya' ? 'Vaidya' : 'therapist'} first, or deactivate instead.` }
  }

  await db.from('schedule_blocks').delete().eq('therapist_code', code)
  const { error } = await db.from(kind === 'vaidya' ? 'vaidyas' : 'therapists').delete().eq('code', code)
  if (error) return { error: error.message }

  revalidatePath('/console/roster')
  revalidatePath('/console/schedule')
  revalidatePath('/console')
  return { ok: true }
}
