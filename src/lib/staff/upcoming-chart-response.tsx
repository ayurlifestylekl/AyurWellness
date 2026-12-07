import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import type { ServiceDb } from '@/lib/staff/guard'
import { getAppointmentDetail } from '@/lib/staff/appointments'
import { findPatientRecordFor, getPatientRecord, getPatientVisits } from '@/lib/staff/patients'
import { splitVisits, visitRow } from '@/lib/staff/visit-split'
import UpcomingChartDocument from '@/lib/staff/UpcomingChartDocument'

/** The patient's upcoming appointments as a PDF to give the customer. `id` is a booking or saved-patient id, as on the profile page. */
export async function upcomingChartResponse(db: ServiceDb, id: string) {
  const booking = await getAppointmentDetail(db, id)
  const record = booking ? await findPatientRecordFor(db, booking) : await getPatientRecord(db, id)
  if (!booking && !record) return NextResponse.json({ error: 'Patient not found.' }, { status: 404 })
  const who = booking ?? { patientPhone: record!.phone, customerId: null, patientName: record!.fullName }
  const name = record?.fullName ?? booking?.patientName ?? 'Patient'
  const { upcoming } = splitVisits(await getPatientVisits(db, who), new Date().toISOString())

  const logo = join(process.cwd(), 'public', 'awc-icon.png')
  const printedOn = new Date().toLocaleDateString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'long' })
  let buf: Buffer
  try {
    buf = await renderToBuffer(<UpcomingChartDocument patientName={name} rows={upcoming.map(visitRow)} logoPath={existsSync(logo) ? logo : null} printedOn={printedOn} />)
  } catch (e) {
    console.error('[upcoming chart pdf] render failed:', e)
    return NextResponse.json({ error: 'The PDF could not be made. Please try again.' }, { status: 500 })
  }
  const file = name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'Patient'
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Upcoming-Appointments-${file}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
