import { iso, run, verifySvix } from "@sc/db"
import { db } from "@/lib/server"

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET
  if (!secret) return Response.json({ error: "Not set up yet." }, { status: 503 })
  const body = await request.text()
  if (!(await verifySvix(secret, body, request.headers))) return Response.json({ error: "Bad signature." }, { status: 400 })
  const event = JSON.parse(body) as { type: string; data?: { email_id?: string } }
  const id = event.data?.email_id
  const d = await db()
  if (id && event.type === "email.opened") await run(d, `UPDATE email_log SET opened_at = COALESCE(opened_at, ?2) WHERE provider_id = ?1`, id, iso())
  if (id && (event.type === "email.bounced" || event.type === "email.complained")) {
    await run(d, `UPDATE email_log SET status = 'failed', error = ?2 WHERE provider_id = ?1`, id, event.type)
    // Keep writing to a dead or unwilling address and every other email suffers.
    await run(d, `UPDATE subscriber SET status = 'unsubscribed', unsubscribed_at = ?2 WHERE email = (SELECT recipient FROM email_log WHERE provider_id = ?1)`, id, iso())
  }
  return Response.json({ ok: true })
}
