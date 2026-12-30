import { hmac, safeEqual, toHex } from "./crypto.ts"

export type StripeIntent = {
  id: string; status: string; amount: number; amount_received: number; currency: string; client_secret?: string; metadata: Record<string, string>
}
export type StripeRefund = { id: string; amount: number; status: string | null; reason: string | null; created: number; payment_intent: string | null }
export type StripePayout = { id: string; amount: number; currency: string; status: string; arrival_date: number; created: number }

/** What the payment code needs from Stripe. Tests pass a stand-in. */
export type Stripe = {
  createIntent(input: { amount: number; email: string; description: string; metadata: Record<string, string>; key: string }): Promise<StripeIntent>
  getIntent(id: string): Promise<StripeIntent>
  cancelIntent(id: string): Promise<StripeIntent>
  refund(input: { intentId: string; amount: number; key: string }): Promise<StripeRefund>
  listRefunds(intentId: string): Promise<StripeRefund[]>
  listPayouts(limit: number): Promise<StripePayout[]>
}

export class StripeError extends Error {
  code: string | undefined
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

const VERSION = "2025-09-30.clover"

export function stripeClient(secretKey: string, base = "https://api.stripe.com"): Stripe {
  async function call<T>(method: "GET" | "POST", path: string, params: Record<string, string> = {}, key?: string): Promise<T> {
    const body = new URLSearchParams(params).toString()
    const res = await fetch(`${base}/v1${path}${method === "GET" && body ? `?${body}` : ""}`, {
      method,
      headers: {
        authorization: `Bearer ${secretKey}`, "stripe-version": VERSION, "content-type": "application/x-www-form-urlencoded",
        ...(key ? { "idempotency-key": key } : {}),
      },
      ...(method === "POST" ? { body } : {}),
      signal: AbortSignal.timeout(20_000),
    })
    const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } }
    if (!res.ok) throw new StripeError(json.error?.message ?? `Stripe replied ${res.status}`, json.error?.code)
    return json
  }
  return {
    createIntent: (i) =>
      call("POST", "/payment_intents", {
        amount: String(i.amount), currency: "gbp", "payment_method_types[]": "card", description: i.description, receipt_email: i.email,
        ...Object.fromEntries(Object.entries(i.metadata).map(([k, v]) => [`metadata[${k}]`, v])),
      }, i.key),
    getIntent: (id) => call("GET", `/payment_intents/${encodeURIComponent(id)}`),
    cancelIntent: (id) => call("POST", `/payment_intents/${encodeURIComponent(id)}/cancel`),
    refund: (r) => call("POST", "/refunds", { payment_intent: r.intentId, amount: String(r.amount) }, r.key),
    listRefunds: async (intentId) => (await call<{ data: StripeRefund[] }>("GET", "/refunds", { payment_intent: intentId, limit: "100" })).data,
    listPayouts: async (limit) => (await call<{ data: StripePayout[] }>("GET", "/payouts", { limit: String(limit) })).data,
  }
}

/** Checks Stripe's signature and that the message is recent, so an old one cannot be replayed. */
export async function verifyStripeSignature(secret: string, body: string, header: string | null, now = Date.now()): Promise<boolean> {
  if (!secret || !header) return false
  const pairs = header.split(",").map((p) => p.trim().split("=") as [string, string])
  const t = pairs.find(([k]) => k === "t")?.[1]
  if (!t || !/^\d+$/.test(t) || Math.abs(now / 1000 - Number(t)) > 300) return false
  const expected = toHex(await hmac(secret, `${t}.${body}`))
  return pairs.some(([k, v]) => k === "v1" && safeEqual(v ?? "", expected))
}
