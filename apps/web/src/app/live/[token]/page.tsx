import { classForTicket, classState } from "@sc/db"
import type { Metadata } from "next"
import { classWhen } from "@/components/class-card"
import { KeepWaiting } from "@/components/keep-waiting"
import { Message, Page } from "@/components/page"
import { db, isToken } from "@/lib/server"
import { ClassRoom } from "./room"

export const metadata: Metadata = { title: "Live class", robots: { index: false }, referrer: "no-referrer" }
export default async function Live({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const found = isToken(token) ? await classForTicket(await db(), token) : null
  if (!found) return <Message title="This link isn’t valid." text="Please use the link in your registration email." link={["/classes", "See live classes"]} />
  const { c, reg } = found, state = classState(c)
  if (state === "cancelled") return <Message title="This class has been cancelled." text={c.price ? "If you paid, you’ve been refunded in full." : "We’re sorry for the change of plan."} link={["/classes", "See other classes"]} />
  if (state === "ended") return <Message title="This class has ended." text="Thank you for joining. If a recording is published, it will appear in the recordings library." link={["/recordings", "Go to recordings"]} />
  if (state === "waiting") return (
    <Page narrow><div className="message"><p className="tag">You’re registered</p><h1>{c.title}</h1><p><strong>{classWhen(c)}</strong></p><p>Assalamu alaykum {reg.name}. This page will open the class when it starts, so you can leave it open.</p><KeepWaiting seconds={20} /></div></Page>
  )
  return <Page><h1 className="t34">{c.title}</h1><ClassRoom ticket={token} title={c.title} /></Page>
}
