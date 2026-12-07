import Link from 'next/link'
import StatusBadge from '@/components/staff/StatusBadge'
import DownloadPdfButton from '@/components/staff/DownloadPdfButton'
import type { PatientVisit } from '@/lib/staff/patients'
import { splitVisits, visitRow } from '@/lib/staff/visit-split'

/**
 * A patient's bookings in two folding boxes: what is still to come (with a
 * printable chart for the customer) and past visits. Each row opens the visit.
 */
export default function PatientVisitTables({
  visits,
  linkBase,
  patientName,
  pdfHref,
  showClinical = false,
}: {
  visits: PatientVisit[]
  linkBase: string
  patientName: string
  /** Where the "Upcoming Appointment Chart" PDF is made; omit to hide the button. */
  pdfHref?: string
  showClinical?: boolean
}) {
  const { upcoming, past } = splitVisits(visits, new Date().toISOString())
  const safeName = patientName.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'Patient'

  return (
    <div className="space-y-4">
      <Box title="Upcoming appointments" count={upcoming.length} open>
        {upcoming.length > 0 && pdfHref && (
          <div className="mb-3 flex justify-end">
            <DownloadPdfButton href={pdfHref} fileName={`Upcoming-Appointments-${safeName}.pdf`} />
          </div>
        )}
        <VisitTable visits={upcoming} linkBase={linkBase} empty="No upcoming appointments." />
      </Box>
      <Box title="Past visits" count={past.length} open={upcoming.length === 0}>
        <VisitTable visits={past} linkBase={linkBase} empty="No past visits yet." showClinical={showClinical} showStatus />
      </Box>
    </div>
  )
}

function Box({ title, count, open, children }: { title: string; count: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-accent/30 bg-white" open={open}>
      <summary className="flex cursor-pointer select-none items-center justify-between px-5 py-3.5">
        <span className="font-heading text-[12px] font-bold uppercase tracking-[0.16em] text-accent">
          {title} <span className="ml-1 rounded-full bg-cream px-2 py-0.5 text-[11px] text-primary">{count}</span>
        </span>
        <span className="font-heading text-[11px] text-dark/40 transition group-open:rotate-180">▾</span>
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  )
}

function VisitTable({
  visits,
  linkBase,
  empty,
  showClinical = false,
  showStatus = false,
}: {
  visits: PatientVisit[]
  linkBase: string
  empty: string
  showClinical?: boolean
  showStatus?: boolean
}) {
  if (visits.length === 0) return <p className="font-body text-[13px] text-dark/55">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse font-body text-[13px]">
        <thead>
          <tr className="border-b border-accent/20 text-left font-heading text-[10.5px] uppercase tracking-[0.12em] text-dark/50">
            <th className="py-2 pr-3 font-semibold">Date</th>
            <th className="py-2 pr-3 font-semibold">Day</th>
            <th className="py-2 pr-3 font-semibold">Time</th>
            <th className="py-2 pr-3 font-semibold">Type of therapy</th>
            <th className="py-2 font-semibold" aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {visits.map((v) => {
            const r = visitRow(v)
            const note = showClinical ? v.clinicalNotes || v.consultationOutcome : null
            return (
              <tr key={v.id} className="border-b border-accent/10 align-top last:border-0">
                <td className="whitespace-nowrap py-2.5 pr-3 font-semibold text-primary">{r.date}</td>
                <td className="whitespace-nowrap py-2.5 pr-3 text-dark/75">{r.day}</td>
                <td className="whitespace-nowrap py-2.5 pr-3 text-dark/75">{r.time}</td>
                <td className="py-2.5 pr-3 text-dark/85">
                  {r.therapy}
                  {r.therapistName && <span className="text-dark/50"> · {r.therapistName}</span>}
                  {showStatus && v.status !== 'completed' && <span className="ml-2 inline-block align-middle"><StatusBadge status={v.status} /></span>}
                  {note && <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-[12px] text-dark/55">{note}</p>}
                </td>
                <td className="whitespace-nowrap py-2.5 text-right">
                  <Link href={`${linkBase}/${v.id}`} className="font-heading text-[10.5px] font-bold uppercase tracking-[0.1em] text-accent hover:text-primary">
                    Open →
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
