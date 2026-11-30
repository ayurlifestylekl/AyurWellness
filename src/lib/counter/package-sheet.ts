import 'server-only'
import type { ServiceDb } from '@/lib/staff/guard'

/** A package and its visits, for the printed visit sign-off sheet. */
export interface PackageSheet {
  id: string
  name: string
  ownerName: string
  ownerPhone: string
  priceRm: number
  sessionCount: number
  sessionsUsed: number
  purchasedAt: string
  expiresAt: string
  status: string
  visits: { redeemedAt: string; notes: string | null }[]
}

const uuid = /^[0-9a-f-]{36}$/i

export async function getPackageSheet(db: ServiceDb, id: string): Promise<PackageSheet | null> {
  if (!uuid.test(id)) return null
  const { data: p, error } = await db
    .from('package_purchases')
    .select('id, package_name_snapshot, owner_name, owner_phone, price_rm_snapshot, session_count_snapshot, sessions_used, purchased_at, expires_at, status, package_redemptions(redeemed_at, notes)')
    .eq('id', id)
    .maybeSingle()
  if (error || !p) return null
  return {
    id: p.id,
    name: p.package_name_snapshot,
    ownerName: p.owner_name,
    ownerPhone: p.owner_phone,
    priceRm: Number(p.price_rm_snapshot),
    sessionCount: p.session_count_snapshot,
    sessionsUsed: p.sessions_used,
    purchasedAt: p.purchased_at,
    expiresAt: p.expires_at,
    status: p.status,
    visits: ((p.package_redemptions ?? []) as { redeemed_at: string; notes: string | null }[])
      .map((r) => ({ redeemedAt: r.redeemed_at, notes: r.notes }))
      .sort((a, b) => a.redeemedAt.localeCompare(b.redeemedAt)),
  }
}

/** Packages bought on this bill, or used on it: each gets a link to its sign-off sheet. */
export async function packagesOnBill(db: ServiceDb, billId: string, usedIds: string[]): Promise<{ id: string; name: string; bought: boolean }[]> {
  const { data: bought } = await db.from('package_purchases').select('id, package_name_snapshot').eq('sale_id', billId)
  const out = (bought ?? []).map((p) => ({ id: p.id as string, name: p.package_name_snapshot as string, bought: true }))
  const rest = usedIds.filter((id) => !out.some((o) => o.id === id))
  if (rest.length) {
    const { data: used } = await db.from('package_purchases').select('id, package_name_snapshot').in('id', rest)
    out.push(...(used ?? []).map((p) => ({ id: p.id as string, name: p.package_name_snapshot as string, bought: false })))
  }
  return out
}
