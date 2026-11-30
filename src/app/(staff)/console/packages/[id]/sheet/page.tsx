import { requireStaff } from '@/lib/staff/guard'
import PackageSheetScreen from '@/components/staff/screens/PackageSheetScreen'

export const dynamic = 'force-dynamic'

// Shared by both portals: see components/staff/screens/PackageSheetScreen.tsx.
export default async function Page({ params }: { params: { id: string } }) {
  const { db } = await requireStaff(['admin', 'front_desk'])
  return <PackageSheetScreen db={db} id={params.id} base="/console" />
}
