import assert from "node:assert/strict"
import { test } from "node:test"
import * as sc from "../src/index.ts"
import { fakeStripe, freshDb, site } from "./harness.ts"

async function clinic() {
  const db = await freshDb()
  await sc.saveSettings(db, { priceIndividual: 5000, priceCouple: 7000, adminNotifyEmail: "admin@example.com" })
  await db.batch([0, 1, 2, 3, 4, 5, 6].flatMap((d) => [600, 1140].map((m) => db.prepare(`INSERT INTO availability_rule VALUES (?1, ?2)`).bind(d, m))))
  return { db, stripe: fakeStripe() }
}
const who = (n: number) => ({ attendance: "individual" as const, name: `P${n}`, email: `p${n}@example.com`, timezone: "Africa/Nairobi" })

test("eight people press the same slot at once and exactly one gets it", async () => {
  const { db, stripe } = await clinic()
  const [slot] = await sc.openSlots(db)
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => sc.requestBooking(db, stripe.api, { ...who(i), startsAt: slot.startsAt })))
  assert.equal(results.filter((r) => r.ok).length, 1)
  assert.equal(stripe.intents.size, 1, "nobody else was asked for money")
  assert.ok(!(await sc.openSlots(db)).some((s) => s.startsAt === slot.startsAt))
})

test("paid, confirmed, and joinable only near the time", async () => {
  const { db, stripe } = await clinic()
  const [slot] = await sc.openSlots(db)
  const hold = await sc.requestBooking(db, stripe.api, { ...who(1), attendance: "couple", startsAt: slot.startsAt })
  assert.ok(hold.ok)
  assert.equal(hold.amount, 7000)
  assert.equal(await sc.confirmBooking(db, hold.bookingId, site), false, "an unpaid hold cannot be confirmed")
  await sc.settleIntent(db, stripe.api, stripe.pay(hold.clientSecret), site)
  await sc.settleIntent(db, stripe.api, [...stripe.intents.keys()][0], site)
  let b = (await sc.getBooking(db, hold.bookingId)) as sc.Booking
  assert.equal(b.status, "pending")
  assert.equal(await sc.bookingByToken(db, b.join_token), null, "no room until confirmed")
  assert.equal(await sc.confirmBooking(db, b.id, site), true)
  b = (await sc.bookingByToken(db, b.join_token)) as sc.Booking
  assert.equal(sc.callOpen(b), false)
  assert.equal(sc.callOpen(b, new Date(b.starts_at).getTime() - 5 * 60_000), true)
  assert.equal((await sc.all(db, `SELECT id FROM email_log`)).length, 3)
  assert.equal(await sc.closeBooking(db, stripe.api, b.id, "declined", true, site), false, "a confirmed session is cancelled, not declined")
})

test("declining refunds in full once and frees the slot", async () => {
  const { db, stripe } = await clinic()
  const [slot] = await sc.openSlots(db)
  const hold = await sc.requestBooking(db, stripe.api, { ...who(1), startsAt: slot.startsAt })
  assert.ok(hold.ok)
  await sc.settleIntent(db, stripe.api, stripe.pay(hold.clientSecret), site)
  const pressed = await Promise.all([1, 2].map(() => sc.closeBooking(db, stripe.api, hold.bookingId, "declined", true, site)))
  assert.deepEqual(pressed.sort(), [false, true])
  assert.deepEqual(stripe.refunds.map((r) => r.amount), [5000])
  assert.ok((await sc.openSlots(db)).some((s) => s.startsAt === slot.startsAt))
})

test("money that arrives after the slot went to someone else is returned", async () => {
  const { db, stripe } = await clinic()
  const [slot] = await sc.openSlots(db)
  const slow = await sc.requestBooking(db, stripe.api, { ...who(1), startsAt: slot.startsAt })
  assert.ok(slow.ok)
  await sc.run(db, `UPDATE booking SET hold_expires_at = '2020-01-01T00:00:00.000Z' WHERE id = ?1`, slow.bookingId)
  const quick = await sc.requestBooking(db, stripe.api, { ...who(2), startsAt: slot.startsAt })
  assert.ok(quick.ok)
  await sc.settleIntent(db, stripe.api, stripe.pay(quick.clientSecret), site)
  assert.equal((await sc.settleIntent(db, stripe.api, stripe.pay(slow.clientSecret), site)).state, "refunding")
  assert.deepEqual(stripe.refunds.map((r) => r.amount), [5000])
  assert.equal((await sc.getBooking(db, slow.bookingId))?.status, "expired")
  assert.equal((await sc.getBooking(db, quick.bookingId))?.status, "pending")
})

test("a late payment is kept when the time is still free", async () => {
  const { db, stripe } = await clinic()
  const [slot] = await sc.openSlots(db)
  const hold = await sc.requestBooking(db, stripe.api, { ...who(1), startsAt: slot.startsAt })
  assert.ok(hold.ok)
  const intent = stripe.pay(hold.clientSecret)
  await sc.run(db, `UPDATE booking SET hold_expires_at = '2020-01-01T00:00:00.000Z'`)
  assert.equal(await sc.expireHolds(db, stripe.api), 1)
  await sc.settleIntent(db, stripe.api, intent, site)
  assert.equal((await sc.getBooking(db, hold.bookingId))?.status, "pending")
  assert.equal(stripe.refunds.length, 0)
})

test("a 7 pm appointment stays 7 pm in the UK when the clocks change", async () => {
  const { db } = await clinic()
  const slots = await sc.openSlots(db, new Date("2027-03-20T00:00:00Z"))
  assert.ok(slots.some((s) => s.startsAt === "2027-03-27T19:00:00.000Z"), "GMT the day before")
  assert.ok(slots.some((s) => s.startsAt === "2027-03-28T18:00:00.000Z"), "BST from the day it starts")
  await sc.run(db, `INSERT INTO availability_block VALUES ('x','2027-03-28','2027-03-28','Away')`)
  assert.ok(!(await sc.openSlots(db, new Date("2027-03-20T00:00:00Z"))).some((s) => s.startsAt.startsWith("2027-03-28")))
})
