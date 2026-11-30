/** Repeat bookings: the dates a booking made on `start` (YYYY-MM-DD) repeats on. */

export type RepeatKind = 'none' | 'weekly' | 'fortnightly' | 'monthly'

export const REPEAT_LABELS: Record<RepeatKind, string> = {
  none: 'One-off',
  weekly: 'Every week',
  fortnightly: 'Every 2 weeks',
  monthly: 'Every month',
}

export const MAX_REPEATS = 12

function parts(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.split('-').map(Number)
  return [y, m, d]
}

function fmt(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * The booking's own date first, then each repeat; `total` counts the first one
 * (1 = just the one booking). Monthly keeps the day of the month, using the
 * month's last day when it is shorter (31 Jan → 28 Feb).
 */
export function repeatDates(start: string, kind: RepeatKind, total: number): string[] {
  const n = Math.max(1, Math.min(MAX_REPEATS, Math.floor(total) || 1))
  if (kind === 'none' || n === 1) return [start]
  const [y, m, d] = parts(start)
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    if (kind === 'monthly') {
      const idx = m - 1 + i
      const yy = y + Math.floor(idx / 12)
      const mm = (idx % 12) + 1
      const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate()
      out.push(fmt(yy, mm, Math.min(d, last)))
    } else {
      const t = new Date(Date.UTC(y, m - 1, d + i * (kind === 'weekly' ? 7 : 14)))
      out.push(fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()))
    }
  }
  return out
}
