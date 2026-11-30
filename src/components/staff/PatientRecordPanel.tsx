import Link from 'next/link'
import { BookUser, UserPlus } from 'lucide-react'
import type { PatientRecord } from '@/lib/staff/patients'
import type { CaseSheet } from '@/lib/staff/patient-files'
import type { Bill } from '@/lib/counter/queries'
import { formatPatientNo } from '@/lib/staff/patient-id'
import CaseSheetList from '@/components/staff/CaseSheetList'
import BillsList from '@/components/staff/BillsList'
import StartBillButton from '@/components/staff/StartBillButton'

/**
 * The patient behind a booking: their saved profile (name and Patient ID, as
 * on every receipt), their case sheets (new or follow-up) and their bills.
 * Shown on the consultation / appointment page, so the doctor and the front
 * desk can write a case sheet, add a prescription or bill a medicine from here
 * without leaving the visit.
 */
export default function PatientRecordPanel({
  record,
  appointmentId,
  base,
  caseSheets,
  bills,
}: {
  record: PatientRecord | null
  appointmentId: string
  base: '/console' | '/doctor'
  /** Doctors and admin only (clinical); omit to hide. */
  caseSheets?: CaseSheet[]
  bills: Bill[]
}) {
  if (!record) {
    return (
      <section className="rounded-xl border border-amber-300 bg-amber-50 p-5">
        <h3 className="flex items-center gap-2 font-heading text-[12px] font-bold uppercase tracking-[0.16em] text-amber-800">
          <UserPlus className="h-4 w-4" /> No patient record yet
        </h3>
        <p className="mt-2 font-body text-[13px] text-amber-900/80">
          This person has only booked so far. Save their details to give them a Patient ID: then case sheets, prescriptions and bills attach to one profile with their full name.
        </p>
        <Link href={`${base}/patients/new?from=${appointmentId}`} className="mt-3 inline-flex h-10 items-center rounded-lg bg-accent px-4 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-white hover:bg-accent/90">
          Save patient details
        </Link>
      </section>
    )
  }
  const patientNo = formatPatientNo(record.patientNo)
  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-accent/30 bg-white p-5">
        <h3 className="mb-2 flex items-center gap-2 font-heading text-[12px] font-bold uppercase tracking-[0.16em] text-accent">
          <BookUser className="h-4 w-4" /> Patient record
        </h3>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-heading text-[17px] font-extrabold text-primary">{record.fullName}</p>
            {patientNo && <p className="font-body text-[12.5px] text-dark/55">Patient ID {patientNo}</p>}
          </div>
          <Link href={`${base}/patients/${record.id}`} className="inline-flex h-10 items-center rounded-lg border border-accent/30 px-4 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary hover:bg-cream/60">
            Open profile
          </Link>
        </div>
      </section>
      {caseSheets && <CaseSheetList patientId={record.id} sheets={caseSheets} />}
      <BillsList bills={bills} base={base} action={<StartBillButton patientId={record.id} appointmentId={appointmentId} label="Bill this patient" />} />
    </div>
  )
}
