import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ServiceDb } from '@/lib/staff/guard'
import type { StaffBase } from '@/lib/staff/use-staff-base'
import { getBill } from '@/lib/counter/queries'
import { packagesOnBill } from '@/lib/counter/package-sheet'
import { getPatientRecord } from '@/lib/staff/patients'
import { formatPatientNo } from '@/lib/staff/patient-id'
import BillReceipt from '@/components/staff/BillReceipt'
import PrintButton from '@/components/staff/PrintButton'
import DownloadPdfButton from '@/components/staff/DownloadPdfButton'
import { billNoText } from '@/lib/counter/rules'
import SignForClaim from '@/components/staff/SignForClaim'
import VoidBillButton from '@/components/staff/VoidBillButton'

/** A bill's receipt: shared by the front desk and doctor portals. */
export default async function ReceiptScreen({ db, id, base }: { db: ServiceDb; id: string; base: StaffBase }) {
  const bill = await getBill(db, id)
  if (!bill) notFound()
  const record = bill.patientId ? await getPatientRecord(db, bill.patientId) : null
  const packages = bill.status === 'paid' ? await packagesOnBill(db, bill.id, bill.items.map((i) => i.packagePurchaseId).filter((x): x is string => !!x)) : []

  return (
    <div className="mx-auto max-w-[820px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`${base}/checkout`} className="font-heading text-[11px] font-semibold uppercase tracking-[0.12em] text-dark/50 hover:text-primary">← Checkout</Link>
        <div className="flex flex-wrap gap-2">
          {bill.status === 'open' && (
            <Link href={`${base}/checkout/${bill.id}`} className="inline-flex h-10 items-center rounded-lg border border-accent/30 px-4 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary hover:bg-cream/60">
              Back to bill
            </Link>
          )}
          {bill.status === 'paid' && <SignForClaim billId={bill.id} customerName={bill.customerName} signed={!!bill.signature} />}
          <PrintButton />
          {bill.status !== 'void' && <DownloadPdfButton href={`${base}/checkout/${bill.id}/pdf`} fileName={`Receipt-${billNoText(bill.billNo)}.pdf`} />}
          {bill.status === 'paid' && <VoidBillButton billId={bill.id} billNo={billNoText(bill.billNo)} />}
        </div>
      </div>
      {bill.voided && (
        <div className="mb-4 rounded-xl border-2 border-red-400 bg-red-50 px-4 py-3 text-center font-body text-[13.5px] text-red-900">
          <p className="font-heading text-[18px] font-extrabold tracking-[0.2em] text-red-700">VOID</p>
          Voided {new Date(bill.voided.at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' })}
          {bill.voided.byName ? ` by ${bill.voided.byName}` : ''}. Reason: {bill.voided.reason || '—'}
        </div>
      )}
      <BillReceipt bill={bill} patientNo={formatPatientNo(record?.patientNo)} />
      {packages.map((p) => (
        <p key={p.id} className="mt-4 rounded-xl border border-accent/30 bg-cream/60 px-4 py-3 text-center font-body text-[13.5px] text-dark/75">
          {p.bought ? 'Package bought on this bill' : 'Package used on this bill'}: <strong>{p.name}</strong>.{' '}
          <Link href={`${base}/packages/${p.id}/sheet`} className="font-semibold text-accent underline">Print the visit sign-off sheet</Link>
        </p>
      ))}
      {record && (
        <p className="mt-3 text-center font-body text-[12.5px] text-dark/55">
          Saved to <Link href={`${base}/patients/${record.id}`} className="text-accent underline">{record.fullName}’s profile</Link>.
        </p>
      )}
    </div>
  )
}
