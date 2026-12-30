import { bookingByToken, callOpen } from "@sc/db"
import { whenText } from "@sc/shared"
import type { Metadata } from "next"
import { KeepWaiting } from "@/components/keep-waiting"
import { Message, Page } from "@/components/page"
import { db, isToken } from "@/lib/server"
import { CallRoom } from "./room"

export const metadata: Metadata = { title: "Your private session", robots: { index: false }, referrer: "no-referrer" }
export default async function Call({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const b = isToken(token) ? await bookingByToken(await db(), token) : null
  if (!b) return <Message title="This link isn’t valid." text="Please use the link in your confirmation email. If your session was cancelled, the link no longer works." link={["/counselling", "Book a session"]} />
  if (callOpen(b)) return <Page><h1 className="t34">Your private session</h1><CallRoom ticket={token} /></Page>
  // eslint-disable-next-line react-hooks/purity -- a server component: it runs once per request
  if (b.status === "completed" || Date.now() > new Date(b.ends_at).getTime()) return <Message title="This session has ended." text="Thank you for coming. You can book another session whenever you’re ready." link={["/counselling", "Book a session"]} />
  return (
    <Page narrow><div className="message"><p className="tag">Private counselling</p><h1>Your session is confirmed.</h1><p><strong>{whenText(b.starts_at, b.timezone)}</strong></p><p>Assalamu alaykum {b.name}. Your room opens here 10 minutes before the start. Calls are private and never recorded.</p><p><a href={`/call/${token}/calendar`} className="btn line">Add to your calendar</a></p><KeepWaiting seconds={30} /></div></Page>
  )
}
