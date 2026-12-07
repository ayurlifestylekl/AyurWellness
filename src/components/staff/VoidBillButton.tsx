'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Ban } from 'lucide-react'
import { voidBill } from '@/lib/counter/actions'
import { useAdminGate } from '@/components/staff/AdminPasswordDialog'

/**
 * Void a paid bill: asks for the reason, then (for non-admin staff) an admin
 * password. The bill stays on record marked VOID.
 */
export default function VoidBillButton({ billId, billNo }: { billId: string; billNo: string }) {
  const router = useRouter()
  const { run, dialog } = useAdminGate()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [pending, start] = useTransition()

  const submit = () =>
    start(async () => {
      const ok = await run(() => voidBill(billId, reason))
      if (ok) {
        setOpen(false)
        router.refresh()
      }
    })

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-red-300 px-4 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-red-700 hover:bg-red-50"
      >
        <Ban className="h-4 w-4" /> Void bill
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="void-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2 id="void-title" className="font-heading text-[16px] font-extrabold text-primary">Void {billNo}?</h2>
            <p className="mt-2 font-body text-[13px] text-dark/65">
              The bill stays on record marked VOID and is taken out of the day’s takings. Products go back into stock, package sessions are given back and any balance used is returned. Give any money back to the customer yourself.
            </p>
            <label htmlFor="void-reason" className="mt-4 block font-body text-[12px] font-semibold text-dark/70">Reason</label>
            <textarea
              id="void-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="e.g. Wrong item billed; customer refunded in cash"
              className="mt-1 w-full rounded-lg border border-accent/30 px-3 py-2 font-body text-[13.5px] focus:border-accent focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} disabled={pending} className="h-10 rounded-lg border border-accent/30 px-4 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary hover:bg-cream/60">
                Keep bill
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending || reason.trim().length < 3}
                className="h-10 rounded-lg bg-red-700 px-4 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-white hover:bg-red-800 disabled:opacity-50"
              >
                {pending ? 'Voiding…' : 'Void bill'}
              </button>
            </div>
          </div>
        </div>
      )}
      {dialog}
    </>
  )
}
