import { gbp, newId, whenText } from "@sc/shared"
import { all, iso, isUniqueError, one, run, type D1 } from "./client.ts"
import { randomToken } from "./crypto.ts"
import { emailInsert, type OutgoingEmail } from "./email.ts"
import { markPaid, payRefundDue, startPayment, type Payment, type Site } from "./payments.ts"
import type { Stripe } from "./stripe.ts"

const HOLD = 15 * 60_000
export type LiveClass = {
  id: string; slug: string; title: string; summary: string; description: string; poster_key: string | null; starts_at: string | null; duration_min: number
  status: "draft" | "announced" | "scheduled" | "live" | "ended" | "cancelled"; access: "open" | "closed"; seat_limit: number | null; price: number
  email_on_publish: number; remind: number; announced_at: string | null; reminded_at: string | null; is_sample: number
  meeting_id: string | null; rtk_recording_id: string | null; started_at: string | null; ended_at: string | null; created_at: string; updated_at: string
  taken: number
}
export type Registration = { id: string; class_id: string; name: string; email: string; status: "held" | "registered" | "expired" | "cancelled"; hold_expires_at: string | null; price: number; payment_id: string | null; join_token: string; joined_at: string | null; created_at: string }

const TAKEN = (now: string) => `(SELECT COUNT(*) FROM class_registration r WHERE r.class_id = c.id AND (r.status = 'registered' OR (r.status = 'held' AND r.hold_expires_at > ${now})))`
const SELECT = `SELECT c.*, ${TAKEN("?1")} AS taken FROM live_class c`

export const upcomingClasses = (db: D1) => all<LiveClass>(db, `${SELECT} WHERE c.status IN ('announced','scheduled','live') ORDER BY c.status <> 'live', c.starts_at IS NULL, c.starts_at, c.created_at`, iso())
export const classBySlug = (db: D1, slug: string) => one<LiveClass>(db, `${SELECT} WHERE c.slug = ?2 AND c.status NOT IN ('draft')`, iso(), slug)
export const getClass = (db: D1, id: string) => one<LiveClass>(db, `${SELECT} WHERE c.id = ?2`, iso(), id)
export const registrationByToken = (db: D1, token: string) => one<Registration>(db, `SELECT * FROM class_registration WHERE join_token = ?1 AND status = 'registered'`, token)

/** Open for new people: published with a date, registration open, not over. */
export const canRegister = (c: LiveClass, now = Date.now()) =>
  c.access === "open" && c.starts_at !== null && (c.status === "live" || (c.status === "scheduled" && new Date(c.starts_at).getTime() + c.duration_min * 60_000 > now))

const ticket = (c: LiveClass, r: { id: string; name: string; email: string; join_token: string }, site: Site, resend = false): OutgoingEmail => ({
  to: r.email, kind: "class", subject: `You’re registered: ${c.title}`, dedupeKey: resend ? `ticket-again:${r.id}:${Math.floor(Date.now() / 600_000)}` : `ticket:${r.id}`,
  content: { heading: "You’re registered.", paragraphs: [`Assalamu alaykum ${r.name},`, `This is your personal link for “${c.title}”. Please don’t share it.`], rows: [["When", c.starts_at ? whenText(c.starts_at) : "To be announced"], ...(c.price ? [["Paid", gbp(c.price)] as [string, string]] : [])], action: { label: "Open the class", url: `${site.url}/live/${r.join_token}` } },
})

export type RegisterResult =
  | { state: "registered"; token: string }
  | { state: "already" | "full" | "closed" }
  | { state: "pay"; paymentId: string; clientSecret: string; amount: number }

/** Takes a seat if there is one. Someone already registered is only ever sent their link by email. */
export async function registerForClass(db: D1, stripe: Stripe | null, classId: string, person: { name: string; email: string }, site: Site): Promise<RegisterResult> {
  const c = await getClass(db, classId)
  if (!c || !canRegister(c)) return { state: "closed" }
  const existing = await one<Registration>(db, `SELECT * FROM class_registration WHERE class_id = ?1 AND email = ?2 AND status = 'registered'`, classId, person.email)
  if (existing) {
    await emailInsert(db, ticket(c, existing, site, true)).run()
    return { state: "already" }
  }
  const paid = c.price > 0
  if (paid && !stripe) return { state: "closed" }
  const r = { id: newId("reg"), join_token: randomToken(), ...person }
  const now = Date.now()
  // Trying again replaces your own unfinished hold instead of taking a second seat.
  if (paid) await run(db, `UPDATE class_registration SET status = 'expired' WHERE class_id = ?1 AND email = ?2 AND status = 'held'`, classId, person.email)
  try {
    const won = await run(db,
      `INSERT INTO class_registration (id, class_id, name, email, status, hold_expires_at, price, join_token, created_at)
       SELECT ?2, c.id, ?3, ?4, ?5, ?6, c.price, ?7, ?1 FROM live_class c
        WHERE c.id = ?8 AND c.price = ?9 AND c.access = 'open' AND c.status IN ('scheduled','live') AND (c.seat_limit IS NULL OR ${TAKEN("?1")} < c.seat_limit)`,
      iso(now), r.id, r.name, r.email, paid ? "held" : "registered", paid ? iso(now + HOLD) : null, r.join_token, classId, c.price)
    if (!won) return { state: "full" }
  } catch (error) {
    if (isUniqueError(error)) return { state: "already" }
    throw error
  }
  if (!paid) {
    await emailInsert(db, ticket(c, r, site)).run()
    return { state: "registered", token: r.join_token }
  }
  try {
    const { paymentId, clientSecret } = await startPayment(db, stripe as Stripe, { purpose: "class", refId: r.id, amount: c.price, email: r.email, name: r.name, description: `Live class: ${c.title}` })
    await run(db, `UPDATE class_registration SET payment_id = ?2 WHERE id = ?1`, r.id, paymentId)
    return { state: "pay", paymentId, clientSecret, amount: c.price }
  } catch (error) {
    await run(db, `UPDATE class_registration SET status = 'expired' WHERE id = ?1`, r.id)
    throw error
  }
}

export async function fulfilRegistration(db: D1, payment: Payment, site: Site): Promise<void> {
  const reg = await one<Registration>(db, `SELECT * FROM class_registration WHERE id = ?1`, payment.ref_id)
  const c = reg && (await getClass(db, reg.class_id))
  if (!reg || !c) throw new Error(`Payment ${payment.id} has no registration`)
  const now = iso()
  await db.batch([
    db.prepare(`UPDATE class_registration SET status = 'registered', hold_expires_at = NULL, payment_id = ?2 WHERE id = ?3 AND status IN ('held','expired')
        AND NOT EXISTS (SELECT 1 FROM class_registration o WHERE o.class_id = ?4 AND o.email = ?5 AND o.status = 'registered')
        AND EXISTS (SELECT 1 FROM live_class c WHERE c.id = ?4 AND c.status IN ('scheduled','live') AND (c.seat_limit IS NULL OR ${TAKEN("?1")} - (class_registration.status = 'held' AND class_registration.hold_expires_at > ?1) < c.seat_limit))`)
      .bind(now, payment.id, reg.id, c.id, reg.email),
    markPaid(db, payment.id),
    db.prepare(`UPDATE payment SET refund_due = amount, refund_reason = 'No seat was available' WHERE id = ?1 AND refund_due = 0 AND EXISTS (SELECT 1 FROM class_registration WHERE id = ?2 AND status IN ('held','expired'))`).bind(payment.id, reg.id),
  ])
  const after = await one<Registration>(db, `SELECT * FROM class_registration WHERE id = ?1`, reg.id)
  if (after?.status === "registered") await emailInsert(db, ticket(c, reg, site)).run()
  else if (after && after.status !== "cancelled") {
    await run(db, `UPDATE class_registration SET status = 'expired' WHERE id = ?1`, reg.id)
    await emailInsert(db, { to: reg.email, kind: "class", subject: "We’ve refunded your class payment", dedupeKey: `class-late:${reg.id}`, content: { heading: "We couldn’t register you.", paragraphs: [`Assalamu alaykum ${reg.name},`, `Your payment for “${c.title}” arrived after your seat was released, or you were already registered. We’ve refunded you in full.`] } }).run()
  }
}

/** Calls a class off: everyone is told, and everyone who paid is refunded. */
export async function cancelClass(db: D1, stripe: Stripe | null, id: string): Promise<boolean> {
  const c = await getClass(db, id)
  if (!c || !(await run(db, `UPDATE live_class SET status = 'cancelled', updated_at = ?2 WHERE id = ?1 AND status IN ('announced','scheduled')`, id, iso()))) return false
  const people = await all<Registration>(db, `SELECT * FROM class_registration WHERE class_id = ?1 AND status = 'registered'`, id)
  await run(db, `UPDATE payment SET refund_due = amount, refund_reason = 'Class cancelled' WHERE id IN (SELECT payment_id FROM class_registration WHERE class_id = ?1 AND status = 'registered' AND payment_id IS NOT NULL)`, id)
  for (let i = 0; i < people.length; i += 40) {
    await db.batch(people.slice(i, i + 40).flatMap((p) => [
      db.prepare(`UPDATE class_registration SET status = 'cancelled' WHERE id = ?1`).bind(p.id),
      emailInsert(db, { to: p.email, kind: "class", subject: `Class cancelled: ${c.title}`, dedupeKey: `class-cancelled:${p.id}`, content: { heading: "This class has been cancelled.", paragraphs: [`Assalamu alaykum ${p.name},`, `“${c.title}” will not go ahead.`, ...(p.payment_id ? ["We’ve refunded you in full."] : [])] } }),
    ]))
  }
  if (stripe) for (const p of people.slice(0, 20)) if (p.payment_id) await payRefundDue(db, stripe, p.payment_id)
  return true
}
