import { describe, it, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as React from 'react'
import { createElement } from 'react'
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer'
import UpcomingChartDocument from '@/lib/staff/UpcomingChartDocument'

describe('Upcoming Appointment Chart PDF', () => {
  it('renders the table for the customer', async () => {
    const buf = await renderToBuffer(
      createElement(UpcomingChartDocument, {
        patientName: 'Aina Test',
        printedOn: '7 December 2026',
        logoPath: join(process.cwd(), 'public', 'awc-icon.png'),
        rows: [
          { id: '1', date: '10 Dec 2026', day: 'Thursday', time: '10:00 am', therapy: 'Abhyanga', status: 'confirmed', therapistName: null },
          { id: '2', date: '17 Dec 2026', day: 'Thursday', time: '10:00 am', therapy: 'Shirodhara', status: 'confirmed', therapistName: null },
        ],
      }) as unknown as React.ReactElement<DocumentProps>,
    )
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
    if (process.env.CHART_PDF_OUT) writeFileSync(process.env.CHART_PDF_OUT, buf)
  })
})
