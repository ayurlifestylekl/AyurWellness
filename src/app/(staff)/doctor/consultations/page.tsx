import { redirect } from 'next/navigation'

// Merged into the Schedule: one view for the day, the waiting room and consultations.
export default function Page({ searchParams }: { searchParams: { date?: string } }) {
  redirect(searchParams.date ? `/doctor/schedule?date=${searchParams.date}` : '/doctor/schedule')
}
