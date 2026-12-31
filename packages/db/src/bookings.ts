import { addDays, gbp, localDay, newId, whenText, zonedToUtc, weekdayOf, zoneName } from "@sc/shared"
import { all, iso, one, run, type D1 } from "./client.ts"
import { randomToken } from "./crypto.ts"
import { emailInsert } from "./email.ts"
import { markPaid, payRefundDue, startPayment, type Payment, type Site } from "./payments.ts"
import { getSettings, type Settings } from "./settings.ts"
import type { Stripe } from "./stripe.ts"

export const HOLD_MINUTES = 15
const MIN = 60_000
export type Attendance = "individual" | "couple"
export type Booking = {
  id: string; attendance: Attendance; name: string; email: string; timezone: string; starts_at: string; ends_at: string; blocked_until: string
  status: "held" | "pending" | "confirmed" | "completed" | "declined" | "cancelled" | "expired"
  hold_expires_at: string | null; price: number; payment_id: string | null; join_token: string; meeting_id: string | null; admin_note: string; reminded_at: string | null; created_at: string; updated_at: string
}

/** ?now is the current time. A slot is taken by a paid booking or a hold that has not run out. */
const ACTIVE = (now: string) => `(b.status IN ('pending','confirmed','completed') OR (b.status = 'held' AND b.hold_expires_at > ${now}))`

export type Slot = { startsAt: string }
export type Rule = { weekday: number; start_min: number }
export type Block = { id: string; first_day: string; last_day: string; note: string }

export const listRules = (db: D1) => all<Rule>(db, `SELECT weekday, start_min FROM availability_rule ORDER BY weekday, start_min`)
export const listBlocks = (db: D1) => all<Block>(db, `SELECT * FROM availability_block WHERE last_day >= ?1 ORDER BY first_day`, localDay(new Date()))

/** Every time that can be booked, worked out in UK time so summer time moves the clock, not the appointment. */
export async function openSlots(db: D1, now = new Date(), settings?: Settings): Promise<Slot[]> {
  const s = settings ?? (await getSettings(db))
  const [rules, blocks] = await Promise.all([listRules(db), listBlocks(db)])
  const earliest = now.getTime() + s.noticeHours * 60 * MIN
  const today = localDay(now)
  const busy = await all<{ starts_at: string; blocked_until: string }>(db, `SELECT b.starts_at, b.blocked_until FROM booking b WHERE b.blocked_until > ?1 AND ${ACTIVE("?1")}`, iso(now))
  const out: Slot[] = []
  for (let i = 0; i <= s.horizonDays; i++) {
    const day = addDays(today, i)
    if (blocks.some((b) => b.first_day <= day && day <= b.last_day)) continue
    for (const rule of rules) {
      if (rule.weekday !== weekdayOf(day)) continue
      const start = zonedToUtc(day, rule.start_min)
      if (!start || start.getTime() < earliest) continue
      const from = iso(start), to = iso(start.getTime() + (s.sessionMinutes + s.bufferMinutes) * MIN)
      if (!busy.some((b) => b.starts_at < to && b.blocked_until > from)) out.push({ startsAt: from })
    }
  }
  return out
}

export type HoldResult = { ok: true; bookingId: string; paymentId: string; clientSecret: string; amount: number; holdExpiresAt: string } | { ok: false; reason: "taken" | "closed" }

/** Holds a slot for 15 minutes and starts its payment. One conditional write decides who gets the slot. */
export async function requestBooking(db: D1, stripe: Stripe, input: { attendance: Attendance; startsAt: string; name: string; email: string; timezone: string }, now = new Date()): Promise<HoldResult> {
  const s = await getSettings(db)
  const price = input.attendance === "couple" ? s.priceCouple : s.priceIndividual
  if (!price) return { ok: false, reason: "closed" }
  if (!(await openSlots(db, now, s)).some((slot) => slot.startsAt === input.startsAt)) return { ok: false, reason: "taken" }
  const start = new Date(input.startsAt).getTime()
  const id = newId("bk")
  const holdExpiresAt = iso(now.getTime() + HOLD_MINUTES * MIN)
  const blocked = iso(start + (s.sessionMinutes + s.bufferMinutes) * MIN)
  const won = await run(db,
    `INSERT INTO booking (id, attendance, name, email, timezone, starts_at, ends_at, blocked_until, status, hold_expires_at, price, join_token, created_at, updated_at)
     SELECT ?1,?2,?3,?4,?5,?6,?7,?8,'held',?9,?10,?11,?12,?12
      WHERE NOT EXISTS (SELECT 1 FROM booking b WHERE b.starts_at < ?8 AND b.blocked_until > ?6 AND ${ACTIVE("?12")})`,
    id, input.attendance, input.name, input.email, input.timezone, input.startsAt, iso(start + s.sessionMinutes * MIN), blocked, holdExpiresAt, price, randomToken(), iso(now))
  if (!won) return { ok: false, reason: "taken" }
  try {
    const { paymentId, clientSecret } = await startPayment(db, stripe, { purpose: "session", refId: id, amount: price, email: input.email, name: input.name, description: "Counselling session with Sunnah Consultations" })
    await run(db, `UPDATE booking SET payment_id = ?2 WHERE id = ?1`, id, paymentId)
    return { ok: true, bookingId: id, paymentId, clientSecret, amount: price, holdExpiresAt }
  } catch (error) {
    await run(db, `UPDATE booking SET status = 'expired' WHERE id = ?1`, id)
    throw error
  }
}

/** Paid: the booking waits for Abu Ibrahim. If the hold ran out and someone else took the time, the money goes back. */
export async function fulfilBooking(db: D1, payment: Payment, site: Site): Promise<void> {
  const booking = await getBooking(db, payment.ref_id)
  if (!booking) throw new Error(`Payment ${payment.id} has no booking`)
  const { adminNotifyEmail } = await getSettings(db)
  const now = iso()
  const when = whenText(booking.starts_at, booking.timezone)
  await db.batch([
    db.prepare(`UPDATE booking SET status = 'pending', hold_expires_at = NULL, payment_id = ?2, updated_at = ?3 WHERE id = ?1 AND status IN ('held','expired') AND starts_at > ?3
        AND NOT EXISTS (SELECT 1 FROM booking b WHERE b.id <> ?1 AND b.starts_at < booking.blocked_until AND b.blocked_until > booking.starts_at AND ${ACTIVE("?3")})`).bind(booking.id, payment.id, now),
    markPaid(db, payment.id),
    db.prepare(`UPDATE payment SET refund_due = amount, refund_reason = 'The time was no longer available' WHERE id = ?1 AND refund_due = 0 AND EXISTS (SELECT 1 FROM booking WHERE id = ?2 AND status IN ('held','expired'))`).bind(payment.id, booking.id),
  ])
  const after = (await getBooking(db, booking.id)) as Booking
  if (after.status === "pending") {
    await emailInsert(db, { to: booking.email, kind: "booking", subject: "We’ve received your booking request", dedupeKey: `booking:${booking.id}`, content: { heading: "Your request has been received.", paragraphs: [`Assalamu alaykum ${booking.name},`, "Thank you. Your payment has been taken and your request is waiting to be confirmed. We’ll email you a private link as soon as it is. If the time can’t be confirmed, you will be refunded in full."], rows: [["When", when], ["Attending", booking.attendance === "couple" ? "Couple" : "Individual"], ["Paid", gbp(payment.amount)]] } }).run()
    if (adminNotifyEmail) await emailInsert(db, { to: adminNotifyEmail, kind: "admin", subject: "A counselling request needs confirming", dedupeKey: `booking-admin:${booking.id}`, content: { heading: "A counselling request needs confirming", rows: [["Client", booking.name], ["When", whenText(booking.starts_at)], ["Attending", booking.attendance === "couple" ? "Couple" : "Individual"]], action: { label: "Open the request", url: `${site.adminUrl}/bookings/${booking.id}` } } }).run()
  } else if (after.status === "held" || after.status === "expired") {
    await run(db, `UPDATE booking SET status = 'expired' WHERE id = ?1`, booking.id)
    await emailInsert(db, { to: booking.email, kind: "booking", subject: "That time was taken, so we’ve refunded you", dedupeKey: `booking-late:${booking.id}`, content: { heading: "That time is no longer available.", paragraphs: [`Assalamu alaykum ${booking.name},`, "Your payment arrived after the time had been given to someone else. We’ve refunded you in full. We’re sorry about this. Please choose another time."], action: { label: "Choose another time", url: `${site.url}/counselling` } } }).run()
  }
}

export const getBooking = (db: D1, id: string) => one<Booking>(db, `SELECT * FROM booking WHERE id = ?1`, id)
export const bookingByToken = (db: D1, token: string) => one<Booking>(db, `SELECT * FROM booking WHERE join_token = ?1 AND status IN ('confirmed','completed')`, token)

export async function confirmBooking(db: D1, id: string, site: Site): Promise<boolean> {
  if (!(await run(db, `UPDATE booking SET status = 'confirmed', updated_at = ?2 WHERE id = ?1 AND status = 'pending'`, id, iso()))) return false
  const b = (await getBooking(db, id)) as Booking
  await emailInsert(db, { to: b.email, kind: "booking", subject: "Your counselling session is confirmed", dedupeKey: `booking-confirmed:${id}`, content: { heading: "Your session is confirmed.", paragraphs: [`Assalamu alaykum ${b.name},`, "Use the private link below to join your video call. It opens 10 minutes before the start. Please keep the link to yourself. Calls are never recorded."], rows: [["When", whenText(b.starts_at, b.timezone)], ...(zoneName(b.starts_at, b.timezone) !== zoneName(b.starts_at) ? [["UK time", whenText(b.starts_at)] as [string, string]] : [])], action: { label: "Open your private room", url: `${site.url}/call/${b.join_token}` } } }).run()
  return true
}

/** Declining always refunds in full. Cancelling refunds unless the admin says otherwise. */
export async function closeBooking(db: D1, stripe: Stripe, id: string, as: "declined" | "cancelled", refund: boolean, site: Site): Promise<boolean> {
  const giveBack = as === "declined" || refund
  const from = as === "declined" ? "'pending'" : "'pending','confirmed'"
  const at = iso()
  const [closed] = await db.batch([
    db.prepare(`UPDATE booking SET status = ?2, updated_at = ?3 WHERE id = ?1 AND status IN (${from})`).bind(id, as, at),
    ...(giveBack ? [db.prepare(`UPDATE payment SET refund_due = amount, refund_reason = ?2 WHERE id = (SELECT payment_id FROM booking WHERE id = ?1 AND status = ?3 AND updated_at = ?4)`).bind(id, as === "declined" ? "Session declined" : "Session cancelled", as, at)] : []),
  ])
  if (!closed.meta.changes) return false
  const b = (await getBooking(db, id)) as Booking
  await emailInsert(db, { to: b.email, kind: "booking", subject: as === "declined" ? "We couldn’t confirm your session" : "Your session has been cancelled", dedupeKey: `booking-closed:${id}`, content: { heading: as === "declined" ? "We couldn’t confirm that time." : "Your session has been cancelled.", paragraphs: [`Assalamu alaykum ${b.name},`, `Your session on ${whenText(b.starts_at, b.timezone)} will not go ahead.`, ...(giveBack ? ["We’ve refunded you in full. It can take 5 to 10 working days to reach your account."] : [])], action: { label: "Choose another time", url: `${site.url}/counselling` } } }).run()
  if (giveBack && b.payment_id) await payRefundDue(db, stripe, b.payment_id)
  return true
}

export const completeBooking = async (db: D1, id: string) => Boolean(await run(db, `UPDATE booking SET status = 'completed', updated_at = ?2 WHERE id = ?1 AND status = 'confirmed' AND starts_at < ?2`, id, iso()))

/** Whether the room is open: from 10 minutes before the start until 30 minutes after the end. */
export const callOpen = (b: Booking, now = Date.now()) => b.status === "confirmed" && now >= new Date(b.starts_at).getTime() - 10 * MIN && now <= new Date(b.ends_at).getTime() + 30 * MIN

/** The visitor went back to pick another time. Only an unpaid hold can be let go. */
export async function releaseHold(db: D1, stripe: Stripe, paymentId: string): Promise<void> {
  const p = await one<{ intent_id: string | null; ref_id: string }>(db, `SELECT intent_id, ref_id FROM payment WHERE id = ?1 AND purpose = 'session' AND status = 'pending'`, paymentId)
  if (!p?.intent_id) return
  // Stripe refuses to cancel a payment that has gone through, which keeps the booking.
  await stripe.cancelIntent(p.intent_id)
  await db.batch([
    db.prepare(`UPDATE payment SET status = 'cancelled' WHERE id = ?1 AND status = 'pending'`).bind(paymentId),
    db.prepare(`UPDATE booking SET status = 'expired' WHERE id = ?1 AND status = 'held'`).bind(p.ref_id),
  ])
}
