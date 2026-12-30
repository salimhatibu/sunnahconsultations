import { all, audienceStats, listCampaigns, listSubscribers } from "@sc/db"
import { shortDate } from "@sc/shared"
import Link from "next/link"
import { Filters } from "@/components/filters"
import { Go, Head, Pill, Stats, Table } from "@/components/ui"
import { months } from "@/lib/months"
import { db } from "@/lib/server"

export const metadata = { title: "Subscribers" }
export default async function Subscribers({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams, d = await db()
  const [st, rows, sources, emails] = await Promise.all([audienceStats(d, months()[0].from), listSubscribers(d, { q: q.q, source: q.source, status: q.status === "all" ? "" : q.status || "active" }), all<{ source: string }>(d, `SELECT DISTINCT source FROM subscriber ORDER BY source`), listCampaigns(d)])
  return (
    <>
      <Head title="Subscribers" sub="Manage your mailing list and send class updates."><Link className="btn" href="/subscribers/compose">Compose email</Link></Head>
      <div className="work">
        <Stats items={[{ label: "Active subscribers", value: st.active.toLocaleString("en-GB") }, { label: "New this month", value: st.fresh }, { label: "Emails sent", value: st.campaigns }, { label: "Average open rate", value: st.sent ? `${Math.round((st.opened / st.sent) * 100)}%` : "–" }]} />
        <Filters search="Search by name or email" selects={[{ name: "source", label: "Source", options: [["", "All sources"], ...sources.map((s) => [s.source, s.source] as [string, string])] }, { name: "status", label: "Status", options: [["", "Subscribed"], ["pending", "Not confirmed yet"], ["unsubscribed", "Unsubscribed"], ["all", "Everyone"]] }]} />
        <Table label="Subscribers" empty="No subscribers match." head={["Subscriber", "Email address", "Source", "Joined", "Status", "Actions"]} rows={rows.map((s) => ({ key: s.id, cells: [<strong key="n">{s.name || "–"}</strong>, s.email, s.source, shortDate(s.created_at), <Pill key="p" state={s.status} label={s.status === "pending" ? "Not confirmed" : undefined} />, <Go key="g" href={`/subscribers/${s.id}`} about={s.email}>Manage</Go>] }))} />
        <section id="emails"><div className="sec"><h2>Your emails</h2></div><Table label="Emails" empty="You haven’t written any emails yet." head={["Subject", "Status", "Date", "Recipients", "Actions"]} rows={emails.map((c) => ({ key: c.id, cells: [<strong key="s">{c.subject}</strong>, <Pill key="p" state={c.status} />, shortDate(c.sent_at ?? c.send_at ?? c.updated_at), c.recipients, <Go key="g" href={`/subscribers/compose/${c.id}`} about={c.subject}>{["draft", "scheduled"].includes(c.status) ? "Edit" : "View"}</Go>] }))} /></section>
      </div>
    </>
  )
}
