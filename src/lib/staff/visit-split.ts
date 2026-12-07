import type { PatientVisit } from '@/lib/staff/patients'

const TZ = 'Asia/Kuala_Lumpur'
const UPCOMING = ['pending', 'scheduled', 'awaiting_payment', 'confirmed', 'checked_in', 'in_progress']
const PAST = ['scheduled', 'confirmed', 'checked_in', 'in_progress', 'completed', 'no_show']

export interface VisitRow {
  id: string
  date: string
  day: string
  time: string
  therapy: string
  status: PatientVisit['status']
  therapistName: string | null
}

export function visitRow(v: PatientVisit): VisitRow {
  const d = v.whenISO ? new Date(v.whenISO) : null
  return {
    id: v.id,
    date: d ? d.toLocaleDateString('en-MY', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }) : '—',
    day: d ? d.toLocaleDateString('en-MY', { timeZone: TZ, weekday: 'long' }) : '—',
    time: d ? d.toLocaleTimeString('en-MY', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : '—',
    therapy: v.bookingKind === 'consultation' ? 'Consultation' : v.treatmentName ?? 'Treatment',
    status: v.status,
    therapistName: v.therapistName,
  }
}

/**
 * Splits a patient's bookings into what is still to come (soonest first) and
 * what has happened (newest first). A visit that was finished early counts as
 * past; cancelled and moved bookings are left out of both.
 */
export function splitVisits(visits: PatientVisit[], nowISO: string): { upcoming: PatientVisit[]; past: PatientVisit[] } {
  const upcoming = visits
    .filter((v) => UPCOMING.includes(v.status) && v.status !== 'completed' && (v.whenISO ?? '') > nowISO)
    .sort((a, b) => (a.whenISO ?? '').localeCompare(b.whenISO ?? ''))
  const ids = new Set(upcoming.map((v) => v.id))
  const past = visits
    .filter((v) => !ids.has(v.id) && PAST.includes(v.status) && (v.status === 'completed' || (v.whenISO ?? '') <= nowISO))
    .sort((a, b) => (b.whenISO ?? '').localeCompare(a.whenISO ?? ''))
  return { upcoming, past }
}

/**
 * A visit that has already happened: finished, missed, or dated before today
 * (Malaysia time). Its page shows only what was done, not booking details.
 */
export function isPastVisit(a: { status: PatientVisit['status']; appointmentDatetime: string | null }, todayKey: string): boolean {
  if (a.status === 'completed' || a.status === 'no_show') return true
  if (['pending', 'cancelled', 'rescheduled', 'awaiting_payment'].includes(a.status) || !a.appointmentDatetime) return false
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(a.appointmentDatetime))
  return day < todayKey
}
