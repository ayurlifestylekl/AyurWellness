import Link from 'next/link'
import { requireStaff } from '@/lib/staff/guard'
import { getDayReport, recentDays } from '@/lib/counter/day-queries'
import { cashDifference, type DaySummary } from '@/lib/counter/day'
import { rm } from '@/lib/counter/rules'
import { mytDayKey } from '@/lib/datetime'
import PrintButton from '@/components/staff/PrintButton'
import DayReport from '@/components/staff/DayReport'

export const metadata = { title: 'Sales summaries · Admin' }
export const dynamic = 'force-dynamic'

const shortDay = (d: string) => new Date(`${d}T12:00:00+08:00`).toLocaleDateString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', day: 'numeric', month: 'short' })

/** Every day's sales summary in one place: pick a date, read it, print it or save it as PDF. */
export default async function SalesSummariesPage({ searchParams }: { searchParams: { date?: string } }) {
  const { db } = await requireStaff(['admin'])
  const today = mytDayKey(new Date())
  const day = searchParams.date && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date) && searchParams.date <= today ? searchParams.date : today
  const [report, days] = await Promise.all([getDayReport(db, day), recentDays(db, 60)])
  const rec = report.record
  const figures: DaySummary = rec?.closedAt && rec.summary ? rec.summary : report.live

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[22px] font-extrabold text-primary">Sales summaries</h1>
          <p className="font-body text-[13px] text-dark/55">The day report for any day: sales, money taken by method, cash count. Print it or save it as a PDF.</p>
        </div>
        <div className="flex items-center gap-2">
          <form className="flex items-center gap-2">
            <input type="date" name="date" defaultValue={day} max={today} className="rounded-lg border border-accent/30 bg-white px-3 py-1.5 font-body text-[13px]" />
            <button className="rounded-lg border border-accent/30 px-3 py-1.5 font-heading text-[10.5px] font-bold uppercase tracking-[0.12em] text-primary hover:bg-cream/60">Show</button>
          </form>
          <PrintButton />
        </div>
      </div>

      {!report.ready ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-body text-[13.5px] text-amber-800">Day summaries aren’t set up on the database yet.</p>
      ) : (
        <DayReport day={day} report={report} figures={figures} />
      )}

      {days.length > 0 && (
        <section className="no-print">
          <h2 className="mb-2 font-heading text-[12px] font-bold uppercase tracking-[0.14em] text-dark/60">Recent days</h2>
          <ul className="flex flex-wrap gap-2">
            {days.map((d) => {
              const diff = d.closed && d.countedCashRm != null && d.expectedCashRm != null ? cashDifference(d.countedCashRm, d.expectedCashRm) : null
              return (
                <li key={d.day}>
                  <Link href={`/admin/sales-summaries?date=${d.day}`} className={`block rounded-lg border px-3 py-1.5 font-body text-[12.5px] ${d.day === day ? 'border-accent bg-cream' : 'border-accent/20 bg-white hover:bg-cream/50'}`}>
                    {shortDay(d.day)} · {d.closed ? (diff === 0 ? 'balanced' : diff != null ? `${diff > 0 ? 'over' : 'short'} ${rm(Math.abs(diff))}` : 'closed') : 'open'}
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
