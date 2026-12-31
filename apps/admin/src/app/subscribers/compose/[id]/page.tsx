import { audienceStats, campaignContent, getCampaign } from "@sc/db"
import { clock, localDay, renderEmail } from "@sc/shared"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Head, Pill } from "@/components/ui"
import { db, emailLive } from "@/lib/server"
import { Compose } from "../form"
export const metadata = { title: "Email" }
export default async function EditEmail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const d = await db(), c = await getCampaign(d, (await params).id)
  if (!c) notFound()
  if (["sending", "sent"].includes(c.status)) return <><Head title={c.subject} sub={c.preview}><Pill state={c.status} /><Link className="quiet" href="/subscribers#emails">All emails</Link></Head><div className="work"><iframe className="preview" title="Email" sandbox="" srcDoc={renderEmail(campaignContent(c, "#", "")).html} /></div></>
  return <Compose c={c} active={(await audienceStats(d, "")).active} live={emailLive()} saved={Boolean((await searchParams).saved)} day={c.send_at ? localDay(new Date(c.send_at)) : undefined} time={c.send_at ? clock(c.send_at) : undefined} />
}
