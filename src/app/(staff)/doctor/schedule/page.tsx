import Link from 'next/link'
import { requireStaff } from '@/lib/staff/guard'
import { getDaySchedule, getConsultationsToClear } from '@/lib/staff/appointments'
import { therapistsForGender, getAllVaidyas } from '@/lib/staff/therapists'
import { getWaitingBoard } from '@/lib/staff/waiting'
import { mytDayKey } from '@/lib/datetime'
import ScheduleGrid from '@/components/staff/ScheduleGrid'
import AutoRefresh from '@/components/staff/AutoRefresh'
import CallGuestButton from '@/components/staff/CallGuestButton'
import { queueLabel } from '@/lib/staff/queue'
import { getTreatmentsFlat } from '@/lib/storefront/treatments'
import { toServiceOptions } from '@/lib/staff/services'

export const dynamic = 'force-dynamic'

const mins = (iso: string | null, now: number) => (iso ? Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000)) : null)

/**
 * One schedule for the doctor: the same day-by-therapist grid the front desk
 * uses (book, move and block from it), with the waiting patients and the
 * consultations still to be cleared above it.
 */
export default async function DoctorSchedulePage({ searchParams }: { searchParams: { date?: string } }) {
  const { db, role } = await requireStaff(['admin', 'doctor'])
  const now = Date.now()
  const today = mytDayKey(new Date(now))
  const date = searchParams.date && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date) ? searchParams.date : today
  const [day, therapists, vaidyas, treatments, board, toClear] = await Promise.all([
    getDaySchedule(db, date),
    therapistsForGender(null),
    getAllVaidyas(),
    getTreatmentsFlat(db),
    getWaitingBoard(db, today, now),
    getConsultationsToClear(db),
  ])
  // The doctor calls consultation patients; treatment patients are called by their therapist.
  const next = board.waiting.find((g) => g.bookingKind === 'consultation')

  return (
    <div>
      <AutoRefresh />
      <h1 className="font-heading text-[22px] font-extrabold text-primary">Schedule</h1>
      <p className="mb-4 font-body text-[13px] text-dark/55">
        The day by therapist, the same as the front desk sees it. Tap an appointment to open the patient, a free slot to book it, or a block to edit it.
      </p>

      <div className="mb-5 grid gap-3 lg:grid-cols-2">
        <section className="rounded-2xl border border-accent/20 bg-white p-4">
          <h2 className="font-heading text-[12px] font-bold uppercase tracking-[0.14em] text-dark/60">
            Waiting room <span className="ml-1 rounded-full bg-cream px-2 py-0.5 text-primary">{board.waiting.length}</span>
          </h2>
          {board.waiting.length === 0 ? (
            <p className="mt-2 font-body text-[13px] italic text-dark/45">No one is waiting.</p>
          ) : (
            <>
              <ul className="mt-2 space-y-1.5">
                {board.waiting.map((g) => (
                  <li key={g.id} className="flex items-baseline justify-between gap-2 font-body text-[13.5px]">
                    <Link href={`/doctor/${g.id}`} className="font-semibold text-primary hover:underline"><span className="mr-1.5 tabular-nums text-dark/50">{queueLabel(g.queueNo)}</span>{g.patientName}</Link>
                    <span className="text-dark/55">{g.bookingKind === 'consultation' ? 'Consultation' : g.treatmentName ?? 'Treatment'} · {mins(g.checkedInAt, now) ?? 0} min</span>
                  </li>
                ))}
              </ul>
              {next && (
                <div className="mt-3">
                  <p className="mb-1 font-body text-[12.5px] text-dark/60">Next consultation: <strong className="text-primary">{queueLabel(next.queueNo)} · {next.patientName}</strong></p>
                  {/* Same call as the waiting room: shows the number on the lobby screen and announces it. */}
                  <CallGuestButton id={next.id} room={next.room} calledAt={next.calledAt} callCount={next.callCount} />
                </div>
              )}
              <Link href="/doctor/waiting" className="mt-2 inline-block font-heading text-[10px] font-bold uppercase tracking-[0.12em] text-accent hover:text-primary">Open waiting room →</Link>
            </>
          )}
        </section>

        <section className={`rounded-2xl border p-4 ${toClear.length ? 'border-amber-300 bg-amber-50' : 'border-accent/20 bg-white'}`}>
          <h2 className="font-heading text-[12px] font-bold uppercase tracking-[0.14em] text-dark/60">
            Consultations to complete <span className="ml-1 rounded-full bg-cream px-2 py-0.5 text-primary">{toClear.length}</span>
          </h2>
          {toClear.length === 0 ? (
            <p className="mt-2 font-body text-[13px] italic text-dark/45">Nothing waiting.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {toClear.map((c) => (
                <li key={c.id} className="flex items-baseline justify-between gap-2 font-body text-[13.5px]">
                  <Link href={`/doctor/${c.id}`} className="font-semibold text-primary hover:underline">{c.patientName ?? '—'}</Link>
                  <span className="text-dark/55">Open →</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ScheduleGrid
        basePath="/doctor/schedule"
        detailBase="/doctor"
        date={date}
        therapists={therapists}
        vaidyas={vaidyas.filter((v) => v.active !== false)}
        appts={day.appts}
        unassigned={day.unassigned}
        blocks={day.blocks}
        services={toServiceOptions(treatments)}
        editable
        frontDeskTools={role !== 'doctor'}
      />
    </div>
  )
}
