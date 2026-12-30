import { newId, renderEmail, type EmailContent } from "@sc/shared"
import { all, iso, run, type D1 } from "./client.ts"
import { hmac, safeEqual } from "./crypto.ts"

/**
 * Email goes through a queue table: the message is saved first, then sent.
 * While the site has no sending domain (`live` is false) nothing leaves except
 * to `testTo`; everything else is kept as "logged" and can be read in the admin.
 */
export type EmailConfig = { apiKey: string; from: string; replyTo?: string; live: boolean; testTo?: string }

export type OutgoingEmail = { to: string; subject: string; kind: string; content: EmailContent; dedupeKey?: string; campaignId?: string }

export function emailInsert(db: D1, mail: OutgoingEmail) {
  const { html, text } = renderEmail(mail.content)
  const headers = mail.content.unsubscribeUrl
    ? JSON.stringify({ "List-Unsubscribe": `<${mail.content.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" })
    : null
  return db.prepare(
    `INSERT INTO email_log (id, dedupe_key, kind, recipient, subject, html, text, headers, campaign_id, created_at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10) ON CONFLICT(dedupe_key) DO NOTHING`
  ).bind(newId("em"), mail.dedupeKey ?? null, mail.kind, mail.to, mail.subject.slice(0, 200), html, text, headers, mail.campaignId ?? null, iso())
}

export const queueEmail = async (db: D1, mail: OutgoingEmail) => void (await emailInsert(db, mail).run())

const MAX_ATTEMPTS = 5
type Row = { id: string; recipient: string; subject: string; html: string; text: string; headers: string | null; kind: string; attempts: number }

/** Sends what is waiting. Each message is claimed first, so two runs at once cannot send it twice. */
export async function flushEmails(db: D1, config: EmailConfig, limit = 50, now = Date.now()): Promise<{ sent: number; logged: number; failed: number }> {
  const totals = { sent: 0, logged: 0, failed: 0 }
  const rows = await all<Row>(db,
    `SELECT id, recipient, subject, html, text, headers, kind, attempts FROM email_log
      WHERE (status = 'queued' OR (status = 'sending' AND claimed_at < ?1)) AND html IS NOT NULL ORDER BY campaign_id IS NOT NULL, created_at LIMIT ?2`,
    iso(now - 10 * 60_000), limit)
  for (const row of rows) {
    const claimed = await run(db, `UPDATE email_log SET status = 'sending', claimed_at = ?2, attempts = attempts + 1
      WHERE id = ?1 AND attempts = ?3 AND status IN ('queued','sending')`, row.id, iso(now), row.attempts)
    if (!claimed) continue
    const allowed = config.apiKey && (config.live || (config.testTo && row.recipient === config.testTo.toLowerCase()))
    if (!allowed) {
      await run(db, `UPDATE email_log SET status = 'logged' WHERE id = ?1`, row.id)
      totals.logged++
      continue
    }
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${config.apiKey}`, "content-type": "application/json", "idempotency-key": row.id },
        body: JSON.stringify({ from: config.from, to: [row.recipient], subject: row.subject, html: row.html, text: row.text, ...(config.replyTo ? { reply_to: config.replyTo } : {}), ...(row.headers ? { headers: JSON.parse(row.headers) } : {}) }),
        signal: AbortSignal.timeout(15_000),
      })
      const reply = (await res.json().catch(() => ({}))) as { id?: string; message?: string }
      if (!res.ok) throw new Error(`Resend replied ${res.status}: ${reply.message ?? ""}`)
      // The body can hold a private link, so it is dropped once the message has gone.
      await run(db, `UPDATE email_log SET status = 'sent', sent_at = ?2, provider_id = ?3, error = NULL, html = NULL, text = NULL WHERE id = ?1`, row.id, iso(), reply.id ?? null)
      totals.sent++
    } catch (error) {
      const last = row.attempts + 1 >= MAX_ATTEMPTS
      await run(db, `UPDATE email_log SET status = ?2, error = ?3 WHERE id = ?1`, row.id, last ? "failed" : "queued", String((error as Error).message).slice(0, 300))
      totals.failed++
    }
  }
  return totals
}

/** Resend signs its webhooks with Svix headers. */
export async function verifySvix(secret: string, body: string, headers: Headers, now = Date.now()): Promise<boolean> {
  const id = headers.get("svix-id"), at = headers.get("svix-timestamp"), given = headers.get("svix-signature")
  if (!secret || !id || !at || !given || Math.abs(now / 1000 - Number(at)) > 300 || !Number.isFinite(Number(at))) return false
  try {
    const key = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0))
    const expected = btoa(String.fromCharCode(...(await hmac(key, `${id}.${at}.${body}`))))
    return given.split(" ").some((part) => safeEqual(part.replace(/^v1,/, ""), expected))
  } catch {
    return false
  }
}
