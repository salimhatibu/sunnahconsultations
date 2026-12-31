import { bookBySlug, one, orderForPayment, orderItems, type Book } from "@sc/db"
import { gbp } from "@sc/shared"
import { Cover } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { KeepChecking } from "@/components/keep-checking"
import { Message, Page } from "@/components/page"
import { db, getCustomer, settlePayment } from "@/lib/server"

export const metadata: Metadata = { title: "Your order" }
export default async function Done({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const me = await getCustomer()
  const { state, payment } = await settlePayment((await searchParams).payment ?? "")
  if (!me || !payment || payment.customer_id !== me.id) return <Message title="Please sign in to see your order." link={["/account/orders", "Your orders"]} />
  if (state === "mismatch") return <Message title="We need to check this payment." text="The amount we received doesn’t match your order. We’ve been told about it and will email you. Please don’t pay again." />
  const d = await db()
  const order = await orderForPayment(d, payment.id)
  if (!order) return payment.status === "cancelled" ? <Message title="That payment was cancelled." text="You haven’t been charged." link={["/bag", "Back to your bag"]} /> : <Message title="Confirming your payment…"><KeepChecking /></Message>
  const items = await orderItems(d, order.id)
  const digital = items.filter((i) => i.format === "digital")
  const again = items.filter((i) => i.revoked_at)
  const book = await one<Book>(d, `SELECT * FROM book WHERE id = ?1`, (digital[0] ?? items[0]).book_id)
  const readable = digital.length === 1 && book ? await bookBySlug(d, book.slug) : null
  return (
    <Page>
      <div className="cols">
        {book ? <div className="shelf tall" style={{ background: book.panel_colour }}><Cover book={book} width={284.4} /></div> : null}
        <div className="col done">
          <p className="tag">Payment successful</p>
          <h1>{digital.length ? (digital.length > 1 ? "Your books are ready." : "Your book is ready.") : "Thank you for your order."}</h1>
          {digital.length ? <p>Thank you for your purchase. You can read your {digital.length > 1 ? "books" : "book"} only on this platform. Downloads aren’t available.</p> : null}
          {again.map((i) => <p key={i.book_id} className="note">“{i.title}” was already yours to read online, or has been refunded: {gbp(i.unit_price * i.quantity)} goes back to your card.</p>)}
          {order.fulfilment !== "none" ? <p>We’ll email you when your printed copy is on its way.</p> : null}
          <dl className="sum">{items.map((i) => <div key={i.book_id + i.format}><dt>{i.title}{i.format === "print" ? ` (printed × ${i.quantity})` : ""}</dt><dd>{gbp(i.unit_price * i.quantity)}</dd></div>)}{order.discount ? <div><dt>Discount</dt><dd>−{gbp(order.discount)}</dd></div> : null}{order.shipping ? <div><dt>Delivery</dt><dd>{gbp(order.shipping)}</dd></div> : null}</dl>
          <p className="meta">Order #{order.number}{digital.length === 1 && book?.pages ? `  •  Online access only, ${book.pages} pages` : ""}</p>
          {readable ? <Link href={`/read/${readable.slug}`} className="btn">{"Read book   →"}</Link> : <Link href={digital.length ? "/account" : "/account/orders"} className="btn">{digital.length ? "Go to your books   →" : "View your order   →"}</Link>}
          <Link href="/books" className="link">Continue browsing the bookshop</Link>
        </div>
      </div>
    </Page>
  )
}
