import assert from "node:assert/strict"
import { test } from "node:test"
import * as sc from "../src/index.ts"
import { fakeStripe, freshDb, site } from "./harness.ts"

const now = new Date().toISOString()
async function shop() {
  const db = await freshDb()
  const add = (id: string, price: number) => sc.run(db, `INSERT INTO book (id, slug, title, status, digital_price, pdf_key, created_at, updated_at) VALUES (?1,?1,?1,'published',?2,'k.pdf',?3,?3)`, id, price, now)
  await add("journal", 1200); await add("gift", 0)
  const amina = (await sc.createCustomer(db, { email: "amina@example.com", name: "Amina", password: "correct horse 1" })) as sc.Customer
  return { db, stripe: fakeStripe(), amina }
}
const offer = (over: Partial<sc.PromotionInput> = {}): sc.PromotionInput => ({ code: "SAVE", description: "", type: "percentage", value: 25, min_subtotal: null, starts_at: null, ends_at: null, usage_limit: null, active: true, automatic: false, ...over })

test("a book priced at nothing opens for anyone signed in, without an order", async () => {
  const { db, amina } = await shop()
  assert.ok(await sc.ownedBook(db, amina.id, "gift"))
  assert.equal(await sc.ownedBook(db, amina.id, "journal"), null)
  assert.equal((await sc.libraryFor(db, amina.id)).length, 0, "not listed until opened")
  await sc.run(db, `UPDATE book SET status = 'draft' WHERE id = 'gift'`)
  assert.equal(await sc.ownedBook(db, amina.id, "gift"), null)
})

test("a discount code comes off the price paid and is counted once", async () => {
  const { db, stripe, amina } = await shop()
  assert.equal(await sc.savePromotion(db, null, offer({ usage_limit: 1 })), true)
  assert.equal(await sc.savePromotion(db, null, offer({ code: "save" })), false, "codes don't depend on capitals")
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  await sc.setBagCode(db, cart, "save")
  const quote = await sc.quoteCart(db, cart)
  assert.deepEqual([quote.subtotal, quote.discount, quote.total], [1200, 300, 900])
  const started = await sc.checkoutBooks(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 900 })
  assert.ok(!started.free)
  const id = stripe.pay(started.clientSecret)
  await Promise.all([1, 2].map(() => sc.settleIntent(db, stripe.api, id, site)))
  assert.deepEqual(await sc.one(db, `SELECT total, discount, promotion_code FROM customer_order`), { total: 900, discount: 300, promotion_code: "SAVE" })
  assert.equal((await sc.listPromotions(db))[0].used_count, 1)
  assert.equal(await sc.livePromotion(db, "SAVE"), null, "used up")
})

test("an ended, paused or too-small promotion takes nothing off", async () => {
  const { db } = await shop()
  await sc.savePromotion(db, null, offer({ code: "OLD", ends_at: "2000-01-01T00:00:00.000Z" }))
  await sc.savePromotion(db, null, offer({ code: "OFF", active: false }))
  await sc.savePromotion(db, null, offer({ code: "BIG", min_subtotal: 5000 }))
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  for (const code of ["OLD", "OFF", "BIG"]) {
    await sc.setBagCode(db, cart, code)
    assert.equal((await sc.quoteCart(db, cart)).discount, 0, code)
  }
  await sc.savePromotion(db, null, offer({ code: "", automatic: true, type: "fixed", value: 100, description: "Ramadan offer" }))
  assert.equal((await sc.quoteCart(db, cart)).discount, 100, "the automatic offer still applies")
})

test("a code that takes off the whole price gives the book without a payment", async () => {
  const { db, stripe, amina } = await shop()
  await sc.savePromotion(db, null, offer({ value: 100 }))
  const cart = await sc.setCartItem(db, undefined, "journal", "digital", 1, "add")
  await sc.setBagCode(db, cart, "SAVE")
  assert.deepEqual(await sc.checkoutBooks(db, stripe.api, { cartId: cart, customer: amina, address: null, expected: 0 }), { free: true })
  assert.ok(await sc.ownedBook(db, amina.id, "journal"))
  assert.equal((await sc.all(db, `SELECT * FROM payment`)).length, 0)
  assert.equal((await sc.listPromotions(db))[0].used_count, 1)
  assert.equal((await sc.getCart(db, cart)).length, 0)
})

test("a review shows only once approved, one for each reader", async () => {
  const { db, amina } = await shop()
  const review = { book_id: "gift", customer_id: amina.id, author_name: "Amina", rating: 5, title: "Lovely", body: "Very helpful for us.", photo_key: null }
  assert.equal(await sc.addReview(db, review), true)
  assert.equal(await sc.addReview(db, review), false)
  assert.equal((await sc.reviewsFor(db, "gift")).length, 0)
  const [waiting] = await sc.listAllReviews(db)
  await sc.setReviewStatus(db, waiting.id, "approved")
  assert.equal((await sc.reviewsFor(db, "gift"))[0].verified, 0)
  assert.deepEqual((await sc.ratings(db)).get("gift"), { book_id: "gift", average: 5, count: 1 })
})
