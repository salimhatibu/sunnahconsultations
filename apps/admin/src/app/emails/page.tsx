import { listEmails } from "@sc/db"
import { clock, shortDate } from "@sc/shared"
import { Filters } from "@/components/filters"
import { Go, Head, Pill, Table } from "@/components/ui"
import { db, emailLive } from "@/lib/server"
export const metadata = { title: "Email log" }
export default async function Emails({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams, rows = await listEmails(await db(), { q: q.q, status: q.status })
  return <><Head title="Email log" sub={emailLive() ? "Every email the site has sent." : "Email isn’t live yet, so messages are kept here instead of being sent."} /><div className="work"><Filters search="Search by address or subject" selects={[{ name: "status", label: "Status", options: [["", "All statuses"], ["sent", "Sent"], ["logged", "Not sent (test mode)"], ["queued", "Waiting"], ["failed", "Failed"]] }]} /><Table label="Emails" empty="No emails match." head={["To", "Subject", "Date", "Status", "Actions"]} rows={rows.map((e) => ({ key: e.id, cells: [e.recipient, <div key="s"><strong>{e.subject}</strong>{e.error ? <small>{e.error}</small> : null}</div>, `${shortDate(e.created_at)}, ${clock(e.created_at)}`, <Pill key="p" state={e.status} />, e.status === "sent" ? "" : <Go key="g" href={`/emails/${e.id}`} about={e.subject}>Read</Go>] }))} /></div></>
}
