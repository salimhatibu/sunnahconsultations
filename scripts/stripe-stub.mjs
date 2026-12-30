// A tiny stand-in for Stripe so every payment flow can be tried locally without an account or a card.
// It is only ever used when the site runs on localhost with STRIPE_SECRET_KEY=sk_local_demo.
import { createServer } from "node:http"
import { randomUUID } from "node:crypto"

const intents = new Map(), refunds = [], keys = new Map()
createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost")
  let text = ""
  for await (const chunk of req) text += chunk
  const body = new URLSearchParams(text)
  const send = (code, json) => res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "http://localhost:3000" }).end(JSON.stringify(json))
  const key = req.headers["idempotency-key"]
  if (key && keys.has(key)) return send(200, keys.get(key))
  const keep = (json) => { if (key) keys.set(key, json); send(200, json) }
  const [, , kind, id, act] = url.pathname.split("/")
  if (kind === "payment_intents" && !id) {
    const intent = { id: `pi_${randomUUID()}`, object: "payment_intent", status: "requires_payment_method", amount: Number(body.get("amount")), amount_received: 0, currency: body.get("currency"), metadata: Object.fromEntries([...body].filter(([k]) => k.startsWith("metadata[")).map(([k, v]) => [k.slice(9, -1), v])) }
    intent.client_secret = `${intent.id}_secret_demo`
    intents.set(intent.id, intent)
    return keep(intent)
  }
  const intent = intents.get(id)
  if (kind === "payment_intents" && intent) {
    if (act === "cancel") {
      if (intent.status === "succeeded") return send(400, { error: { message: "You cannot cancel this PaymentIntent because it has succeeded." } })
      intent.status = "canceled"
    }
    if (act === "demo_pay" && intent.status !== "canceled") Object.assign(intent, { status: "succeeded", amount_received: intent.amount })
    return send(200, intent)
  }
  if (kind === "refunds" && req.method === "GET") return send(200, { data: refunds.filter((r) => r.payment_intent === url.searchParams.get("payment_intent")) })
  if (kind === "refunds") {
    const refund = { id: `re_${randomUUID()}`, amount: Number(body.get("amount")), status: "succeeded", reason: null, created: Math.floor(Date.now() / 1000), payment_intent: body.get("payment_intent") }
    refunds.push(refund)
    return keep(refund)
  }
  if (kind === "payouts") return send(200, { data: [] })
  send(404, { error: { message: "No such object" } })
}).listen(4242, "127.0.0.1", () => console.log("Stripe stand-in on http://localhost:4242"))
