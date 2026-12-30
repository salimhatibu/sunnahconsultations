import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after } from "node:test"
import type { D1, Stripe, StripeIntent, StripeRefund } from "../src/index.ts"

// Real D1 (workerd's SQLite), in memory, one fresh database per test.
const { getPlatformProxy } = createRequire(new URL("../../../apps/web/package.json", import.meta.url))("wrangler")
const names = Array.from({ length: 10 }, (_, i) => `DB${i}`)
const dir = mkdtempSync(join(tmpdir(), "sc-test-"))
writeFileSync(join(dir, "wrangler.json"), JSON.stringify({ name: "sc-test", compatibility_date: "2026-09-01", d1_databases: names.map((n, i) => ({ binding: n, database_name: n, database_id: `00000000-0000-0000-0000-0000000000${10 + i}` })) }))
const proxy = await getPlatformProxy({ configPath: join(dir, "wrangler.json"), persist: false })
after(async () => {
  await proxy.dispose()
  rmSync(dir, { recursive: true, force: true })
})
const migrations = new URL("../migrations/", import.meta.url)
const schema = readdirSync(migrations).sort().map((f) => readFileSync(new URL(f, migrations), "utf8")).join("\n").replace(/^\s*--.*$/gm, "").split(";").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean)
let next = 0
export async function freshDb(): Promise<D1> {
  const db = proxy.env[names[next++]] as D1
  await db.batch(schema.map((s) => db.prepare(s)))
  return db
}

export const site = { url: "https://site.test", adminUrl: "https://admin.test" }

/** A stand-in for Stripe that keeps intents and refunds, and honours idempotency keys as Stripe does. */
export function fakeStripe() {
  const intents = new Map<string, StripeIntent>()
  const refunds: (StripeRefund & { key: string })[] = []
  let n = 0
  const state = { failRefunds: false }
  const api: Stripe = {
    async createIntent(i) {
      const intent = { id: `pi_${++n}`, status: "requires_payment_method", amount: i.amount, amount_received: 0, currency: "gbp", client_secret: `cs_${n}`, metadata: i.metadata }
      intents.set(intent.id, intent)
      return intent
    },
    async getIntent(id) { return structuredClone(intents.get(id)) as StripeIntent },
    async cancelIntent(id) {
      const i = intents.get(id) as StripeIntent
      if (i.status === "succeeded") throw new Error("already succeeded")
      i.status = "canceled"
      return i
    },
    async refund(r) {
      if (state.failRefunds) throw new Error("Stripe is down")
      const same = refunds.find((x) => x.key === r.key)
      if (same) return same
      const intent = intents.get(r.intentId) as StripeIntent
      const already = refunds.filter((x) => x.payment_intent === r.intentId).reduce((s, x) => s + x.amount, 0)
      if (already + r.amount > intent.amount_received) throw new Error("Refund amount is greater than unrefunded amount")
      const refund = { id: `re_${refunds.length + 1}`, amount: r.amount, status: "succeeded", reason: null, created: Math.floor(Date.now() / 1000), payment_intent: r.intentId, key: r.key }
      refunds.push(refund)
      return refund
    },
    async listRefunds(id) { return refunds.filter((r) => r.payment_intent === id) },
    async listPayouts() { return [] },
  }
  const pay = (secretOrId: string, amount?: number, currency = "gbp") => {
    const intent = [...intents.values()].find((i) => i.id === secretOrId || i.client_secret === secretOrId) as StripeIntent
    intent.status = "succeeded"; intent.amount_received = amount ?? intent.amount; intent.currency = currency
    return intent.id
  }
  return { api, intents, refunds, state, pay }
}
