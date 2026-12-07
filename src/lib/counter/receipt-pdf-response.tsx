import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import type { ServiceDb } from '@/lib/staff/guard'
import { getBill } from '@/lib/counter/queries'
import { getPatientRecord } from '@/lib/staff/patients'
import { formatPatientNo } from '@/lib/staff/patient-id'
import { billNoText } from '@/lib/counter/rules'
import BillReceiptDocument from '@/lib/counter/BillReceiptDocument'

/** The receipt as a PDF download, to send to the customer on WhatsApp (front desk and doctor portals). */
export async function receiptPdfResponse(db: ServiceDb, req: Request, id: string) {
  const bill = await getBill(db, id)
  if (!bill) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const record = bill.patientId ? await getPatientRecord(db, bill.patientId) : null
  // Fonts and the logo come from the /public folder on disk (bundled with this
  // route, see next.config.mjs). Reading them over the web from the site's own
  // address failed on the live server, so that is only a fallback.
  // The folder name is not written literally so the build bundles only the files
  // listed in next.config.mjs, not the whole public folder (photos included).
  const local = join(process.cwd(), process.env.RECEIPT_ASSET_DIR ?? 'public')
  const assetBase = existsSync(join(local, 'fonts', 'receipt', 'Lora-Regular.ttf')) ? local : new URL(req.url).origin
  let buf: Buffer
  try {
    buf = await renderToBuffer(<BillReceiptDocument bill={bill} patientNo={formatPatientNo(record?.patientNo)} assetBase={assetBase} />)
  } catch (e) {
    console.error('[receipt pdf] render failed:', assetBase, e)
    return NextResponse.json({ error: 'The PDF could not be made. Please try again, or use Print and save as PDF.' }, { status: 500 })
  }
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Receipt-${billNoText(bill.billNo)}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
