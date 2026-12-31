import { eventSeen, recordEvent, settleIntent, syncRefunds, verifyStripeSignature } from "@sc/db"
import { db, sendSoon, site, stripe } from "@/lib/server"

type Event = { id: string; type: string; data: { object: { id: string; object: string; payment_intent?: string | null } } }

export async function POST(request: Request) {
  const s = stripe()
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!s || !secret) return Response.json({ error: "Not set up yet." }, { status: 503 })
  const body = await request.text()
  if (!(await verifyStripeSignature(secret, body, request.headers.get("stripe-signature")))) return Response.json({ error: "Bad signature." }, { status: 400 })
  const event = JSON.parse(body) as Event
  const d = await db()
  if (await eventSeen(d, event.id)) return Response.json({ ok: true })
  try {
    // The event only says what to look at. The amount and state are read from Stripe itself.
    const object = event.data.object
    if (object.object === "payment_intent") await settleIntent(d, s, object.id, site())
    else if (object.payment_intent && /^(charge\.refunded|charge\.refund\.|refund\.)/.test(event.type)) await syncRefunds(d, s, object.payment_intent)
    await recordEvent(d, event.id, "stripe", event.type)
  } catch (error) {
    console.error(JSON.stringify({ message: "stripe event failed", id: event.id, type: event.type, error: String(error) }))
    return Response.json({ error: "Not handled." }, { status: 500 })
  }
  sendSoon()
  return Response.json({ ok: true })
}
