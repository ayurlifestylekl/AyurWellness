import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireStaff } from '@/lib/staff/guard'
import { getAppointmentDetail, getGroupAppointments, getRefundsForAppointment } from '@/lib/staff/appointments'
import { therapistsForGender } from '@/lib/staff/therapists'
import StatusBadge from '@/components/staff/StatusBadge'
import PatientHealthPanel from '@/components/staff/PatientHealthPanel'
import ClinicalNotes from '@/components/staff/ClinicalNotes'
import UnlockTreatment from '@/components/staff/UnlockTreatment'
import AppointmentActions from '@/components/staff/AppointmentActions'
import GroupApprovalActions from '@/components/staff/GroupApprovalActions'
import MarkContactedButton from '@/components/staff/MarkContactedButton'
import RefundRequestPanel from '@/components/staff/RefundRequestPanel'
import PatientVisitHistory from '@/components/staff/PatientVisitHistory'
import PastVisitView from '@/components/staff/PastVisitView'
import { isPastVisit } from '@/lib/staff/visit-split'
import { mytDayKey } from '@/lib/datetime'
import VisitRemarks from '@/components/staff/VisitRemarks'
import { listCaseSheets, listVisitRemarks } from '@/lib/staff/patient-files'
import { findPatientRecordFor, getPatientVisits } from '@/lib/staff/patients'
import { listBillsFor } from '@/lib/counter/queries'
import PatientRecordPanel from '@/components/staff/PatientRecordPanel'
import CompleteConsultationButton from '@/components/staff/CompleteConsultationButton'
import { canClearConsultation } from '@/lib/booking/consultation-rules'
import { reconcilePendingRefundsSafe, bookingRefundDependencies } from '@/lib/payments/refund'

export const dynamic = 'force-dynamic'

function fmt(dt: string | null) {
  return dt ? new Date(dt).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'full', timeStyle: 'short' }) : '—'
}

export default async function DoctorPatientPage({ params }: { params: { id: string } }) {
  const { db, role } = await requireStaff(['admin', 'doctor'])
  const [a, therapists] = await Promise.all([getAppointmentDetail(db, params.id), therapistsForGender(null)])
  if (!a) notFound()

  const groupMembers = a.groupId ? await getGroupAppointments(db, a.groupId) : []
  const isGroup = groupMembers.length > 1
  // Resolve any refund HitPay reported as still 'pending' before rendering,
  // so staff see current status without waiting for the reconciliation cron.
  await reconcilePendingRefundsSafe(bookingRefundDependencies())
  const refunds = await getRefundsForAppointment(db, a.id)
  const visits = await getPatientVisits(db, a)
  // The saved profile behind this booking: its name, case sheets and bills.
  const record = await findPatientRecordFor(db, a)
  const [caseSheets, bills] = await Promise.all([
    record ? listCaseSheets(db, record.id) : Promise.resolve([]),
    listBillsFor(db, { patientId: record?.id ?? null, appointmentIds: [a.id] }),
  ])
  const isConsultation = a.bookingKind === 'consultation'
  const canComplete = isConsultation && ['scheduled', 'confirmed', 'checked_in', 'in_progress'].includes(a.status)
  const canShowClearance = a.treatmentUnlocked || canClearConsultation({
    bookingKind: a.bookingKind,
    status: a.status,
    appointmentISO: a.appointmentDatetime,
    nowMs: Date.now(),
  })

  // Doctors see name/gender/health only — never contact details.
  const hideContact = role === 'doctor'
  const subline = [a.treatmentName, fmt(a.appointmentDatetime), hideContact ? null : a.patientPhone]
    .filter(Boolean)
    .join(' · ')

  const actions = isGroup ? (
      <GroupApprovalActions
        groupId={a.groupId as string}
        therapists={therapists}
        members={groupMembers.map((m) => ({
          id: m.id,
          patientName: m.patientName,
          patientGender: m.patientGender,
          age: m.guestAge,
          treatmentName: m.treatmentName,
          requestedAt: m.requestedDatetime,
          appointmentAt: m.appointmentDatetime,
          genderRequirement: m.genderRequirement,
          status: m.status,
          assignedTherapistName: m.assignedTherapistName,
          assignedTherapistCode: m.assignedTherapistCode,
        }))}
        backHref={record ? `/doctor/patients/${record.id}` : '/doctor'}
        canDelete={role === 'admin'}
      />
    ) : (
      <AppointmentActions
        id={a.id}
        status={a.status}
        bookingKind={a.bookingKind}
        therapists={therapists}
        genderRequirement={a.genderRequirement}
        requestedAt={a.requestedDatetime}
        requestedAtAlt={a.requestedDatetimeAlt}
        backHref={record ? `/doctor/patients/${record.id}` : '/doctor'}
        canDelete={role === 'admin'}
        assignedTherapistCode={a.assignedTherapistCode}
        assignedTherapistName={a.assignedTherapistName}
      />
    )

  // A visit that already happened shows only what was done (notes, bill, case sheets).
  if (isPastVisit(a, mytDayKey(new Date()))) {
    return (
      <PastVisitView a={a} record={record} base="/doctor" bills={bills} caseSheets={caseSheets} showNotes={true} actions={actions} />
    )
  }

  return (
    <div>
      <Link href="/doctor" className="font-heading text-[11px] font-semibold uppercase tracking-[0.12em] text-dark/50 hover:text-primary">
        ← Doctor dashboard
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-[22px] font-extrabold text-primary">{a.patientName ?? 'Patient'}</h1>
        <StatusBadge status={a.status} />
        <span className="rounded-full border border-dark/15 px-2 py-0.5 font-heading text-[10px] uppercase tracking-[0.12em] text-dark/50">{a.bookingKind}</span>
      </div>
      <p className="mt-1 font-body text-[13.5px] text-dark/60">{subline}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <PatientRecordPanel record={record} appointmentId={a.id} base="/doctor" caseSheets={caseSheets} bills={bills} />
          <PatientHealthPanel p={a} hideContact={hideContact} />
          <PatientVisitHistory visits={visits} currentId={a.id} patientName={a.patientName} linkBase="/doctor" showClinical />
          <VisitRemarks appointmentId={a.id} remarks={await listVisitRemarks(db, [a.id])} />
        </div>
        <div className="space-y-4">
          {['pending', 'scheduled'].includes(a.status) && (
            <MarkContactedButton id={a.id} contactedAt={a.contactedAt} />
          )}
          {actions}
          {refunds.length > 0 && <RefundRequestPanel refunds={refunds} canApprove={role !== 'doctor'} />}
          {canComplete && <CompleteConsultationButton id={a.id} />}
          {/* A consultation is recorded on the case sheet; clearing for treatment is kept, folded away. */}
          {isConsultation && (
            <details className="rounded-xl border border-accent/30 bg-white" open={a.treatmentUnlocked}>
              <summary className="cursor-pointer select-none px-5 py-3 font-heading text-[12px] font-bold uppercase tracking-[0.16em] text-accent">
                Clear for treatment (optional)
              </summary>
              <div className="px-1 pb-1">
                {canShowClearance ? (
                  <UnlockTreatment consultationId={a.id} treatmentId={a.treatmentId} unlocked={a.treatmentUnlocked} outcome={a.consultationOutcome ?? null} />
                ) : (
                  <p className="px-4 pb-4 font-body text-[13px] text-dark/60">
                    Clearance becomes available after this consultation is attended and its appointment time has arrived.
                  </p>
                )}
              </div>
            </details>
          )}
          {!isConsultation && <ClinicalNotes id={a.id} initial={a.clinicalNotes} />}
        </div>
      </div>
    </div>
  )
}
