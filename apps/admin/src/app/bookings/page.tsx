import { listBookings, type BookingFilter } from "@sc/db"
import { clock, shortDate, zoneName } from "@sc/shared"
import Link from "next/link"
import { Filters } from "@/components/filters"
import { Go, Head, Pill, Table } from "@/components/ui"
import { db } from "@/lib/server"

export const metadata = { title: "Bookings" }
export default async function Bookings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams
  const rows = await listBookings(await db(), { q: q.q, when: (["upcoming", "past", "all"].includes(q.when) ? q.when : "upcoming") as BookingFilter["when"], attendance: q.type, status: q.status })
  return (
    <>
      <Head title="Bookings" sub="Manage private sessions and incoming requests."><Link href="/availability" className="btn">Manage availability</Link></Head>
      <div className="work">
        <Filters search="Search by name or email" selects={[{ name: "when", label: "When", options: [["upcoming", "Upcoming"], ["past", "Past"], ["all", "All dates"]] }, { name: "type", label: "Session", options: [["", "All sessions"], ["individual", "Individual"], ["couple", "Couples"]] }, { name: "status", label: "Status", options: [["", "All statuses"], ["pending", "Pending"], ["confirmed", "Confirmed"], ["completed", "Completed"], ["declined", "Declined"], ["cancelled", "Cancelled"]] }]} />
        <Table label="Bookings" empty="No bookings match." head={["Client", "Session", "Date", "Time", "Status", "Actions"]} rows={rows.map((b) => ({ key: b.id, cells: [<div key="n"><strong>{b.name}</strong><small>{b.email}</small></div>, b.attendance === "couple" ? "Couples" : "Individual", shortDate(b.starts_at), `${clock(b.starts_at)} ${zoneName(b.starts_at)}`, <Pill key="s" state={b.status} />, <Go key="g" href={`/bookings/${b.id}`} about={b.name}>Manage</Go>] }))} />
      </div>
    </>
  )
}
