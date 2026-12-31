import { whenText } from "@sc/shared"
import { announceClasses, runCampaigns } from "./audience.ts"
import type { Booking } from "./bookings.ts"
import type { LiveClass, Registration } from "./classes.ts"
import { all, iso, run, type D1 } from "./client.ts"
import { emailInsert, flushEmails, type EmailConfig } from "./email.ts"
import { pruneLimits } from "./limits.ts"
import { retryRefunds, type Site } from "./payments.ts"
import type { Stripe } from "./stripe.ts"

/** Releases unpaid holds and closes their Stripe payments, so a forgotten tab cannot pay hours later. */
export async function expireHolds(db: D1, stripe: Stripe | null, now = Date.now()): Promise<number> {
  // A few minutes' grace, because a card check may still be finishing.
  const cutoff = iso(now - 5 * 60_000)
  const stale = await all<{ id: string; intent: string | null }>(db,
    `SELECT b.id, p.intent_id AS intent FROM booking b LEFT JOIN payment p ON p.id = b.payment_id AND p.status = 'pending' WHERE b.status = 'held' AND b.hold_expires_at < ?1
     UNION ALL SELECT r.id, p.intent_id FROM class_registration r LEFT JOIN payment p ON p.id = r.payment_id AND p.status = 'pending' WHERE r.status = 'held' AND r.hold_expires_at < ?1 LIMIT 50`, cutoff)
  for (const row of stale) {
    if (row.intent && stripe) {
      try {
        await stripe.cancelIntent(row.intent)
        await run(db, `UPDATE payment SET status = 'cancelled' WHERE intent_id = ?1 AND status = 'pending'`, row.intent)
      } catch (error) {
        // Paid or being paid: the webhook decides what happens to it.
        console.warn(JSON.stringify({ message: "hold not cancelled", id: row.id, error: String((error as Error).message) }))
      }
    }
    await run(db, `UPDATE ${row.id.startsWith("bk_") ? "booking" : "class_registration"} SET status = 'expired' WHERE id = ?1 AND status = 'held'`, row.id)
  }
  return stale.length
}

export async function sendReminders(db: D1, site: Site, now = Date.now()): Promise<number> {
  const soon = iso(now + 60 * 60_000), at = iso(now)
  let n = 0
  for (const c of await all<LiveClass>(db, `SELECT * FROM live_class WHERE status IN ('scheduled','live') AND remind = 1 AND reminded_at IS NULL AND starts_at BETWEEN ?1 AND ?2`, at, soon)) {
    const people = await all<Registration>(db, `SELECT * FROM class_registration WHERE class_id = ?1 AND status = 'registered'`, c.id)
    for (let i = 0; i < people.length; i += 40) {
      await db.batch(people.slice(i, i + 40).map((p) => emailInsert(db, { to: p.email, kind: "reminder", subject: `Starting soon: ${c.title}`, dedupeKey: `class-reminder:${p.id}:${c.starts_at}`, content: { heading: "Your class starts within the hour.", paragraphs: [`Assalamu alaykum ${p.name},`, `“${c.title}” starts soon.`], rows: [["When", whenText(c.starts_at as string)]], action: { label: "Open the class", url: `${site.url}/live/${p.join_token}` } } })))
    }
    await run(db, `UPDATE live_class SET reminded_at = ?2 WHERE id = ?1`, c.id, at)
    n += people.length
  }
  for (const b of await all<Booking>(db, `SELECT * FROM booking WHERE status = 'confirmed' AND reminded_at IS NULL AND starts_at BETWEEN ?1 AND ?2`, at, soon)) {
    await db.batch([
      emailInsert(db, { to: b.email, kind: "reminder", subject: "Your session starts soon", dedupeKey: `booking-reminder:${b.id}`, content: { heading: "Your session starts within the hour.", paragraphs: [`Assalamu alaykum ${b.name},`], rows: [["When", whenText(b.starts_at, b.timezone)]], action: { label: "Open your private room", url: `${site.url}/call/${b.join_token}` } } }),
      db.prepare(`UPDATE booking SET reminded_at = ?2 WHERE id = ?1`).bind(b.id, at),
    ])
    n++
  }
  return n
}

/** Tells everyone registered that the class is live now. Each person hears once for each time it starts. */
export async function sendStarted(db: D1, site: Site): Promise<number> {
  const people = await all<Registration & { title: string; started_at: string }>(db,
    `SELECT r.*, c.title, c.started_at FROM live_class c JOIN class_registration r ON r.class_id = c.id AND r.status = 'registered'
      WHERE c.status = 'live' AND c.remind = 1 AND NOT EXISTS (SELECT 1 FROM email_log e WHERE e.dedupe_key = 'class-live:' || r.id || ':' || c.started_at) LIMIT 500`)
  for (let i = 0; i < people.length; i += 40) {
    await db.batch(people.slice(i, i + 40).map((p) => emailInsert(db, { to: p.email, kind: "reminder", subject: `Live now: ${p.title}`, dedupeKey: `class-live:${p.id}:${p.started_at}`, content: { heading: "Your class has started.", paragraphs: [`Assalamu alaykum ${p.name},`, `“${p.title}” is live now.`], action: { label: "Join the class", url: `${site.url}/live/${p.join_token}` } } })))
  }
  return people.length
}

/** Three days after a book was bought or posted, asks what they thought of it. */
export async function sendReviewRequests(db: D1, site: Site, now = Date.now()): Promise<number> {
  const due = iso(now - 3 * 86_400_000), old = iso(now - 30 * 86_400_000)
  const rows = await all<{ id: string; email: string; name: string; title: string; slug: string }>(db,
    `SELECT o.id, o.email, o.name, b.title, b.slug FROM customer_order o JOIN order_item i ON i.order_id = o.id AND i.revoked_at IS NULL JOIN book b ON b.id = i.book_id AND b.status = 'published'
      WHERE o.status <> 'refunded' AND CASE WHEN i.format = 'digital' THEN o.created_at ELSE o.shipped_at END BETWEEN ?1 AND ?2
        AND NOT EXISTS (SELECT 1 FROM review r WHERE r.book_id = b.id AND r.customer_id = o.customer_id)
        AND NOT EXISTS (SELECT 1 FROM email_log e WHERE e.dedupe_key = 'review-request:' || o.id) ORDER BY o.created_at LIMIT 100`, old, due)
  const orders = new Map<string, typeof rows>()
  for (const r of rows) orders.set(r.id, [...(orders.get(r.id) ?? []), r])
  for (const [id, books] of orders) {
    await emailInsert(db, { to: books[0].email, kind: "review", subject: "What did you think of your book?", dedupeKey: `review-request:${id}`, content: { heading: "What did you think?", paragraphs: [`Assalamu alaykum ${books[0].name},`, "If you have a moment, a short review helps other readers.", ...books.map((b) => `${b.title}: ${site.url}/books/${b.slug}#reviews`)], action: { label: "Write a review", url: `${site.url}/books/${books[0].slug}#reviews` } } }).run()
  }
  return orders.size
}

export type JobReport = Record<string, unknown>

/** Everything that runs on the clock. One failing job is reported and never stops the others. */
export async function runJobs(db: D1, deps: { stripe: Stripe | null; email: EmailConfig; site: Site; extra?: Record<string, () => Promise<unknown>> }): Promise<JobReport> {
  const report: JobReport = {}
  const jobs: Record<string, () => Promise<unknown>> = {
    holds: () => expireHolds(db, deps.stripe),
    refunds: async () => (deps.stripe ? retryRefunds(db, deps.stripe) : 0),
    reminders: () => sendReminders(db, deps.site),
    started: () => sendStarted(db, deps.site),
    announcements: () => announceClasses(db, deps.site),
    campaigns: () => runCampaigns(db, deps.site),
    reviews: () => sendReviewRequests(db, deps.site),
    limits: () => pruneLimits(db),
    ...deps.extra,
    emails: () => flushEmails(db, deps.email, 200),
  }
  for (const [name, job] of Object.entries(jobs)) {
    try {
      report[name] = await job()
    } catch (error) {
      report[name] = `failed: ${String((error as Error).message).slice(0, 200)}`
      console.error(JSON.stringify({ message: "job failed", job: name, error: String(error) }))
    }
  }
  return report
}
