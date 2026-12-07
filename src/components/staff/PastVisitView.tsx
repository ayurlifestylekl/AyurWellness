import Link from 'next/link'
import StatusBadge from '@/components/staff/StatusBadge'
import ClinicalNotes from '@/components/staff/ClinicalNotes'
import BillsList from '@/components/staff/BillsList'
import CaseSheetList from '@/components/staff/CaseSheetList'
import type { DoctorPatientView } from '@/types/booking'
import type { PatientRecord } from '@/lib/staff/patients'
import type { CaseSheet } from '@/lib/staff/patient-files'
import type { Bill } from '@/lib/counter/queries'
import { mytDayKey } from '@/lib/datetime'

const TZ = 'Asia/Kuala_Lumpur'

/**
 * A visit that has already happened, opened from the patient's profile: the
 * date, therapy and therapist, the clinical notes, the bill issued for it and
 * that day's case sheets. Guest and health details live on the profile.
 * `actions` (correct or delete the booking) is folded away at the bottom.
 */
export default function PastVisitView({
  a,
  record,
  base,
  bills,
  caseSheets,
  showNotes,
  actions,
}: {
  a: DoctorPatientView
  record: PatientRecord | null
  base: '/console' | '/doctor'
  bills: Bill[]
  /** Clinical staff only; omit to hide. */
  caseSheets?: CaseSheet[]
  showNotes: boolean
  actions?: React.ReactNode
}) {
  const when = a.appointmentDatetime ? new Date(a.appointmentDatetime) : null
  const visitDay = when ? mytDayKey(when) : null
  // The bill for this visit: linked to the booking, or (older bills) the patient's bill from that day.
  const visitBills = bills.filter((b) => b.appointmentId === a.id || (!b.appointmentId && visitDay && mytDayKey(b.paidAt ?? b.createdAt) === visitDay))
  const daySheets = caseSheets?.filter((s) => s.sheetDate === visitDay)
  const name = record?.fullName ?? a.patientName ?? 'Patient'
  const therapy = a.bookingKind === 'consultation' ? 'Consultation' : a.treatmentName ?? 'Treatment'

  return (
    <div className="max-w-3xl">
      <Link
        href={record ? `${base}/patients/${record.id}` : `${base}/patients/${a.id}`}
        className="font-heading text-[11px] font-semibold uppercase tracking-[0.12em] text-dark/50 hover:text-primary"
      >
        ← {name}
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-[22px] font-extrabold text-primary">{therapy}</h1>
        <StatusBadge status={a.status} />
        <span className="rounded-full border border-dark/15 px-2 py-0.5 font-heading text-[10px] uppercase tracking-[0.12em] text-dark/50">Past visit</span>
      </div>

      <div className="mt-6 space-y-5">
        <section className="rounded-xl border border-accent/30 bg-white p-5">
          <dl className="grid gap-x-6 gap-y-2 font-body text-[13.5px] sm:grid-cols-2">
            <Item label="Patient" value={name} />
            <Item label="Date" value={when ? when.toLocaleDateString('en-MY', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—'} />
            <Item label="Time" value={when ? when.toLocaleTimeString('en-MY', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : '—'} />
            <Item label="Therapy" value={therapy} />
            <Item label="Therapist" value={a.assignedTherapistName} />
            {a.room && <Item label="Room" value={a.room} />}
          </dl>
        </section>

        {showNotes && <ClinicalNotes id={a.id} initial={a.clinicalNotes} />}

        <BillsList bills={visitBills} title="Bill for this visit" base={base} />

        {daySheets && record && (
          <div>
            <CaseSheetList patientId={record.id} sheets={daySheets} />
            {caseSheets && caseSheets.length > daySheets.length && (
              <p className="mt-1.5 font-body text-[12px] text-dark/50">
                Showing the case sheets written on this day. <Link href={`${base}/patients/${record.id}`} className="text-accent underline">All case sheets</Link> are on the profile.
              </p>
            )}
          </div>
        )}

        {actions && (
          <details className="rounded-xl border border-dark/10 bg-white">
            <summary className="cursor-pointer select-none px-5 py-3 font-heading text-[11px] font-bold uppercase tracking-[0.14em] text-dark/50">
              Booking actions (correct or delete)
            </summary>
            <div className="px-3 pb-3">{actions}</div>
          </details>
        )}
      </div>
    </div>
  )
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex gap-3">
      <dt className="w-20 flex-none text-dark/45">{label}</dt>
      <dd className="font-medium text-dark/85">{value || '—'}</dd>
    </div>
  )
}
