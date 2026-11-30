// Roles for the staff portals. No server code here, so client components can use it too.

export type StaffRole = 'admin' | 'doctor' | 'front_desk' | 'front_desk_doctor'

/**
 * The combined front-desk-and-doctor account does both jobs, so it passes
 * wherever front desk or doctor is allowed (never where only admin is).
 */
export function roleAllowed(role: StaffRole, allowed: StaffRole[]): boolean {
  if (allowed.includes(role)) return true
  return role === 'front_desk_doctor' && (allowed.includes('front_desk') || allowed.includes('doctor'))
}

/** Roles that may read clinical records (case sheets, prescriptions). */
export function isClinical(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'doctor' || role === 'front_desk_doctor'
}

/** Roles that see patients' contact details (a doctor-only account does not: PDPA). */
export function seesContacts(role: string | null | undefined): boolean {
  return role !== 'doctor'
}

/** The role value that means "front desk and doctor in one login". */
export const COMBINED_ROLE: StaffRole = 'front_desk_doctor'

/** What a server action returns when an admin password is needed first. */
export const ADMIN_REQUIRED = 'admin_required'
