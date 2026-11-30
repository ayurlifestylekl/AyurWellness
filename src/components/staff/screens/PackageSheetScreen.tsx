import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ServiceDb } from '@/lib/staff/guard'
import type { StaffBase } from '@/lib/staff/use-staff-base'
import { getPackageSheet } from '@/lib/counter/package-sheet'
import { rm } from '@/lib/counter/rules'
import { BILL_ISSUER } from '@/lib/counter/issuer'
import PrintButton from '@/components/staff/PrintButton'

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric' }) : '')

/**
 * The package visit sign-off sheet: customer and package details, then one row
 * per visit (Visit 01, 02 …) with the date and a box for the customer to sign.
 * Visits already used show their date; the rest are left blank to fill in by hand.
 */
export default async function PackageSheetScreen({ db, id, base }: { db: ServiceDb; id: string; base: StaffBase }) {
  const p = await getPackageSheet(db, id)
  if (!p) notFound()
  const rows = Array.from({ length: p.sessionCount }, (_, i) => p.visits[i] ?? null)

  return (
    <div className="mx-auto max-w-[820px]">
      <style>{`@media print { body * { visibility: hidden !important; } .sheet, .sheet * { visibility: visible !important; } .sheet { position: absolute; inset: 0 auto auto 0; width: 100%; border: 0 !important; } @page { size: A4; margin: 14mm; } }`}</style>
      <div className="mb-4 flex items-center justify-between">
        <Link href={`${base}/checkout`} className="font-heading text-[11px] font-semibold uppercase tracking-[0.12em] text-dark/50 hover:text-primary">← Checkout</Link>
        <PrintButton />
      </div>
      <article className="sheet rounded-2xl border border-accent/20 bg-white p-8">
        <p className="font-heading text-[10px] font-bold uppercase tracking-[0.18em] text-accent">{BILL_ISSUER.tradingName}</p>
        <h1 className="font-heading text-[22px] font-extrabold text-primary">Package visit sign-off sheet</h1>
        <dl className="mt-4 grid gap-x-8 gap-y-1 font-body text-[13px] sm:grid-cols-2">
          <Row k="Customer" v={p.ownerName} strong />
          <Row k="Phone" v={p.ownerPhone} />
          <Row k="Package" v={p.name} strong />
          <Row k="Price" v={rm(p.priceRm)} />
          <Row k="Bought" v={day(p.purchasedAt)} />
          <Row k="Valid until" v={day(p.expiresAt)} />
          <Row k="Visits" v={`${p.sessionsUsed} of ${p.sessionCount} used`} />
        </dl>

        <table className="mt-6 w-full border-collapse font-body text-[13px]">
          <thead>
            <tr className="bg-primary text-left text-white">
              <th className="w-28 px-3 py-1.5 font-semibold">Visit</th>
              <th className="w-40 px-3 py-1.5 font-semibold">Date</th>
              <th className="px-3 py-1.5 font-semibold">Customer signature</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="h-14 border-b border-dark/20 align-middle">
                <td className="px-3 font-semibold">Visit {String(i + 1).padStart(2, '0')}</td>
                <td className="border-x border-dark/20 px-3">{r ? day(r.redeemedAt) : ''}</td>
                <td className="px-3 text-dark/50">{r?.notes ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 font-body text-[11.5px] text-dark/50">The customer signs at each visit to confirm the session was received.</p>
      </article>
    </div>
  )
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 text-dark/55">{k}</dt>
      <dd className={strong ? 'font-semibold' : ''}>{v}</dd>
    </div>
  )
}
