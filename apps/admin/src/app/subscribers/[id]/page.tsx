import { one, type Subscriber } from "@sc/db"
import { shortDate } from "@sc/shared"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Head, Pill } from "@/components/ui"
import { db } from "@/lib/server"
import { subscriberAction } from "../../actions"
export const metadata = { title: "Subscriber" }
export default async function SubscriberPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await one<Subscriber>(await db(), `SELECT * FROM subscriber WHERE id = ?1`, (await params).id)
  if (!s) notFound()
  return <><Head title={s.name || s.email} sub={s.email}><Link className="quiet" href="/subscribers">All subscribers</Link></Head><div className="work split form"><section className="plainbox"><div className="between"><h2>Details</h2><Pill state={s.status} /></div><dl className="facts"><div><dt>Source</dt><dd>{s.source}</dd></div><div><dt>Signed up</dt><dd>{shortDate(s.created_at)}</dd></div>{s.confirmed_at ? <div><dt>Confirmed</dt><dd>{shortDate(s.confirmed_at)}</dd></div> : null}{s.unsubscribed_at ? <div><dt>Unsubscribed</dt><dd>{shortDate(s.unsubscribed_at)}</dd></div> : null}</dl></section>
    <ActionForm action={subscriberAction} className="box"><input type="hidden" name="id" value={s.id} /><h2>Actions</h2>{s.status === "unsubscribed" ? <p>Only they can subscribe again, from the website.</p> : <button className="btn white wide" name="do" value="unsubscribe" data-confirm="Unsubscribe this person?">Unsubscribe</button>}<button className="link plain danger" name="do" value="delete" data-confirm="Delete this person’s details for good?">Delete their details</button></ActionForm></div></>
}
