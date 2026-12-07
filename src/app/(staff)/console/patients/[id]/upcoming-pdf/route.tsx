import { requireStaff } from '@/lib/staff/guard'
import { upcomingChartResponse } from '@/lib/staff/upcoming-chart-response'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** The patient's "Upcoming Appointment Chart" as a PDF for the customer. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { db } = await requireStaff(['admin', 'front_desk'])
  return upcomingChartResponse(db, params.id)
}
