import { callOpen, getBooking, getPayment } from "@sc/db"
import { gbp, shortDate, whenText } from "@sc/shared"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Head, Pill } from "@/components/ui"
import { db } from "@/lib/server"
import { bookingAction } from "../../actions"

export const metadata = { title: "Booking" }
export default async function Booking({ params }: { params: Promise<{ id: string }> }) {
  const d = await db(), b = await getBooking(d, (await params).id)
  if (!b) notFound()
  const pay = b.payment_id ? await getPayment(d, b.payment_id) : null
  // eslint-disable-next-line react-hooks/purity -- a server component: it runs once per request
  const started = Date.now() > new Date(b.starts_at).getTime()
  return (
    <>
      <Head title={b.name} sub={whenText(b.starts_at)}><Link href="/bookings" className="quiet">All bookings</Link>{callOpen(b) ? <Link href={`/bookings/${b.id}/call`} className="btn">Join the call</Link> : null}</Head>
      <div className="work split form">
        <div className="stack">
          <section className="plainbox"><div className="between"><h2>Session</h2><Pill state={b.status} /></div>
            <dl className="facts"><div><dt>Attending</dt><dd>{b.attendance === "couple" ? "Couple" : "Individual"}</dd></div><div><dt>Email</dt><dd><a href={`mailto:${b.email}`}>{b.email}</a></dd></div><div><dt>Their time</dt><dd>{whenText(b.starts_at, b.timezone)}</dd></div><div><dt>Paid</dt><dd>{gbp(b.price)}{pay?.refunded_amount ? `, ${gbp(pay.refunded_amount)} refunded` : ""}</dd></div><div><dt>Requested</dt><dd>{shortDate(b.created_at)}</dd></div></dl></section>
          <ActionForm action={bookingAction} className="stack"><input type="hidden" name="id" value={b.id} /><div className="field"><label htmlFor="note">Private note</label><textarea id="note" name="note" className="input" maxLength={2000} defaultValue={b.admin_note} /><span className="hint">Only seen here in the admin.</span></div><div><button className="btn white small" name="do" value="note">Save note</button></div></ActionForm>
        </div>
        <ActionForm action={bookingAction} className="box"><input type="hidden" name="id" value={b.id} /><h2>{b.status === "pending" ? "Respond to this request" : "Actions"}</h2>
          {b.status === "pending" ? <><p>Confirming emails {b.name} a private video link and a calendar file.</p><button className="btn wide" name="do" value="confirm">Confirm session</button><button className="btn white wide" name="do" value="decline" data-confirm={`Decline and refund ${gbp(b.price)} in full?`}>Decline and refund</button></> : null}
          {b.status === "confirmed" ? <><p>{callOpen(b) ? "The call room is open." : "The call room opens 10 minutes before the start."}</p>{started ? <button className="btn wide" name="do" value="complete">Mark as completed</button> : null}<button className="btn white wide" name="do" value="cancel" data-confirm={`Cancel and refund ${gbp(b.price)} in full?`}>Cancel and refund</button><button className="link plain danger" name="do" value="cancel-keep" data-confirm="Cancel without giving a refund?">Cancel without a refund</button></> : null}
          {["pending", "confirmed"].includes(b.status) ? null : <p>There is nothing more to do for this booking.</p>}
        </ActionForm>
      </div>
    </>
  )
}
