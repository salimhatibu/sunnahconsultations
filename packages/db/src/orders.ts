import { gbp, newId } from "@sc/shared"
import { getCart, listZones, ownedBook, shippingFor, type Address, type CartLine, type Format } from "./books.ts"
import { all, iso, isUniqueError, one, run, type D1 } from "./client.ts"
import type { Customer } from "./customers.ts"
import { emailInsert } from "./email.ts"
import { bagCode, offerFor, type Offer } from "./promotions.ts"
import { getSettings } from "./settings.ts"
import { getPayment, markPaid, payRefundDue, startPayment, type Payment, type Site } from "./payments.ts"
import type { Stripe } from "./stripe.ts"

export type Order = {
  id: string; number: number; payment_id: string; customer_id: string; email: string; name: string; subtotal: number; shipping: number; total: number
  discount: number; promotion_code: string | null; status: "paid" | "partially_refunded" | "refunded"; fulfilment: "none" | "unfulfilled" | "printing" | "shipped" | "delivered" | "cancelled"
  address: string | null; carrier: string | null; tracking: string | null; shipped_at: string | null; created_at: string
}
export type OrderItem = { order_id: string; book_id: string; format: Format; title: string; unit_price: number; quantity: number; supply: "stock" | "lulu" | null; short: number; revoked_at: string | null }
type Snapshot = { cartId: string; items: { bookId: string; format: Format; title: string; unit: number; quantity: number; supply: string | null }[]; subtotal: number; discount?: number; code?: string | null; shipping: number; address: Address | null }

export class CheckoutError extends Error {}

export type Quote = { lines: CartLine[]; subtotal: number; discount: number; offer: Offer | null; shipping: number | null; total: number | null; needsAddress: boolean }
export async function quoteCart(db: D1, cartId: string | undefined, country?: string): Promise<Quote> {
  const lines = await getCart(db, cartId)
  const printed = lines.filter((l) => l.format === "print").reduce((n, l) => n + l.quantity, 0)
  const subtotal = lines.reduce((n, l) => n + l.total, 0)
  const delivery = printed === 0 ? 0 : country ? shippingFor(await listZones(db), country, printed) : null
  const offer = cartId ? await offerFor(db, await bagCode(db, cartId), subtotal, delivery) : null
  const shipping = offer?.freeShipping && delivery !== null ? 0 : delivery
  const discount = offer?.discount ?? 0
  return { lines, subtotal, discount, offer, shipping, total: shipping === null ? null : subtotal - discount + shipping, needsAddress: printed > 0 }
}

/** Freezes the bag into a payment. `expected` is the total the buyer saw; if prices moved, they are told instead of charged. */
export async function checkoutBooks(db: D1, stripe: Stripe, input: { cartId: string; customer: Customer; address: Address | null; expected: number }) {
  const quote = await quoteCart(db, input.cartId, input.address?.country)
  if (!quote.lines.length) throw new CheckoutError("Your bag is empty.")
  const gone = quote.lines.find((l) => !l.available)
  if (gone) throw new CheckoutError(`“${gone.book.title}” is no longer available in that format or quantity. Please update your bag.`)
  for (const l of quote.lines) {
    if (l.format === "digital" && (await ownedBook(db, input.customer.id, l.book.slug))) throw new CheckoutError(`You already own “${l.book.title}” to read online. Please remove it from your bag.`)
  }
  if (quote.needsAddress && !input.address) throw new CheckoutError("Please enter a delivery address.")
  if (quote.total === null) throw new CheckoutError("We can’t deliver printed copies to that country yet.")
  if (quote.total !== input.expected) throw new CheckoutError("A price in your bag has changed. Please check the new total.")
  if (quote.total <= 0) {
    // A discount took the whole price off an online book: it is given without a payment.
    if (!quote.offer || quote.needsAddress) throw new CheckoutError("This bag has nothing to pay for. Please contact us to arrange it.")
    const at = iso()
    await db.batch([
      ...quote.lines.flatMap((l) => [
        db.prepare(`INSERT OR IGNORE INTO book_grant (customer_id, book_id, promotion_code, created_at) VALUES (?1,?2,?3,?4)`).bind(input.customer.id, l.book.id, quote.offer?.code, at),
        db.prepare(`DELETE FROM cart_item WHERE cart_id = ?1 AND book_id = ?2 AND format = ?3`).bind(input.cartId, l.book.id, l.format),
      ]),
      db.prepare(`UPDATE promotion SET used_count = used_count + 1 WHERE code = ?1`).bind(quote.offer.code),
      db.prepare(`UPDATE cart SET promotion_code = NULL WHERE id = ?1`).bind(input.cartId),
    ])
    return { free: true as const }
  }
  const snapshot: Snapshot = {
    cartId: input.cartId, subtotal: quote.subtotal, discount: quote.discount, code: quote.offer?.code ?? null, shipping: quote.shipping ?? 0, address: quote.needsAddress ? input.address : null,
    items: quote.lines.map((l) => ({ bookId: l.book.id, format: l.format, title: l.book.title, unit: l.unit, quantity: l.quantity, supply: l.format === "print" ? l.book.print_supply : null })),
  }
  // The same bag sent again, after a declined card or from a second tab, keeps its one payment, so it can't be charged twice.
  const earlier = await one<{ id: string; intent_id: string }>(db, `SELECT id, intent_id FROM payment WHERE purpose = 'books' AND ref_id = ?1 AND customer_id = ?2 AND amount = ?3 AND snapshot = ?4 AND status = 'pending' AND intent_id IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
    input.cartId, input.customer.id, quote.total, JSON.stringify(snapshot))
  if (earlier) {
    const intent = await stripe.getIntent(earlier.intent_id)
    if (intent.status !== "canceled" && intent.client_secret) return { free: false as const, paymentId: earlier.id, clientSecret: intent.client_secret }
  }
  return { free: false as const, ...(await startPayment(db, stripe, { purpose: "books", refId: input.cartId, amount: quote.total, email: input.customer.email, name: input.customer.name, customerId: input.customer.id, description: "Sunnah Consultations bookshop", snapshot })) }
}

/** Turns a paid bag into an order. The order's unique payment id makes a second attempt fail as a whole. */
export async function fulfilBooks(db: D1, payment: Payment, site: Site): Promise<void> {
  const s = JSON.parse(payment.snapshot) as Snapshot
  const id = newId("ord")
  const printed = s.items.some((i) => i.format === "print")
  const digital = s.items.some((i) => i.format === "digital")
  const { adminNotifyEmail } = await getSettings(db)
  const owned: Snapshot["items"] = []
  for (const i of s.items) {
    if (i.format === "digital" && (await one(db, `SELECT 1 AS x FROM order_item oi JOIN customer_order o ON o.id = oi.order_id WHERE o.customer_id = ?1 AND oi.book_id = ?2 AND oi.format = 'digital' AND oi.revoked_at IS NULL`, payment.customer_id, i.bookId))) owned.push(i)
  }
  const statements = [
    db.prepare(`INSERT INTO customer_order (id, number, payment_id, customer_id, email, name, subtotal, shipping, total, fulfilment, address, created_at, discount, promotion_code)
       SELECT ?1, COALESCE(MAX(number), 1000) + 1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13 FROM customer_order`)
      .bind(id, payment.id, payment.customer_id, payment.email, payment.name, s.subtotal, s.shipping, payment.amount, printed ? "unfulfilled" : "none", s.address ? JSON.stringify(s.address) : null, iso(), s.discount ?? 0, s.code ?? null),
    markPaid(db, payment.id),
  ]
  if (s.code) statements.push(db.prepare(`UPDATE promotion SET used_count = used_count + 1 WHERE code = ?1`).bind(s.code))
  for (const i of s.items) {
    // An online book the customer already has, paid for again from another device, is recorded as refunded.
    statements.push(db.prepare(`INSERT INTO order_item (order_id, book_id, format, title, unit_price, quantity, supply, short, revoked_at)
       SELECT ?1, id, ?3, ?4, ?5, ?6, ?7, CASE WHEN ?7 = 'stock' AND stock < ?6 THEN 1 ELSE 0 END,
         CASE WHEN ?3 = 'digital' AND EXISTS (SELECT 1 FROM order_item oi JOIN customer_order o ON o.id = oi.order_id WHERE o.customer_id = ?8 AND oi.book_id = ?2 AND oi.format = 'digital' AND oi.revoked_at IS NULL) THEN ?9 END
       FROM book WHERE id = ?2`).bind(id, i.bookId, i.format, i.title, i.unit, i.quantity, i.supply, payment.customer_id, iso()))
    if (i.supply === "stock") statements.push(db.prepare(`UPDATE book SET stock = MAX(0, stock - ?2) WHERE id = ?1`).bind(i.bookId, i.quantity))
    statements.push(db.prepare(`DELETE FROM cart_item WHERE cart_id = ?1 AND book_id = ?2 AND format = ?3`).bind(s.cartId, i.bookId, i.format))
  }
  statements.push(db.prepare(`UPDATE payment SET refund_due = refund_due + (SELECT COALESCE(CAST(ROUND(SUM(i.unit_price * i.quantity) * 1.0 * (o.subtotal - o.discount) / MAX(o.subtotal, 1)) AS INTEGER), 0) FROM order_item i JOIN customer_order o ON o.id = i.order_id WHERE i.order_id = ?2 AND i.revoked_at IS NOT NULL),
     refund_reason = CASE WHEN EXISTS (SELECT 1 FROM order_item WHERE order_id = ?2 AND revoked_at IS NOT NULL) THEN 'Already owned' ELSE refund_reason END WHERE id = ?1`).bind(payment.id, id))
  statements.push(emailInsert(db, {
    to: payment.email, kind: "order", subject: digital ? "Your book is ready to read" : "Thank you for your order", dedupeKey: `order:${payment.id}`,
    content: {
      heading: digital ? "Your book is ready." : "Thank you for your order.",
      paragraphs: [`Assalamu alaykum ${payment.name},`, ...(digital ? ["You can read your book on our website whenever you are signed in. Downloads aren’t available."] : []), ...(printed ? ["We’ll email you again when your printed copy is on its way."] : []), ...owned.map((i) => `You already had “${i.title}” to read online, so we’re refunding ${gbp(Math.round((i.unit * i.quantity * (s.subtotal - (s.discount ?? 0))) / s.subtotal))}.`)],
      rows: [...s.items.map((i): [string, string] => [`${i.title} (${i.format === "digital" ? "read online" : `printed × ${i.quantity}`})`, gbp(i.unit * i.quantity)]), ...(s.discount ? [[`Discount (${s.code})`, `−${gbp(s.discount)}`] as [string, string]] : []), ...(printed ? [["Delivery", gbp(s.shipping)] as [string, string]] : []), ["Total", gbp(payment.amount)]],
      action: digital ? { label: "Read your book", url: `${site.url}/account` } : { label: "View your order", url: `${site.url}/account/orders` },
    },
  }))
  if (adminNotifyEmail && printed) statements.push(emailInsert(db, { to: adminNotifyEmail, kind: "admin", subject: "New printed book order", dedupeKey: `order-admin:${payment.id}`, content: { heading: "A printed copy needs sending", paragraphs: [`${payment.name} has ordered a printed book.`], action: { label: "Open orders", url: `${site.adminUrl}/orders` } } }))
  try {
    await db.batch(statements)
  } catch (error) {
    if (!isUniqueError(error) || !(await orderForPayment(db, payment.id))) throw error
  }
}

export const orderForPayment = (db: D1, paymentId: string) => one<Order>(db, `SELECT * FROM customer_order WHERE payment_id = ?1`, paymentId)
export const orderItems = (db: D1, orderId: string) => all<OrderItem>(db, `SELECT * FROM order_item WHERE order_id = ?1 ORDER BY format, title`, orderId)
export const ordersFor = (db: D1, customerId: string) => all<Order>(db, `SELECT * FROM customer_order WHERE customer_id = ?1 ORDER BY created_at DESC`, customerId)
export const getOrder = (db: D1, id: string) => one<Order>(db, `SELECT * FROM customer_order WHERE id = ?1`, id)

export async function revokeOrder(db: D1, paymentId: string): Promise<void> {
  await db.batch([
    db.prepare(`UPDATE order_item SET revoked_at = COALESCE(revoked_at, ?2) WHERE order_id = (SELECT id FROM customer_order WHERE payment_id = ?1)`).bind(paymentId, iso()),
    db.prepare(`UPDATE customer_order SET fulfilment = 'cancelled' WHERE payment_id = ?1 AND fulfilment = 'unfulfilled'`).bind(paymentId),
  ])
}

/** Refunds chosen lines, or everything still unrefunded. Reading access to a refunded book ends at once, before Stripe is called. */
export async function refundOrder(db: D1, stripe: Stripe, orderId: string, lines: { bookId: string; format: Format }[] | "all", reason: string): Promise<boolean> {
  const order = await getOrder(db, orderId)
  const payment = order && (await getPayment(db, order.payment_id))
  if (!order || !payment) return false
  if (lines === "all") {
    await run(db, `UPDATE payment SET refund_due = amount, refund_reason = ?2 WHERE id = ?1`, payment.id, reason)
    await revokeOrder(db, payment.id)
  } else {
    if (!lines.length) return false
    const at = iso()
    // The amount is added only for lines this call revoked, so pressing the button twice cannot refund a line twice.
    const changed = await db.batch(lines.flatMap((l) => [
      db.prepare(`UPDATE payment SET refund_reason = ?4, refund_due = MIN(amount, refund_due + COALESCE((SELECT CAST(ROUND(i.unit_price * i.quantity * 1.0 * (o.subtotal - o.discount) / MAX(o.subtotal, 1)) AS INTEGER) FROM order_item i JOIN customer_order o ON o.id = i.order_id WHERE i.order_id = ?1 AND i.book_id = ?2 AND i.format = ?3 AND i.revoked_at IS NULL), 0)) WHERE id = ?5`).bind(orderId, l.bookId, l.format, reason, payment.id),
      db.prepare(`UPDATE order_item SET revoked_at = ?4 WHERE order_id = ?1 AND book_id = ?2 AND format = ?3 AND revoked_at IS NULL`).bind(orderId, l.bookId, l.format, at),
    ]))
    if (!changed.some((r, i) => i % 2 === 1 && r.meta.changes)) return false
    await run(db, `UPDATE customer_order SET fulfilment = 'cancelled' WHERE id = ?1 AND fulfilment = 'unfulfilled' AND NOT EXISTS (SELECT 1 FROM order_item WHERE order_id = ?1 AND format = 'print' AND revoked_at IS NULL)`, orderId)
  }
  return payRefundDue(db, stripe, payment.id)
}

export async function markShipped(db: D1, orderId: string, carrier: string, tracking: string, site: Site): Promise<boolean> {
  const n = await run(db, `UPDATE customer_order SET fulfilment = 'shipped', carrier = ?2, tracking = ?3, shipped_at = ?4 WHERE id = ?1 AND fulfilment IN ('unfulfilled','printing') AND status <> 'refunded'`, orderId, carrier, tracking, iso())
  if (!n) return false
  const order = (await getOrder(db, orderId)) as Order
  await emailInsert(db, { to: order.email, kind: "shipped", subject: "Your book is on its way", dedupeKey: `shipped:${orderId}`, content: { heading: "Your book is on its way.", paragraphs: [`Assalamu alaykum ${order.name},`, `Your printed copy from order #${order.number} has been sent.`], rows: [...(carrier ? [["Carrier", carrier] as [string, string]] : []), ...(tracking ? [["Tracking", tracking] as [string, string]] : [])], action: { label: "View your order", url: `${site.url}/account/orders` } } }).run()
  return true
}
