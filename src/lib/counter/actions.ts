'use server'

import { z } from 'zod'
import { requireStaff, type ServiceDb } from '@/lib/staff/guard'
import { getAppointmentDetail } from '@/lib/staff/appointments'
import { findPatientRecordFor, getPatientRecord, normalizePhone } from '@/lib/staff/patients'
import { SPENDABLE_KINDS, checkoutErrorMessage, isBalanceKind, isPaymentMethod, toSen } from './rules'
import { listRedeemablePackages, sellingPrice } from './queries'
import { setStatus } from '@/lib/staff/actions'
import { hasElevation } from '@/lib/staff/elevation'
import { ADMIN_REQUIRED } from '@/lib/staff/roles'

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

const uuid = z.string().uuid()
// Doctors bill too (their own Checkout in the doctor portal); the day's cash drawer stays front desk only.
const STAFF: ('admin' | 'front_desk' | 'doctor')[] = ['admin', 'front_desk', 'doctor']
const GENERIC = 'Something went wrong. Please try again.'

function fail(where: string, error: { message: string } | null | undefined, fallback: string): { ok: false; error: string } {
  if (error) console.error(`[counter] ${where}:`, error.message)
  const msg = error ? checkoutErrorMessage(error.message) : fallback
  return { ok: false, error: msg === GENERIC ? fallback : msg }
}

async function openBill(db: ServiceDb, billId: string) {
  const { data } = await db.from('counter_sales').select('id, status, customer_phone, appointment_id, patient_id').eq('id', billId).maybeSingle()
  return data && data.status === 'open' ? data : null
}

/**
 * Start a bill for a saved patient, a visit (its therapy is added when it
 * wasn't paid online), or a walk-in by name. A visit that already has an open
 * bill gets that bill back instead of a second one.
 */
export async function createBill(raw: unknown): Promise<Result<{ id: string }>> {
  const { db, userId } = await requireStaff(STAFF)
  const parsed = z
    .object({
      patientId: uuid.optional(),
      appointmentId: uuid.optional(),
      customerName: z.string().trim().max(120).optional(),
      customerPhone: z.string().trim().max(30).optional(),
    })
    .safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'Choose who the bill is for.' }
  const v = parsed.data

  let patientId: string | null = null
  let appointmentId: string | null = null
  let name = v.customerName?.trim() || ''
  let phone = v.customerPhone?.trim() || null
  let firstLine: { treatment_id: string | null; description: string; unit_price_rm: number } | null = null
  let notes: string | null = null

  if (v.appointmentId) {
    const { data: existing, error: exErr } = await db
      .from('counter_sales')
      .select('id')
      .eq('appointment_id', v.appointmentId)
      .eq('status', 'open')
      .limit(1)
      .maybeSingle()
    if (exErr) return fail('existing bill', exErr, 'Checkout isn’t set up yet. Please ask your developer to finish the setup.')
    if (existing) return { ok: true, id: existing.id }
    const a = await getAppointmentDetail(db, v.appointmentId)
    if (!a) return { ok: false, error: 'Visit not found.' }
    appointmentId = a.id
    name = a.patientName ?? 'Guest'
    phone = a.patientPhone ?? null
    const profile = await findPatientRecordFor(db, a)
    patientId = profile?.id ?? null
    // The bill reads the patient's saved name, not the shorter one typed when booking.
    if (profile) name = profile.fullName
    const { data: row } = await db
      .from('appointments')
      .select('booking_kind, treatment_id, treatment_name, payable_amount_rm, payment_status')
      .eq('id', a.id)
      .maybeSingle()
    if (row?.payment_status === 'paid') {
      notes = 'Therapy already paid online.'
    } else if (row && row.booking_kind !== 'consultation' && row.treatment_name) {
      let price = row.payable_amount_rm != null ? Number(row.payable_amount_rm) : null
      if (price == null && row.treatment_id) {
        const { data: t } = await db.from('treatments').select('price_rm').eq('id', row.treatment_id).maybeSingle()
        price = t?.price_rm != null ? Number(t.price_rm) : null
      }
      firstLine = { treatment_id: row.treatment_id ?? null, description: String(row.treatment_name).slice(0, 200), unit_price_rm: price ?? 0 }
    }
  } else if (v.patientId) {
    const r = await getPatientRecord(db, v.patientId)
    if (!r) return { ok: false, error: 'Patient not found.' }
    patientId = r.id
    name = r.fullName
    phone = r.phone
  }

  if (name.length < 1) return { ok: false, error: 'Enter the customer’s name.' }
  if (phone && !normalizePhone(phone)) phone = null
  // A walk-in who is already a saved patient (same phone + first name) is linked to their record.
  if (!patientId && phone) {
    const profile = await findPatientRecordFor(db, { patientPhone: phone, customerId: null, patientName: name })
    if (profile) { patientId = profile.id; name = profile.fullName }
  }

  const { data: bill, error } = await db
    .from('counter_sales')
    .insert({ patient_id: patientId, appointment_id: appointmentId, customer_name: name.slice(0, 120), customer_phone: phone, notes, created_by_staff_id: userId })
    .select('id')
    .single()
  if (error || !bill) return fail('create', error, 'Checkout isn’t set up yet. Please ask your developer to finish the setup.')

  if (firstLine) {
    const { error: itemErr } = await db.from('counter_sale_items').insert({ sale_id: bill.id, kind: 'service', quantity: 1, ...firstLine })
    if (itemErr) console.error('[counter] first line:', itemErr.message)
  }
  return { ok: true, id: bill.id }
}

/**
 * Finish a visit from the Today / waiting boards and settle it at the
 * counter in the same step: the visit is marked complete, then its bill is
 * opened (the therapy already on it, or an existing open bill) so payment is
 * taken or a package session redeemed. A visit paid online, or one that
 * already has a paid bill, needs nothing more and returns no bill.
 */
export async function completeVisit(appointmentId: string): Promise<Result<{ billId: string | null }>> {
  const { db } = await requireStaff(STAFF)
  if (!uuid.safeParse(appointmentId).success) return { ok: false, error: 'Visit not found.' }
  const done = await setStatus(appointmentId, 'completed')
  if ('error' in done) return { ok: false, error: done.error }

  const [{ data: appt }, { data: paidBill }] = await Promise.all([
    db.from('appointments').select('payment_status, booking_kind, payable_amount_rm').eq('id', appointmentId).maybeSingle(),
    db.from('counter_sales').select('id').eq('appointment_id', appointmentId).eq('status', 'paid').limit(1).maybeSingle(),
  ])
  if (appt?.payment_status === 'paid' || paidBill) return { ok: true, billId: null }
  // A free consultation has nothing to charge; medicines are billed from the consultation itself.
  if (appt?.booking_kind === 'consultation' && !Number(appt.payable_amount_rm)) return { ok: true, billId: null }

  const bill = await createBill({ appointmentId })
  // The visit is complete either way; if the bill could not be opened, say so rather than lose it.
  if (!bill.ok) return { ok: false, error: `Visit completed, but the bill could not be opened: ${bill.error} Open Checkout to bill it.` }
  return { ok: true, billId: bill.id }
}

const AddItem = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('service'), treatmentId: uuid }),
  z.object({ kind: z.literal('product'), productId: uuid }),
  z.object({ kind: z.literal('package'), packagePurchaseId: uuid }),
  // A billing item the centre added (service, product or package for sale).
  z.object({ kind: z.literal('item'), itemId: uuid }),
  z.object({ kind: z.literal('deposit'), amountRm: z.number().positive().max(1_000_000) }),
])

/**
 * Add a service, product, package (sold or a session used), billing item or
 * deposit. Products and packages already on the bill go up by one.
 */
export async function addBillItem(billId: string, raw: unknown): Promise<Result> {
  const { db } = await requireStaff(STAFF)
  const parsed = AddItem.safeParse(raw)
  if (!uuid.safeParse(billId).success || !parsed.success) return { ok: false, error: 'Choose an item to add.' }
  const bill = await openBill(db, billId)
  if (!bill) return { ok: false, error: 'This bill is already paid, so it can’t be changed.' }
  const item = parsed.data

  if (item.kind === 'deposit') {
    if (!bill.patient_id) return { ok: false, error: 'A deposit needs a saved patient. Save the patient’s details first.' }
    const { error } = await db
      .from('counter_sale_items')
      .insert({ sale_id: billId, kind: 'deposit', description: 'Deposit', quantity: 1, unit_price_rm: toSen(item.amountRm) / 100 })
    return error ? fail('add deposit', error, 'Could not add the deposit.') : { ok: true }
  }

  if (item.kind === 'item') {
    const { data: ci, error: ciErr } = await db.from('counter_items').select('id, kind, name, price_rm, sessions, is_hidden').eq('id', item.itemId).maybeSingle()
    if (ciErr || !ci || ci.is_hidden) return { ok: false, error: 'That item is no longer listed.' }
    if (ci.kind === 'package' && !bill.customer_phone) return { ok: false, error: 'Add the customer’s phone number before selling a package, so its sessions can be found later.' }
    const kind = ci.kind === 'package' ? 'package_sale' : ci.kind
    const description = (ci.kind === 'package' ? `${ci.name} (${ci.sessions} sessions)` : ci.name).slice(0, 200)
    if (ci.kind !== 'service') {
      const { data: same } = await db.from('counter_sale_items').select('id, quantity').eq('sale_id', billId).eq('counter_item_id', ci.id).maybeSingle()
      if (same) {
        const { error } = await db.from('counter_sale_items').update({ quantity: Math.min(99, same.quantity + 1) }).eq('id', same.id)
        return error ? fail('add item', error, 'Could not add the item.') : { ok: true }
      }
    }
    const { error } = await db
      .from('counter_sale_items')
      .insert({ sale_id: billId, kind, counter_item_id: ci.id, description, quantity: 1, unit_price_rm: Number(ci.price_rm) })
    return error ? fail('add item', error, 'Could not add the item.') : { ok: true }
  }

  if (item.kind === 'service') {
    const { data: t } = await db.from('treatments').select('id, title, price_rm').eq('id', item.treatmentId).maybeSingle()
    if (!t) return { ok: false, error: 'That therapy is no longer listed.' }
    const { error } = await db
      .from('counter_sale_items')
      .insert({ sale_id: billId, kind: 'service', treatment_id: t.id, description: String(t.title).slice(0, 200), quantity: 1, unit_price_rm: t.price_rm != null ? Number(t.price_rm) : 0 })
    return error ? fail('add service', error, 'Could not add the therapy.') : { ok: true }
  }

  if (item.kind === 'product') {
    const { data: p } = await db.from('products').select('id, name, price_rm, sale_price_rm, status').eq('id', item.productId).maybeSingle()
    if (!p || p.status !== 'active') return { ok: false, error: 'That product isn’t on sale.' }
    const { data: same } = await db.from('counter_sale_items').select('id, quantity').eq('sale_id', billId).eq('product_id', p.id).maybeSingle()
    const { error } = same
      ? await db.from('counter_sale_items').update({ quantity: Math.min(99, same.quantity + 1) }).eq('id', same.id)
      : await db.from('counter_sale_items').insert({ sale_id: billId, kind: 'product', product_id: p.id, description: String(p.name).slice(0, 200), quantity: 1, unit_price_rm: sellingPrice(p) })
    return error ? fail('add product', error, 'Could not add the product.') : { ok: true }
  }

  // Package session: only this customer's own active packages, never more sessions than are left.
  const pkg = (await listRedeemablePackages(db, bill.customer_phone)).find((p) => p.id === item.packagePurchaseId)
  if (!pkg) return { ok: false, error: 'That package can’t be used on this bill.' }
  const left = pkg.sessionCount - pkg.sessionsUsed
  const { data: same } = await db.from('counter_sale_items').select('id, quantity').eq('sale_id', billId).eq('package_purchase_id', pkg.id).maybeSingle()
  if ((same?.quantity ?? 0) >= left) return { ok: false, error: `Only ${left} session${left === 1 ? '' : 's'} left on this package.` }
  const { error } = same
    ? await db.from('counter_sale_items').update({ quantity: same.quantity + 1 }).eq('id', same.id)
    : await db
        .from('counter_sale_items')
        .insert({ sale_id: billId, kind: 'package', package_purchase_id: pkg.id, description: `${pkg.name} — session redeemed`.slice(0, 200), quantity: 1, unit_price_rm: 0 })
  return error ? fail('add package', error, 'Could not redeem the session.') : { ok: true }
}

/** Change a line's quantity or price (package sessions stay free). */
export async function updateBillItem(itemId: string, raw: unknown): Promise<Result> {
  const { db } = await requireStaff(STAFF)
  const parsed = z.object({ quantity: z.number().int().min(1).max(99).optional(), unitPriceRm: z.number().min(0).max(1_000_000).optional() }).safeParse(raw)
  if (!uuid.safeParse(itemId).success || !parsed.success) return { ok: false, error: 'Enter a valid quantity and price.' }
  const { data: line } = await db.from('counter_sale_items').select('id, sale_id, kind, package_purchase_id').eq('id', itemId).maybeSingle()
  if (!line) return { ok: false, error: 'That line is no longer on the bill.' }
  const patch: Record<string, number> = {}
  if (parsed.data.quantity != null && line.kind !== 'deposit') patch.quantity = parsed.data.quantity
  if (parsed.data.unitPriceRm != null && line.kind !== 'package') patch.unit_price_rm = toSen(parsed.data.unitPriceRm) / 100
  if (line.kind === 'package' && patch.quantity != null) {
    const bill = await openBill(db, line.sale_id)
    const pkg = bill ? (await listRedeemablePackages(db, bill.customer_phone)).find((p) => p.id === line.package_purchase_id) : null
    const left = pkg ? pkg.sessionCount - pkg.sessionsUsed : 0
    if (patch.quantity > left) return { ok: false, error: `Only ${left} session${left === 1 ? '' : 's'} left on this package.` }
  }
  if (!Object.keys(patch).length) return { ok: true }
  const { error } = await db.from('counter_sale_items').update(patch).eq('id', itemId)
  return error ? fail('update line', error, 'Could not change that line.') : { ok: true }
}

/** A line's remark, printed under it on the receipt (e.g. "Ayurvedic neck treatment" for a claim). */
export async function setBillItemRemark(itemId: string, remark: string): Promise<Result> {
  const { db } = await requireStaff(STAFF)
  const text = z.string().trim().max(200).safeParse(remark)
  if (!uuid.safeParse(itemId).success || !text.success) return { ok: false, error: 'Keep the remark under 200 characters.' }
  const { error } = await db.from('counter_sale_items').update({ remark: text.data || null }).eq('id', itemId)
  return error ? fail('remark', error, 'Could not save the remark.') : { ok: true }
}

export async function removeBillItem(itemId: string): Promise<Result> {
  const { db } = await requireStaff(STAFF)
  if (!uuid.safeParse(itemId).success) return { ok: false, error: 'That line is no longer on the bill.' }
  const { error } = await db.from('counter_sale_items').delete().eq('id', itemId)
  return error ? fail('remove line', error, 'Could not remove that line.') : { ok: true }
}

/** Bill-level discount (RM) and note. */
export async function updateBill(billId: string, raw: unknown): Promise<Result> {
  const { db } = await requireStaff(STAFF)
  const parsed = z
    .object({ discountRm: z.number().min(0).max(1_000_000).optional(), notes: z.string().trim().max(500).nullable().optional() })
    .safeParse(raw)
  if (!uuid.safeParse(billId).success || !parsed.success) return { ok: false, error: 'Enter a valid discount.' }
  if (!(await openBill(db, billId))) return { ok: false, error: 'This bill is already paid, so it can’t be changed.' }
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (parsed.data.discountRm != null) patch.discount_rm = toSen(parsed.data.discountRm) / 100
  if (parsed.data.notes !== undefined) patch.notes = parsed.data.notes || null
  const { error } = await db.from('counter_sales').update(patch).eq('id', billId).eq('status', 'open')
  return error ? fail('update bill', error, 'Could not save the change.') : { ok: true }
}

/** Throw away an unpaid bill. Paid bills are records and stay. */
export async function deleteBill(billId: string): Promise<Result> {
  const { db } = await requireStaff(STAFF)
  if (!uuid.safeParse(billId).success) return { ok: false, error: 'Bill not found.' }
  const { data, error } = await db.from('counter_sales').delete().eq('id', billId).eq('status', 'open').select('id')
  if (error) return fail('delete', error, 'Could not delete the bill.')
  return data?.length ? { ok: true } : { ok: false, error: 'Only unpaid bills can be deleted.' }
}

/**
 * Take payment: balances used, stock, package sessions and the bill are
 * settled together, or not at all. `uses` pays part (or all) from the
 * patient's deposit / credit / gift card; `payLater` leaves the rest owing.
 */
export async function payBill(billId: string, raw: unknown): Promise<Result> {
  const { db, userId } = await requireStaff(STAFF)
  const parsed = z
    .object({
      method: z.string().nullable(),
      receivedRm: z.number().min(0).max(1_000_000).nullable(),
      uses: z.array(z.object({ kind: z.enum(SPENDABLE_KINDS), amount: z.number().positive().max(1_000_000) })).max(6).default([]),
      payLater: z.boolean().default(false),
    })
    .safeParse(raw)
  if (!uuid.safeParse(billId).success || !parsed.success) return { ok: false, error: 'Choose how the customer is paying.' }
  const { method, receivedRm, uses, payLater } = parsed.data
  if (method !== null && !isPaymentMethod(method)) return { ok: false, error: 'Choose how the customer is paying.' }
  const { error } = await db.rpc('complete_counter_sale', {
    p_sale_id: billId,
    p_staff_id: userId,
    p_method: payLater ? null : method,
    p_received: receivedRm,
    p_uses: uses.map((u) => ({ kind: u.kind, amount: toSen(u.amount) / 100 })),
    p_outstanding: payLater,
  })
  return error ? fail('pay', error, 'Payment could not be recorded. Please try again.') : { ok: true }
}

/**
 * Add to or take from a patient's balance by hand: a deposit or gift card
 * paid for at the counter, goodwill credit, points, or settling what they owe.
 * When money changes hands, `paymentMethod` records how, so the day close
 * counts it.
 */
export async function recordBalanceEntry(raw: unknown): Promise<Result> {
  const { db, userId } = await requireStaff(STAFF)
  const parsed = z
    .object({
      patientId: uuid,
      kind: z.string().refine(isBalanceKind, 'Choose a balance.'),
      direction: z.enum(['add', 'deduct']),
      amount: z.number().positive('Enter an amount above zero.').max(1_000_000),
      note: z.string().trim().max(300).optional().transform((v) => (v ? v : null)),
      paymentMethod: z.string().nullable().optional(),
    })
    .safeParse(raw)
  if (!parsed.success) return { ok: false, error: parsed.error.errors[0]?.message ?? 'Please check the amount.' }
  const v = parsed.data
  const method = v.paymentMethod ?? null
  if (method !== null && !isPaymentMethod(method)) return { ok: false, error: 'Choose how the customer paid.' }
  if (!v.note && method === null) return { ok: false, error: 'Add a short reason (for example "Birthday credit").' }
  // Money only comes in for a deposit or gift card bought, or an amount owed being settled.
  const moneyIn = (v.direction === 'add' && (v.kind === 'deposit' || v.kind === 'gift_card')) || (v.direction === 'deduct' && v.kind === 'outstanding')
  if (method !== null && !moneyIn) return { ok: false, error: 'A payment method only applies to deposits, gift cards and settling what is owed.' }
  if (!(await getPatientRecord(db, v.patientId))) return { ok: false, error: 'Patient not found.' }

  const { data: rows } = await db.from('patient_balance_entries').select('amount').eq('patient_id', v.patientId).eq('kind', v.kind)
  const heldSen = (rows ?? []).reduce((s, r) => s + toSen(Number(r.amount)), 0)
  const amountSen = toSen(v.amount)
  if (v.direction === 'deduct' && amountSen > heldSen) {
    return { ok: false, error: `Only ${(heldSen / 100).toFixed(2)} on this balance.` }
  }
  const { error } = await db.from('patient_balance_entries').insert({
    patient_id: v.patientId,
    kind: v.kind,
    amount: (v.direction === 'add' ? amountSen : -amountSen) / 100,
    note: v.note,
    payment_method: method,
    staff_id: userId,
  })
  return error ? fail('balance entry', error, 'Could not save. Please try again.') : { ok: true }
}

const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/

/**
 * The customer signs the receipt on the tablet, for a claim. Signing again
 * replaces the signature; `png: null` removes it.
 */
export async function signBill(billId: string, raw: unknown): Promise<Result> {
  const { db } = await requireStaff(STAFF)
  const parsed = z
    .object({ png: z.string().max(400_000).regex(PNG).nullable(), name: z.string().trim().min(1, 'Enter the name of the person signing.').max(120).optional() })
    .safeParse(raw)
  if (!uuid.safeParse(billId).success || !parsed.success) return { ok: false, error: parsed.success ? 'Bill not found.' : parsed.error.errors[0]?.message ?? 'Please sign again.' }
  const { png, name } = parsed.data
  const { data: bill } = await db.from('counter_sales').select('id, customer_name').eq('id', billId).maybeSingle()
  if (!bill) return { ok: false, error: 'Bill not found.' }
  const patch = png
    ? { signature_png: png, signed_name: name ?? bill.customer_name, signed_at: new Date().toISOString() }
    : { signature_png: null, signed_name: null, signed_at: null }
  const { error } = await db.from('counter_sales').update(patch).eq('id', billId)
  if (error) {
    if (/signature_png|signed_/.test(error.message)) return { ok: false, error: 'Signing needs a one-time database update. Please ask your developer to run it.' }
    return fail('sign', error, 'Could not save the signature. Please try again.')
  }
  return { ok: true }
}

const VOID_ERRORS: [RegExp, string][] = [
  [/void_reason_required/, 'Write why the bill is being voided.'],
  [/void_not_paid/, 'Only a paid bill can be voided. An unpaid bill can simply be deleted.'],
  [/void_package_used/, 'A package sold on this bill has already been used, so the bill can’t be voided. Ask the admin to sort it out by hand.'],
  [/void_balance_spent:(\w+)/, 'The customer has already used the balance this bill added (or paid off what it left owing), so it can’t be voided.'],
  [/void_counter_sale|function .* does not exist|voided_at/, 'Voiding isn’t set up yet. Please ask your developer to run the void bills update.'],
]

/**
 * Void a paid bill (admin, or anyone after typing an admin password). The
 * bill stays on record marked VOID with the reason; stock, package sessions
 * and balances are put back, and it drops out of the takings.
 */
export async function voidBill(billId: string, reason: string): Promise<Result> {
  const { db, role, userId } = await requireStaff(STAFF)
  if (role !== 'admin' && !(await hasElevation(userId))) return { ok: false, error: ADMIN_REQUIRED }
  if (!uuid.safeParse(billId).success) return { ok: false, error: 'Bill not found.' }
  const why = reason.trim().slice(0, 300)
  if (why.length < 3) return { ok: false, error: 'Write why the bill is being voided.' }
  const { error } = await db.rpc('void_counter_sale', { p_sale_id: billId, p_staff_id: userId, p_reason: why })
  if (error) {
    console.error('[counter] void:', error.message)
    return { ok: false, error: VOID_ERRORS.find(([re]) => re.test(error.message))?.[1] ?? 'The bill could not be voided. Please try again.' }
  }
  return { ok: true }
}
