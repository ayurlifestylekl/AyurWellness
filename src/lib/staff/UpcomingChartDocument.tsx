import * as React from 'react'
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { CLINIC_NAME } from '@/lib/clinic'
import type { VisitRow } from '@/lib/staff/visit-split'

const s = StyleSheet.create({
  page: { padding: 40, fontFamily: 'Helvetica', fontSize: 11, color: '#2b2b2b' },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  logo: { width: 44, height: 44, marginRight: 12 },
  clinic: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: '#3d5a40' },
  title: { fontSize: 18, fontFamily: 'Helvetica-Bold', color: '#3d5a40', marginBottom: 6 },
  patient: { fontSize: 12, marginBottom: 2 },
  sub: { fontSize: 9.5, color: '#777', marginBottom: 16 },
  row: { flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: '#d9cfb8', paddingVertical: 7 },
  th: { fontFamily: 'Helvetica-Bold', fontSize: 9.5, color: '#6b5b3e', textTransform: 'uppercase' },
  headRow: { flexDirection: 'row', borderBottomWidth: 1.2, borderBottomColor: '#b89b5e', paddingBottom: 6 },
  cNo: { width: 26 },
  cDate: { width: 100 },
  cDay: { width: 90 },
  cTime: { width: 70 },
  cTherapy: { flex: 1 },
  foot: { position: 'absolute', bottom: 28, left: 40, right: 40, fontSize: 9, color: '#888', textAlign: 'center' },
})

/** "Upcoming Appointment Chart" handed to the customer: their coming visits in a table. */
export default function UpcomingChartDocument({ patientName, rows, logoPath, printedOn }: { patientName: string; rows: VisitRow[]; logoPath: string | null; printedOn: string }) {
  return (
    <Document title={`Upcoming Appointment Chart - ${patientName}`} author={CLINIC_NAME}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {logoPath && <Image src={logoPath} style={s.logo} />}
          <Text style={s.clinic}>{CLINIC_NAME}</Text>
        </View>
        <Text style={s.title}>Upcoming Appointment Chart</Text>
        <Text style={s.patient}>Patient: {patientName}</Text>
        <Text style={s.sub}>Printed {printedOn}</Text>
        <View style={s.headRow}>
          <Text style={[s.th, s.cNo]}>#</Text>
          <Text style={[s.th, s.cDate]}>Date</Text>
          <Text style={[s.th, s.cDay]}>Day</Text>
          <Text style={[s.th, s.cTime]}>Time</Text>
          <Text style={[s.th, s.cTherapy]}>Type of therapy</Text>
        </View>
        {rows.map((r, i) => (
          <View key={r.id} style={s.row} wrap={false}>
            <Text style={s.cNo}>{i + 1}</Text>
            <Text style={s.cDate}>{r.date}</Text>
            <Text style={s.cDay}>{r.day}</Text>
            <Text style={s.cTime}>{r.time}</Text>
            <Text style={s.cTherapy}>{r.therapy}</Text>
          </View>
        ))}
        <Text style={s.foot} fixed>
          Please arrive 10 minutes early. To change a time, contact {CLINIC_NAME}.
        </Text>
      </Page>
    </Document>
  )
}
