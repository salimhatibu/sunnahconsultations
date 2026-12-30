import assert from "node:assert/strict"
import { test } from "node:test"
import * as sc from "../src/index.ts"
import { fakeStripe, freshDb, site } from "./harness.ts"

async function school(price: number, seats: number | null) {
  const db = await freshDb()
  const at = sc.iso()
  await sc.run(db, `INSERT INTO live_class (id, slug, title, status, starts_at, seat_limit, price, email_on_publish, created_at, updated_at) VALUES ('c','c','Divorce','scheduled',?1,?2,?3,1,?4,?4)`, sc.iso(Date.now() + 30 * 60_000), seats, price, at)
  return { db, stripe: fakeStripe() }
}
const p = (n: number) => ({ name: `P${n}`, email: `p${n}@example.com` })

test("the last seat goes to one person", async () => {
  const { db } = await school(0, 1)
  const states = (await Promise.all([1, 2, 3, 4, 5].map((n) => sc.registerForClass(db, null, "c", p(n), site)))).map((r) => r.state)
  assert.deepEqual(states.sort(), ["full", "full", "full", "full", "registered"])
})

test("registering twice gives nothing away on screen", async () => {
  const { db } = await school(0, null)
  const first = await sc.registerForClass(db, null, "c", p(1), site)
  assert.equal(first.state, "registered")
  assert.deepEqual(await sc.registerForClass(db, null, "c", p(1), site), { state: "already" })
  assert.equal((await sc.getClass(db, "c"))?.taken, 1)
})

test("a paid seat needs payment, and a late one with no seat is refunded", async () => {
  const { db, stripe } = await school(1000, 1)
  const slow = await sc.registerForClass(db, stripe.api, "c", p(1), site)
  assert.equal(slow.state, "pay")
  assert.equal((await sc.registerForClass(db, stripe.api, "c", p(2), site)).state, "full")
  await sc.run(db, `UPDATE class_registration SET hold_expires_at = '2020-01-01T00:00:00.000Z'`)
  const quick = await sc.registerForClass(db, stripe.api, "c", p(2), site)
  assert.ok(quick.state === "pay" && slow.state === "pay")
  assert.equal((await sc.settleIntent(db, stripe.api, stripe.pay(quick.clientSecret), site)).state, "paid")
  assert.equal((await sc.settleIntent(db, stripe.api, stripe.pay(slow.clientSecret), site)).state, "refunding")
  assert.equal((await sc.getClass(db, "c"))?.taken, 1)
  assert.deepEqual(stripe.refunds.map((r) => r.amount), [1000])
  assert.equal(await sc.cancelClass(db, stripe.api, "c"), true)
  assert.deepEqual(stripe.refunds.map((r) => r.amount), [1000, 1000])
})

test("subscribers confirm first; announcements, reminders and newsletters go once each", async () => {
  const { db } = await school(0, null)
  await sc.registerForClass(db, null, "c", p(1), site)
  await sc.subscribe(db, { email: "a@example.com", name: "A", source: "website" }, site)
  assert.equal(await sc.announceClasses(db, site), 0, "nobody has confirmed yet")
  await sc.run(db, `UPDATE live_class SET announced_at = NULL`)
  const mail = await sc.one<{ text: string }>(db, `SELECT text FROM email_log WHERE kind = 'subscribe'`)
  assert.equal(await sc.confirmSubscriber(db, /token=([a-f0-9]{64})/.exec(mail!.text)![1]), true)
  assert.equal(await sc.confirmSubscriber(db, "nope"), false)
  await sc.run(db, `INSERT INTO campaign (id, subject, body_html, status, send_at, created_at, updated_at) VALUES ('n','Hello','<p onclick=x>Hi</p><script>bad()</script>','scheduled',?1,?1,?1)`, sc.iso(Date.now() - 1000))
  const deps = { stripe: null, site, email: { apiKey: "", from: "x", live: false } }
  for (let i = 0; i < 3; i++) await sc.runJobs(db, deps)
  const counts = Object.fromEntries((await sc.all<{ kind: string; n: number }>(db, `SELECT kind, COUNT(*) AS n FROM email_log GROUP BY kind`)).map((r) => [r.kind, r.n]))
  assert.deepEqual(counts, { announcement: 1, campaign: 1, class: 1, reminder: 1, subscribe: 1 })
  const news = await sc.one<{ html: string; headers: string }>(db, `SELECT html, headers FROM email_log WHERE kind = 'campaign'`)
  assert.ok(!/script|onclick/.test(news!.html) && news!.headers.includes("One-Click"))
  assert.equal((await sc.one<{ status: string }>(db, `SELECT status FROM campaign`))?.status, "sent")
  const { unsubscribe_token } = (await sc.one<{ unsubscribe_token: string }>(db, `SELECT unsubscribe_token FROM subscriber`))!
  assert.equal(await sc.unsubscribe(db, unsubscribe_token), true)
})

test("forged, altered and old webhooks are refused", async () => {
  const body = `{"id":"evt_1"}`
  const t = Math.floor(Date.now() / 1000)
  const sign = async (secret: string, time: number, b = body) => `t=${time},v1=${sc.toHex(await sc.hmac(secret, `${time}.${b}`))}`
  assert.equal(await sc.verifyStripeSignature("whsec_a", body, await sign("whsec_a", t)), true)
  assert.equal(await sc.verifyStripeSignature("whsec_a", body, await sign("whsec_b", t)), false)
  assert.equal(await sc.verifyStripeSignature("whsec_a", body + " ", await sign("whsec_a", t)), false)
  assert.equal(await sc.verifyStripeSignature("whsec_a", body, await sign("whsec_a", t - 900)), false)
  assert.equal(await sc.verifyStripeSignature("", body, await sign("whsec_a", t)), false)
})

test("the rate limit counts", async () => {
  const db = await freshDb()
  const out = []
  for (let i = 0; i < 4; i++) out.push(await sc.allow(db, "k", 3, 3600))
  assert.deepEqual(out, [true, true, true, false])
})
