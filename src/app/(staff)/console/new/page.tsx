import Link from 'next/link'
import { requireStaff } from '@/lib/staff/guard'
import { getTreatmentsFlat } from '@/lib/storefront/treatments'
import { therapistsForGender } from '@/lib/staff/therapists'
import StaffNewBooking from '@/components/staff/StaffNewBooking'
import { getAppointmentDetail, getDaySchedule } from '@/lib/staff/appointments'
import { mytDayKey } from '@/lib/datetime'
import ScheduleGrid from '@/components/staff/ScheduleGrid'
import { getPatientRecord } from '@/lib/staff/patients'
import { toServiceOptions } from '@/lib/staff/services'

export const dynamic = 'force-dynamic'

export default async function NewBookingPage({ searchParams }: { searchParams: { client?: string; patient?: string; date?: string } }) {
  const { db } = await requireStaff(['admin', 'front_desk', 'doctor'])
  const date = searchParams.date && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date) ? searchParams.date : mytDayKey(new Date())
  const [treatments, therapists, from, record, day] = await Promise.all([
    getTreatmentsFlat(db),
    therapistsForGender(null),
    // "New booking" from a patient's page pre-fills their details — from their
    // latest booking (?client=) or their saved record (?patient=).
    searchParams.client ? getAppointmentDetail(db, searchParams.client) : Promise.resolve(null),
    searchParams.patient ? getPatientRecord(db, searchParams.patient) : Promise.resolve(null),
    getDaySchedule(db, date),
  ])
  const initialClient = record
    ? { name: record.fullName, phone: record.phone, email: record.email ?? '', gender: record.gender }
    : from
      ? { name: from.patientName ?? '', phone: from.patientPhone ?? '', email: from.patientEmail ?? '', gender: from.patientGender ?? null }
      : null
  const options = toServiceOptions(treatments)

  return (
    <div>
      <Link href="/console" className="font-heading text-[11px] font-semibold uppercase tracking-[0.12em] text-dark/50 hover:text-primary">
        ← Console
      </Link>
      <h1 className="mt-3 font-heading text-[22px] font-extrabold text-primary">New booking</h1>
      <p className="mb-5 font-body text-[13px] text-dark/55">Log a walk-in or phone booking on the customer&apos;s behalf. The schedule is beside the form, so you can check who is free first. To book straight into a free slot, use the Schedule page.</p>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]">
        <StaffNewBooking treatments={options} therapists={therapists} initialClient={initialClient} gridDate={date} />
        <div className="min-w-0">
          <p className="mb-2 font-heading text-[11px] font-bold uppercase tracking-[0.14em] text-dark/55">Live schedule — see who is free before you pick a time</p>
          <ScheduleGrid
            basePath="/console/new"
            detailBase="/console"
            date={date}
            therapists={therapists}
            appts={day.appts}
            unassigned={day.unassigned}
            blocks={day.blocks}
          />
        </div>
      </div>
    </div>
  )
}
