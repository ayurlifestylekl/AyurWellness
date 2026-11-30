'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2 } from 'lucide-react'
import { completeConsultation } from '@/lib/staff/actions'

/** "Complete consultation": marks the consultation done so the day's lists show it finished. */
export default function CompleteConsultationButton({ id }: { id: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null)
            const res = await completeConsultation(id)
            if ('error' in res) setError(res.error)
            else router.refresh()
          })
        }
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 font-heading text-[11.5px] font-bold uppercase tracking-[0.14em] text-white hover:bg-primary/90 disabled:opacity-60"
      >
        <CheckCircle2 className="h-4 w-4" /> {pending ? 'Saving…' : 'Complete consultation'}
      </button>
      {error && <p role="alert" className="mt-2 font-body text-[12.5px] text-red-700">{error}</p>}
    </div>
  )
}
