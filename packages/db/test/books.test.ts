import assert from "node:assert/strict"
import { test } from "node:test"
import * as sc from "../src/index.ts"
import { fakeStripe, freshDb, site } from "./harness.ts"

const now = new Date().toISOString()
/** A checkout that needs a card. */
async function checkout(...args: Parameters<typeof sc.checkoutBooks>) {
  const started = await sc.checkoutBooks(...args)
  assert.ok(!started.free)
  return started
}
async function shop() {
  const db = await freshDb()
  const add = (id: string, extra = "") => sc.run(db, `INSERT INTO book (id, slug, title, status, digital_price, pdf_key, print_enabled, print_price, stock, created_at, updated_at) VALUES (?1,?1,?1,'published',1200,'k.pdf',1,1800,3,?2,?2)${extra}`, id, now)
  await add("journal"); await add("nikah")
  await sc.run(db, `INSERT INTO shipping_zone VALUES ('uk','UK','GB',350,100,1,0), ('world','World','*',900,300,1,1)`)
  const stripe = fakeStripe()
  const amina = (await sc.createCustomer(db, { email: "amina@example.com", name: "Amina", password: "correct horse 1" })) as sc.Customer
  const other = (await sc.createCustomer(db, { email: "other@example.com", name: "Other", password: "correct horse 2" })) as sc.Customer
  return { db, stripe, amina, other }
}
const address = { name: "Amina", line1: "1 High St", line2: "", city: "Leeds", region: "", postcode: "LS1 1AA", country: "GB", phone: "" }

test("paying creates one order, however many times Stripe tells us", async () => {
  const { db, stripe, amina, other } = await shop()
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 5, "add")
  const { clientSecret } = await checkout(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 1200 })
  assert.equal(await sc.ownedBook(db, amina.id, "journal"), null, "no access before payment")
  const id = stripe.pay(clientSecret)
  const results = await Promise.all([1, 2, 3, 4].map(() => sc.settleIntent(db, stripe.api, id, site)))
  assert.ok(results.every((r) => r.state === "paid"))
  assert.equal((await sc.all(db, `SELECT * FROM customer_order`)).length, 1)
  assert.equal((await sc.all(db, `SELECT * FROM email_log WHERE kind = 'order'`)).length, 1)
  assert.ok(await sc.ownedBook(db, amina.id, "journal"))
  assert.equal(await sc.ownedBook(db, other.id, "journal"), null, "another customer cannot open it")
  assert.equal(await sc.ownedBook(db, amina.id, "nikah"), null)
  assert.equal((await sc.getCart(db, cart)).length, 0)
  const again = await sc.setCartItem(db, cart, "journal", "digital", 1, "add")
  await assert.rejects(sc.checkoutBooks(db, stripe.api, { cartId: again, customer: amina, address: null, expected: 1200 }), /already own/)
})

test("a wrong amount or currency never unlocks a book", async () => {
  const { db, stripe, amina } = await shop()
  for (const [amount, currency] of [[1, "gbp"], [1200, "kes"]] as const) {
    const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
    const { clientSecret } = await checkout(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 1200 })
    assert.equal((await sc.settleIntent(db, stripe.api, stripe.pay(clientSecret, amount, currency), site)).state, "mismatch")
  }
  assert.equal(await sc.ownedBook(db, amina.id, "journal"), null)
})

test("growing the bag after paying does not add free books, and a changed price stops checkout", async () => {
  const { db, stripe, amina } = await shop()
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  const { clientSecret } = await checkout(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 1200 })
  await sc.setCartItem(db, cart, "nikah", "digital", 1, "add")
  await sc.settleIntent(db, stripe.api, stripe.pay(clientSecret), site)
  assert.equal(await sc.ownedBook(db, amina.id, "nikah"), null)
  assert.equal((await sc.getCart(db, cart)).length, 1, "the unpaid book stays in the bag")
  await sc.run(db, `UPDATE book SET digital_price = 1500 WHERE id = 'nikah'`)
  await assert.rejects(sc.checkoutBooks(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 1200 }), /price/)
})

test("refunding one line removes only that book, once; a full refund removes everything", async () => {
  const { db, stripe, amina } = await shop()
  let cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  cart = await sc.setCartItem(db, cart, "nikah", "print", 2, "add")
  const { clientSecret } = await checkout(db, stripe.api, { cartId: cart, customer: amina, address, expected: 1200 + 3600 + 450 })
  const { payment } = await sc.settleIntent(db, stripe.api, stripe.pay(clientSecret), site)
  const order = (await sc.orderForPayment(db, payment!.id)) as sc.Order
  assert.equal(order.fulfilment, "unfulfilled")
  assert.equal((await sc.one<{ stock: number }>(db, `SELECT stock FROM book WHERE id='nikah'`))?.stock, 1)
  const line = [{ bookId: "journal", format: "digital" as const }]
  assert.equal(await sc.refundOrder(db, stripe.api, order.id, line, "asked"), true)
  assert.equal(await sc.refundOrder(db, stripe.api, order.id, line, "asked"), false)
  assert.equal(await sc.ownedBook(db, amina.id, "journal"), null)
  assert.deepEqual(stripe.refunds.map((r) => r.amount), [1200])
  assert.equal((await sc.getOrder(db, order.id))?.status, "partially_refunded")
  await sc.refundOrder(db, stripe.api, order.id, "all", "asked")
  assert.deepEqual(stripe.refunds.map((r) => r.amount), [1200, 4050])
  const after = await sc.getOrder(db, order.id)
  assert.deepEqual([after?.status, after?.fulfilment], ["refunded", "cancelled"])
})

test("a refund Stripe refuses is retried, and access ends straight away", async () => {
  const { db, stripe, amina } = await shop()
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  const { clientSecret } = await checkout(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 1200 })
  const { payment } = await sc.settleIntent(db, stripe.api, stripe.pay(clientSecret), site)
  const order = (await sc.orderForPayment(db, payment!.id)) as sc.Order
  stripe.state.failRefunds = true
  assert.equal(await sc.refundOrder(db, stripe.api, order.id, "all", "asked"), false)
  assert.equal(await sc.ownedBook(db, amina.id, "journal"), null)
  stripe.state.failRefunds = false
  await sc.retryRefunds(db, stripe.api)
  assert.equal((await sc.getPayment(db, payment!.id))?.status, "refunded")
  assert.equal(stripe.refunds.length, 1)
})

test("a refund made in Stripe's dashboard also removes access", async () => {
  const { db, stripe, amina } = await shop()
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  const { clientSecret } = await checkout(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 1200 })
  const intent = stripe.pay(clientSecret)
  await sc.settleIntent(db, stripe.api, intent, site)
  await stripe.api.refund({ intentId: intent, amount: 1200, key: "dashboard" })
  await sc.syncRefunds(db, stripe.api, intent)
  assert.equal(await sc.ownedBook(db, amina.id, "journal"), null)
})

test("the last printed copy sold twice is flagged, not lost", async () => {
  const { db, stripe, amina, other } = await shop()
  await sc.run(db, `UPDATE book SET stock = 1 WHERE id = 'journal'`)
  const secrets = []
  for (const customer of [amina, other]) {
    const cart = await sc.setCartItem(db, undefined, "journal", "print", 1, "add")
    secrets.push((await checkout(db, stripe.api, { cartId: cart, customer, address, expected: 2150 })).clientSecret)
  }
  for (const s of secrets) await sc.settleIntent(db, stripe.api, stripe.pay(s), site)
  assert.deepEqual((await sc.all<{ short: number }>(db, `SELECT short FROM order_item ORDER BY short`)).map((r) => r.short), [0, 1])
})

test("passwords, sessions and one-time links", async () => {
  const { db, amina } = await shop()
  assert.equal(await sc.createCustomer(db, { email: amina.email, name: "x", password: "another pass 1" }), null)
  assert.equal(await sc.signIn(db, amina.email, "wrong"), null)
  assert.equal(await sc.signIn(db, "nobody@example.com", "wrong"), null)
  const token = await sc.createSession(db, amina.id)
  assert.equal((await sc.customerForSession(db, token))?.id, amina.id)
  await sc.sendAccountLink(db, "reset", amina.email, site.url)
  const mail = await sc.one<{ text: string }>(db, `SELECT text FROM email_log WHERE kind = 'reset'`)
  const reset = /token=([a-f0-9]{64})/.exec(mail!.text)![1]
  assert.equal(await sc.resetPassword(db, reset, "a brand new pass"), true)
  assert.equal(await sc.resetPassword(db, reset, "a second new pass"), false, "a link works once")
  assert.equal(await sc.customerForSession(db, token), null, "old sessions end")
  assert.ok(await sc.signIn(db, amina.email, "a brand new pass"))
})

test("the same bag keeps its one payment; a changed bag at the same price gets a new one", async () => {
  const { db, stripe, amina } = await shop()
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  const buy = () => checkout(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 1200 })
  const first = await buy()
  assert.deepEqual(await buy(), first, "a retry or a second tab")
  await sc.setCartItem(db, cart, "journal", "digital", 0, "set")
  await sc.setCartItem(db, cart, "nikah", "digital", 1, "add")
  const changed = await buy()
  assert.notEqual(changed.paymentId, first.paymentId)
  await sc.settleIntent(db, stripe.api, stripe.pay(changed.clientSecret), site)
  assert.ok(await sc.ownedBook(db, amina.id, "nikah"))
  assert.equal(await sc.ownedBook(db, amina.id, "journal"), null)
})

test("paying for an online book twice refunds the second one", async () => {
  const { db, stripe, amina } = await shop()
  const one = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  let two = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  two = await sc.setCartItem(db, two, "nikah", "digital", 1, "add")
  const a = await checkout(db, stripe.api, { cartId: one, customer: amina, address: null, expected: 1200 })
  const b = await checkout(db, stripe.api, { cartId: two, customer: amina, address: null, expected: 2400 })
  await sc.settleIntent(db, stripe.api, stripe.pay(a.clientSecret), site)
  const id = stripe.pay(b.clientSecret)
  await Promise.all([1, 2, 3].map(() => sc.settleIntent(db, stripe.api, id, site)))
  assert.deepEqual(stripe.refunds.map((r) => r.amount), [1200])
  assert.equal((await sc.getPayment(db, b.paymentId))?.status, "partially_refunded")
  assert.ok(await sc.ownedBook(db, amina.id, "journal"))
  assert.ok(await sc.ownedBook(db, amina.id, "nikah"))
})
