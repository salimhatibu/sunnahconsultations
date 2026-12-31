import { orderItems, ordersFor } from "@sc/db"
import { countryName, gbp, shortDate } from "@sc/shared"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Page } from "@/components/page"
import { db, getCustomer } from "@/lib/server"

export const metadata: Metadata = { title: "Your orders" }
const POST = { none: null, unfulfilled: "Getting ready to send", printing: "Being printed", shipped: "Sent", delivered: "Delivered", cancelled: "Cancelled" } as const
export default async function Orders() {
  const me = await getCustomer()
  if (!me) redirect("/account/sign-in?next=/account/orders")
  const d = await db()
  const orders = await Promise.all((await ordersFor(d, me.id)).map(async (o) => ({ o, items: await orderItems(d, o.id) })))
  return (
    <Page back={["/account", "Your books"]} narrow>
      <h1>Your orders</h1>
      {orders.length ? orders.map(({ o, items }) => {
        const a = o.address ? (JSON.parse(o.address) as Record<string, string>) : null
        return (
          <section key={o.id} className="panel">
            <div className="price-row"><h2 className="t24">Order #{o.number}</h2><span className="meta">{shortDate(o.created_at)}</span></div>
            <dl className="sum">{items.map((i) => <div key={i.book_id + i.format}><dt>{i.title} <small>({i.format === "digital" ? "read online" : `printed × ${i.quantity}`}){i.revoked_at ? " refunded" : ""}</small></dt><dd>{gbp(i.unit_price * i.quantity)}</dd></div>)}{o.discount ? <div><dt>Discount</dt><dd>−{gbp(o.discount)}</dd></div> : null}{o.shipping ? <div><dt>Delivery</dt><dd>{gbp(o.shipping)}</dd></div> : null}<div className="total"><dt>Total</dt><dd>{gbp(o.total)}</dd></div></dl>
            {o.status !== "paid" ? <p className="note">{o.status === "refunded" ? "This order has been refunded." : "Part of this order has been refunded."}</p> : null}
            {POST[o.fulfilment] ? <p><strong>{POST[o.fulfilment]}</strong>{o.tracking ? `. ${o.carrier ?? ""} tracking: ${o.tracking}` : ""}{a ? <><br />To {[a.name, a.line1, a.line2, a.city, a.region, a.postcode, countryName(a.country)].filter(Boolean).join(", ")}</> : null}</p> : null}
          </section>
        )
      }) : <p>You haven’t ordered anything yet.</p>}
    </Page>
  )
}
