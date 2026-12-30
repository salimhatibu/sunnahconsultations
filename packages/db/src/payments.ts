import { newId } from "@sc/shared"
import { all, iso, one, run, type D1 } from "./client.ts"
import type { Stripe, StripeIntent } from "./stripe.ts"
import { fulfilBooks, revokeOrder } from "./orders.ts"
import { fulfilBooking } from "./bookings.ts"
import { fulfilRegistration } from "./classes.ts"

export type Purpose = "books" | "session" | "class"
export type Payment = {
  id: string; purpose: Purpose; ref_id: string; intent_id: string | null; customer_id: string | null; email: string; name: string
  amount: number; currency: string; snapshot: string; status: "pending" | "succeeded" | "cancelled" | "partially_refunded" | "refunded"
  refunded_amount: number; refund_due: number; refund_reason: string | null; problem: string | null; created_at: string; paid_at: string | null
}
export type Site = { url: string; adminUrl: string }

export const getPayment = (db: D1, id: string) => one<Payment>(db, `SELECT * FROM payment WHERE id = ?1`, id)
const byIntent = (db: D1, intentId: string) => one<Payment>(db, `SELECT * FROM payment WHERE intent_id = ?1`, intentId)

/** Records what is being bought, then asks Stripe for a payment. The amount always comes from the database, never the browser. */
export async function startPayment(db: D1, stripe: Stripe, input: {
  purpose: Purpose; refId: string; amount: number; email: string; name: string; customerId?: string; description: string; snapshot?: unknown
}): Promise<{ paymentId: string; clientSecret: string }> {
  const id = newId("pay")
  await run(db,
    `INSERT INTO payment (id, purpose, ref_id, customer_id, email, name, amount, snapshot, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)`,
    id, input.purpose, input.refId, input.customerId ?? null, input.email, input.name, input.amount, JSON.stringify(input.snapshot ?? {}), iso())
  const intent = await stripe.createIntent({ amount: input.amount, email: input.email, description: input.description, metadata: { payment_id: id, purpose: input.purpose }, key: id })
  await run(db, `UPDATE payment SET intent_id = ?2 WHERE id = ?1`, id, intent.id)
  if (!intent.client_secret) throw new Error("Stripe returned no client secret.")
  return { paymentId: id, clientSecret: intent.client_secret }
}

export type Settled = { state: "unknown" | "waiting" | "mismatch" | "paid" | "refunding"; payment: Payment | null }

/**
 * Brings one payment up to date with Stripe. Called by the webhook and by the
 * page the buyer returns to, in any order and any number of times: the state
 * comes from Stripe itself, and each fulfilment can only happen once.
 */
export async function settleIntent(db: D1, stripe: Stripe, intentId: string, site: Site): Promise<Settled> {
  const intent = await stripe.getIntent(intentId)
  let payment = await byIntent(db, intentId)
  if (!payment && intent.metadata?.payment_id) {
    // The webhook can overtake our own note of the intent id.
    await run(db, `UPDATE payment SET intent_id = ?2 WHERE id = ?1 AND intent_id IS NULL`, intent.metadata.payment_id, intentId)
    payment = await byIntent(db, intentId)
  }
  if (!payment) return { state: "unknown", payment: null }
  if (intent.status === "canceled") {
    await run(db, `UPDATE payment SET status = 'cancelled' WHERE id = ?1 AND status = 'pending'`, payment.id)
    return { state: "waiting", payment: await getPayment(db, payment.id) }
  }
  if (intent.status !== "succeeded") return { state: "waiting", payment }
  if (!matches(intent, payment)) {
    await run(db, `UPDATE payment SET problem = ?2 WHERE id = ?1`, payment.id, `Stripe took ${intent.amount_received} ${intent.currency}, expected ${payment.amount} ${payment.currency}`)
    return { state: "mismatch", payment: await getPayment(db, payment.id) }
  }
  if (payment.status === "pending" || payment.status === "cancelled") {
    if (payment.purpose === "books") await fulfilBooks(db, payment, site)
    else if (payment.purpose === "session") await fulfilBooking(db, payment, site)
    else await fulfilRegistration(db, payment, site)
  }
  await payRefundDue(db, stripe, payment.id)
  payment = await getPayment(db, payment.id)
  return { state: payment && payment.refund_due > 0 ? "refunding" : "paid", payment }
}

const matches = (intent: StripeIntent, payment: Payment) =>
  intent.amount_received === payment.amount && intent.currency === payment.currency && intent.metadata?.payment_id === payment.id

/** The write that marks a payment paid. Goes in the same batch as whatever it pays for. */
export const markPaid = (db: D1, id: string) =>
  db.prepare(`UPDATE payment SET status = 'succeeded', paid_at = ?2 WHERE id = ?1 AND status IN ('pending','cancelled')`).bind(id, iso())

/**
 * Sends back what is owed. `refund_due` is the running total that should have
 * been returned, so a crash or a repeat never refunds twice: the key given to
 * Stripe is the total, and the ledger is then read back from Stripe.
 */
export async function payRefundDue(db: D1, stripe: Stripe, paymentId: string): Promise<boolean> {
  const p = await getPayment(db, paymentId)
  if (!p?.intent_id || p.refund_due <= p.refunded_amount) return true
  try {
    await stripe.refund({ intentId: p.intent_id, amount: p.refund_due - p.refunded_amount, key: `${p.id}:${p.refund_due}` })
  } catch (error) {
    await run(db, `UPDATE payment SET problem = ?2 WHERE id = ?1`, p.id, `Refund not accepted: ${String((error as Error).message).slice(0, 200)}`)
    // It may already have been refunded in Stripe's dashboard; reading back settles that.
    await syncRefunds(db, stripe, p.intent_id).catch(() => {})
    return ((await getPayment(db, paymentId))?.refunded_amount ?? 0) >= p.refund_due
  }
  await syncRefunds(db, stripe, p.intent_id)
  return true
}

/** Copies Stripe's refunds into the ledger. A full refund always removes reading access. */
export async function syncRefunds(db: D1, stripe: Stripe, intentId: string): Promise<void> {
  const payment = await byIntent(db, intentId)
  if (!payment) return
  const refunds = await stripe.listRefunds(intentId)
  if (refunds.length) {
    await db.batch(refunds.map((r) => db.prepare(
      `INSERT INTO refund (id, payment_id, amount, status, reason, created_at) VALUES (?1,?2,?3,?4,?5,?6) ON CONFLICT(id) DO UPDATE SET status = ?4`
    ).bind(r.id, payment.id, r.amount, r.status ?? "pending", payment.refund_reason ?? r.reason, iso(r.created * 1000))))
  }
  const total = refunds.filter((r) => r.status !== "failed" && r.status !== "canceled").reduce((sum, r) => sum + r.amount, 0)
  const status = total >= payment.amount ? "refunded" : total > 0 ? "partially_refunded" : "succeeded"
  await run(db, `UPDATE payment SET refunded_amount = ?2, status = ?3, refund_due = MAX(refund_due, ?2), problem = CASE WHEN ?2 >= refund_due THEN NULL ELSE problem END
     WHERE id = ?1 AND status <> 'pending'`, payment.id, total, status)
  if (payment.purpose === "books") {
    await run(db, `UPDATE customer_order SET status = ?2 WHERE payment_id = ?1`, payment.id, status === "succeeded" ? "paid" : status)
    if (status === "refunded") await revokeOrder(db, payment.id)
  }
}

/** For the scheduled job: refunds that Stripe has not accepted yet. */
export async function retryRefunds(db: D1, stripe: Stripe): Promise<number> {
  const due = await all<{ id: string }>(db, `SELECT id FROM payment WHERE refund_due > refunded_amount AND intent_id IS NOT NULL AND status <> 'pending' ORDER BY created_at LIMIT 20`)
  for (const { id } of due) await payRefundDue(db, stripe, id)
  return due.length
}

/** True the first time an event id is seen. Call after handling it, so a failure is retried. */
export const eventSeen = async (db: D1, id: string) => Boolean(await one(db, `SELECT 1 AS x FROM webhook_event WHERE id = ?1`, id))
export const recordEvent = (db: D1, id: string, source: string, type: string) =>
  run(db, `INSERT INTO webhook_event (id, source, type, received_at) VALUES (?1,?2,?3,?4) ON CONFLICT(id) DO NOTHING`, id, source, type, iso())
