import { requireStaff } from '@/lib/staff/guard'
import { receiptPdfResponse } from '@/lib/counter/receipt-pdf-response'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** The receipt as a PDF download, to send to the customer on WhatsApp. */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const { db } = await requireStaff(['admin', 'front_desk'])
  return receiptPdfResponse(db, req, params.id)
}
