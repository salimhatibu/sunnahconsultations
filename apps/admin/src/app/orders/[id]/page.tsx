import { getOrder, getPayment, orderItems, printJobFor, type Address } from "@sc/db"
import { countryName, gbp, whenText } from "@sc/shared"
import { Field } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Delivery } from "@/components/rows"
import { Head, Pill } from "@/components/ui"
import { db } from "@/lib/server"
import { orderAction } from "../../actions"

export const metadata = { title: "Order" }
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const d = await db(), o = await getOrder(d, (await params).id)
  if (!o) notFound()
  const [items, pay, job] = await Promise.all([orderItems(d, o.id), getPayment(d, o.payment_id), printJobFor(d, o.id)])
  const a = o.address ? (JSON.parse(o.address) as Address) : null, left = items.filter((i) => !i.revoked_at), toLulu = left.some((i) => i.supply === "lulu"), waiting = ["unfulfilled", "printing"].includes(o.fulfilment)
  const id = <input type="hidden" name="id" value={o.id} />
  return (
    <>
      <Head title={`Order #${o.number}`} sub={whenText(o.created_at)}><Link href="/orders" className="quiet">All orders</Link></Head>
      <div className="work split form">
        <div className="stack">
          <section className="plainbox"><div className="between"><h2>Books</h2><span className="row"><Pill state={o.status} /><Delivery o={o} /></span></div>
            <dl className="facts">{items.map((i) => <div key={i.book_id + i.format}><dt>{i.title}, {i.format === "print" ? `printed × ${i.quantity}` : "read online"}{i.revoked_at ? " (refunded)" : ""}{i.short ? ` (${i.short} more than you had in stock)` : ""}</dt><dd>{gbp(i.unit_price * i.quantity)}</dd></div>)}{o.discount ? <div><dt>Discount ({o.promotion_code})</dt><dd>−{gbp(o.discount)}</dd></div> : null}{o.shipping ? <div><dt>Delivery</dt><dd>{gbp(o.shipping)}</dd></div> : null}<div><dt>Total</dt><dd>{gbp(o.total)}</dd></div>{pay?.refunded_amount ? <div><dt>Refunded</dt><dd>{gbp(pay.refunded_amount)}</dd></div> : null}</dl></section>
          <section className="plainbox"><h2>Customer</h2><dl className="facts"><div><dt>Name</dt><dd>{o.name}</dd></div><div><dt>Email</dt><dd><a href={`mailto:${o.email}`}>{o.email}</a></dd></div>{a ? <div><dt>Send to</dt><dd>{[a.name, a.line1, a.line2, a.city, a.region, a.postcode, countryName(a.country), a.phone].filter(Boolean).map((l, i) => <span key={i}>{l}<br /></span>)}</dd></div> : null}{o.tracking || o.carrier ? <div><dt>Tracking</dt><dd>{[o.carrier, o.tracking].filter(Boolean).join(", ")}</dd></div> : null}</dl></section>
        </div>
        <div className="stack">
          {toLulu && (waiting || job) ? <ActionForm action={orderAction} className="box">{id}<h2>Print with Lulu</h2>{job ? <><p>Status: {job.status.toLowerCase().replaceAll("_", " ")}{job.lulu_id ? ` (Lulu job ${job.lulu_id})` : ""}</p>{job.message ? <p className="note">{job.message}</p> : null}{["UNKNOWN", "REJECTED", "CANCELED", "ERROR"].includes(job.status) ? <button className="btn white wide" name="do" value="clear" data-confirm="Have you checked in your Lulu account that this wasn’t printed?">Clear, so it can be sent again</button> : null}</> : <><p>Lulu charges your account when you send this. Check the cost first.</p><button className="btn white wide" name="do" value="quote">Check the cost</button><button className="btn wide" name="do" value="lulu" data-confirm="Send this order to Lulu? Your Lulu account will be charged.">Send to Lulu</button></>}</ActionForm> : null}
          {waiting ? <ActionForm action={orderAction} className="box">{id}<h2>Mark as sent</h2><Field id="carrier" label="Carrier" maxLength={60} /><Field id="tracking" label="Tracking number" maxLength={100} /><button className="btn wide" name="do" value="ship">Mark as sent and email customer</button></ActionForm> : null}
          {o.fulfilment === "shipped" ? <ActionForm action={orderAction} className="box">{id}<button className="btn white wide" name="do" value="delivered">Mark as delivered</button></ActionForm> : null}
          {left.length || (pay && pay.refunded_amount < pay.amount) ? <ActionForm action={orderAction} confirm="Give this refund? Reading access ends straight away." className="box">{id}<h2>Refund</h2><fieldset className="checks"><legend className="label" style={{ marginBottom: 12 }}>What to refund</legend>{left.map((i) => <label className="check" key={i.book_id + i.format}><input type="checkbox" name="line" value={`${i.book_id}|${i.format}`} />{i.title}, {i.format === "print" ? "printed" : "read online"} ({gbp(i.unit_price * i.quantity)})</label>)}<label className="check"><input type="checkbox" name="all" />Everything, including delivery</label></fieldset><Field id="reason" label="Reason" maxLength={200} /><button className="btn white wide" name="do" value="refund">Refund</button></ActionForm> : null}
        </div>
      </div>
    </>
  )
}
