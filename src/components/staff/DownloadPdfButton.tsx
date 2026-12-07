'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'

/**
 * Downloads a PDF from the server and saves it with its file name. While it is
 * being made the button says so; if it fails, the reason is shown instead of
 * leaving staff on a blank or error page.
 */
export default function DownloadPdfButton({ href, fileName, label = 'Download PDF' }: { href: string; fileName: string; label?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(href, { cache: 'no-store' })
      const type = res.headers.get('content-type') ?? ''
      if (!res.ok || !type.includes('application/pdf')) {
        const body = type.includes('json') ? await res.json().catch(() => null) : null
        throw new Error((body as { error?: string } | null)?.error ?? (res.redirected ? 'Your sign-in has ended. Please sign in again.' : `The PDF could not be made (error ${res.status}).`))
      }
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The PDF could not be made.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-accent px-4 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-white hover:bg-accent/90 disabled:opacity-60"
      >
        <Download className="h-4 w-4" /> {busy ? 'Preparing…' : label}
      </button>
      {error && <span role="alert" className="mt-1 max-w-[260px] text-right font-body text-[11.5px] text-red-700">{error} You can also use Print and choose “Save as PDF”.</span>}
    </span>
  )
}
