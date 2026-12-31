import { newId, sanitizeHtml, whenText } from "@sc/shared"
import { all, iso, one, run, type D1 } from "./client.ts"
import { randomToken, sha256 } from "./crypto.ts"
import { emailInsert, queueEmail } from "./email.ts"
import type { LiveClass } from "./classes.ts"
import type { Site } from "./payments.ts"

export type Subscriber = { id: string; email: string; name: string; source: string; status: "pending" | "active" | "unsubscribed"; unsubscribe_token: string; created_at: string; confirmed_at: string | null; unsubscribed_at: string | null }
export type Campaign = { id: string; subject: string; preview: string; body_html: string; status: "draft" | "scheduled" | "sending" | "sent"; send_at: string | null; sent_at: string | null; created_at: string; updated_at: string }

/** Asks someone to confirm. The answer is the same whether or not they are already on the list. */
export async function subscribe(db: D1, input: { email: string; name: string; source: string }, site: Site): Promise<void> {
  const token = randomToken()
  const row = await one<{ id: string }>(db,
    `INSERT INTO subscriber (id, email, name, source, confirm_hash, unsubscribe_token, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7)
     ON CONFLICT(email) DO UPDATE SET confirm_hash = ?5, status = 'pending', name = CASE WHEN ?3 = '' THEN name ELSE ?3 END WHERE status <> 'active' RETURNING id`,
    newId("sub"), input.email, input.name, input.source, await sha256(token), randomToken(), iso())
  if (!row) return
  await queueEmail(db, { to: input.email, kind: "subscribe", subject: "Please confirm your email updates", dedupeKey: `confirm:${row.id}:${Math.floor(Date.now() / 600_000)}`, content: { heading: "Confirm your email updates.", paragraphs: [`Assalamu alaykum${input.name ? ` ${input.name}` : ""},`, "Please confirm that you would like class dates and updates by email. If you didn’t ask for this, you can ignore it."], action: { label: "Yes, email me", url: `${site.url}/updates/confirm?token=${token}` } } })
}
export const confirmSubscriber = async (db: D1, token: string) =>
  Boolean(await run(db, `UPDATE subscriber SET status = 'active', confirmed_at = ?2, unsubscribed_at = NULL, confirm_hash = NULL WHERE confirm_hash = ?1 AND status = 'pending'`, await sha256(token), iso()))
export const unsubscribe = async (db: D1, token: string) => {
  await run(db, `UPDATE subscriber SET status = 'unsubscribed', unsubscribed_at = ?2, confirm_hash = NULL WHERE unsubscribe_token = ?1 AND status <> 'unsubscribed'`, token, iso())
  return Boolean(await one(db, `SELECT 1 AS x FROM subscriber WHERE unsubscribe_token = ?1`, token))
}

export const campaignContent = (c: Pick<Campaign, "subject" | "preview" | "body_html">, unsubscribeUrl: string, siteUrl: string) =>
  ({ heading: c.subject, preview: c.preview, html: sanitizeHtml(c.body_html).replace(/ (href|src)="\//g, ` $1="${siteUrl}/`), unsubscribeUrl, footer: "You’re receiving this because you asked for updates from Sunnah Consultations." })

/** Moves due newsletters along: queues a batch of recipients per run, then closes the newsletter when all have gone. */
export async function runCampaigns(db: D1, site: Site, perRun = 400): Promise<number> {
  let queued = 0
  await run(db, `UPDATE campaign SET status = 'sending', updated_at = ?1 WHERE status = 'scheduled' AND send_at <= ?1`, iso())
  for (const c of await all<Campaign>(db, `SELECT * FROM campaign WHERE status = 'sending'`)) {
    const people = await all<Subscriber>(db, `SELECT s.* FROM subscriber s WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM email_log e WHERE e.dedupe_key = 'campaign:' || ?1 || ':' || s.id) ORDER BY s.created_at LIMIT ?2`, c.id, perRun)
    for (let i = 0; i < people.length; i += 40) {
      await db.batch(people.slice(i, i + 40).map((p) => emailInsert(db, { to: p.email, kind: "campaign", subject: c.subject, campaignId: c.id, dedupeKey: `campaign:${c.id}:${p.id}`, content: campaignContent(c, `${site.url}/updates/unsubscribe?token=${p.unsubscribe_token}`, site.url) })))
    }
    queued += people.length
    if (!people.length) await run(db, `UPDATE campaign SET status = 'sent', sent_at = ?2 WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM email_log WHERE campaign_id = ?1 AND status IN ('queued','sending'))`, c.id, iso())
  }
  return queued
}

/** Tells confirmed subscribers about newly dated classes, once per class. */
export async function announceClasses(db: D1, site: Site): Promise<number> {
  let n = 0
  for (const c of await all<LiveClass>(db, `SELECT * FROM live_class WHERE status = 'scheduled' AND email_on_publish = 1 AND announced_at IS NULL AND starts_at > ?1`, iso())) {
    const people = await all<Subscriber>(db, `SELECT s.* FROM subscriber s WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM email_log e WHERE e.dedupe_key = 'announce:' || ?1 || ':' || s.id) LIMIT 400`, c.id)
    for (let i = 0; i < people.length; i += 40) {
      await db.batch(people.slice(i, i + 40).map((p) => emailInsert(db, { to: p.email, kind: "announcement", subject: `Registration is open: ${c.title}`, dedupeKey: `announce:${c.id}:${p.id}`, content: { heading: c.title, paragraphs: [c.summary].filter(Boolean), rows: [["When", whenText(c.starts_at as string)]], action: { label: "Register", url: `${site.url}/classes/${c.slug}` }, unsubscribeUrl: `${site.url}/updates/unsubscribe?token=${p.unsubscribe_token}` } })))
    }
    n += people.length
    if (people.length < 400) await run(db, `UPDATE live_class SET announced_at = ?2 WHERE id = ?1`, c.id, iso())
  }
  return n
}
