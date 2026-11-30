'use client'

import { useRef, useState } from 'react'
import { unlockAdmin } from '@/lib/staff/elevation-actions'
import { ADMIN_REQUIRED } from '@/lib/staff/roles'

type Result = { ok: true } | { ok: false; error: string }

/**
 * Admin-only actions from any staff login. `run(action)` calls the action; if
 * it answers "admin password needed" a popup asks for one, then the action is
 * tried again. Errors other than that are shown in an alert.
 */
export function useAdminGate() {
  const [open, setOpen] = useState(false)
  const pendingRun = useRef<(() => Promise<Result>) | null>(null)
  const done = useRef<(() => void) | null>(null)

  const run = async (action: () => Promise<Result>): Promise<boolean> => {
    const res = await action()
    if (res.ok) return true
    if (res.error !== ADMIN_REQUIRED) {
      alert(res.error)
      return false
    }
    return new Promise<boolean>((resolve) => {
      pendingRun.current = action
      done.current = () => resolve(true)
      setOpen(true)
      // Cancelling resolves false from the dialog.
      cancelRef.current = () => resolve(false)
    })
  }
  const cancelRef = useRef<(() => void) | null>(null)

  const dialog = open ? (
    <AdminPasswordDialog
      onCancel={() => {
        setOpen(false)
        cancelRef.current?.()
      }}
      onUnlocked={async () => {
        const again = pendingRun.current
        const res = again ? await again() : ({ ok: true } as Result)
        setOpen(false)
        if (!res.ok) alert(res.error === ADMIN_REQUIRED ? 'Could not confirm the admin password. Please try again.' : res.error)
        done.current?.()
      }}
    />
  ) : null

  return { run, dialog }
}

export default function AdminPasswordDialog({ onUnlocked, onCancel }: { onUnlocked: () => void | Promise<void>; onCancel: () => void }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    const res = await unlockAdmin(pw)
    if (!res.ok) {
      setErr(res.error)
      setBusy(false)
      return
    }
    await onUnlocked()
    setBusy(false)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Admin password" className="fixed inset-0 z-50 flex items-center justify-center bg-dark/40 p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-accent/25 bg-white p-5">
        <h2 className="font-heading text-[16px] font-bold text-primary">Admin password needed</h2>
        <p className="mt-1 font-body text-[13px] text-dark/65">This part is for admins. Type an admin password to continue. You stay signed in as yourself.</p>
        <input
          type="password"
          autoFocus
          autoComplete="off"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          aria-label="Admin password"
          className="mt-3 w-full rounded-lg border border-accent/30 bg-white px-3 py-2 font-body text-[14px] text-dark focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/40"
        />
        {err && <p role="alert" className="mt-2 font-body text-[12.5px] text-red-700">{err}</p>}
        <div className="mt-4 flex gap-2">
          <button type="submit" disabled={busy || !pw} className="rounded-lg bg-primary px-4 py-2 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-white disabled:opacity-50">{busy ? 'Checking…' : 'Unlock'}</button>
          <button type="button" onClick={onCancel} className="rounded-lg border border-accent/30 px-4 py-2 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-dark/70">Cancel</button>
        </div>
      </form>
    </div>
  )
}
