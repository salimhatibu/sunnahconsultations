/* eslint-disable @next/next/no-img-element */
import { audienceStats, earnings, listBookings, listClassesAdmin, listOrders, one, paymentProblems } from "@sc/db"
import { addDays, clock, gbp, localDay, shortDate, zonedToUtc, zoneName } from "@sc/shared"
import { mediaUrl } from "@sc/ui"
import { ActionForm } from "@sc/ui/form"
import Link from "next/link"
import { Go, Pill, Stats, Table } from "@/components/ui"
import { orderRow, ORDER_HEAD } from "@/components/rows"
import { months } from "@/lib/months"
import { db } from "@/lib/server"
import { retryRefundAction } from "./actions"

export default async function Overview() {
  const d = await db(), now = new Date(), today = localDay(now), [m, last] = months(now)
  const from = (zonedToUtc(today, 0) as Date).toISOString(), to = (zonedToUtc(addDays(today, 1), 0) as Date).toISOString()
  const count = async (sql: string, ...a: unknown[]) => (await one<{ n: number }>(d, sql, ...a))?.n ?? 0
  const [money, before, sessions, pending, bookings, books, people, classes, orders, problems] = await Promise.all([
    earnings(d, m.from, m.to), earnings(d, last.from, last.to), listBookings(d, { from, to }), count(`SELECT COUNT(*) AS n FROM booking WHERE status = 'pending'`),
    count(`SELECT COUNT(*) AS n FROM booking WHERE status IN ('pending','confirmed','completed') AND created_at >= ?1`, m.from), count(`SELECT COUNT(*) AS n FROM customer_order WHERE created_at >= ?1`, m.from),
    audienceStats(d, m.from), listClassesAdmin(d, "upcoming"), listOrders(d, {}, 3), paymentProblems(d),
  ])
  const todays = sessions.filter((b) => ["pending", "confirmed", "completed"].includes(b.status)).reverse()
  const next = classes[0], change = before.net > 0 ? Math.round(((money.net - before.net) / before.net) * 100) : null
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`
  return (
    <>
      <div className="hero"><p className="day">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" }).format(now)}</p><h1>Admin <em>overview</em></h1><p>{plural(todays.length, "session")} today  •  {plural(pending, "pending request")}</p></div>
      <div className="work">
        {problems.length ? <section className="plainbox"><h2>Payments that need you</h2>{problems.map((p) => <ActionForm key={p.id} action={retryRefundAction} className="between"><input type="hidden" name="id" value={p.id} /><p><strong>{p.name || p.email}</strong>, {gbp(p.amount)}: {p.problem ?? `${gbp(p.refund_due - p.refunded_amount)} still to refund`}</p>{p.refund_due > p.refunded_amount ? <button className="btn white small">Try the refund again</button> : null}</ActionForm>)}</section> : null}
        <Stats items={[{ label: "Earnings this month", value: gbp(money.net, true), note: change === null ? undefined : `${change >= 0 ? "+" : ""}${change}%` }, { label: "Session bookings", value: bookings, note: "this month" }, { label: "Book orders", value: books, note: "this month" }, { label: "Subscribers", value: people.active.toLocaleString("en-GB"), note: `+${people.fresh} this month` }]} />
        <div className="split">
          <section><div className="sec"><h2>Today’s sessions</h2><Go href="/bookings">All bookings</Go></div>
            <Table label="Today’s sessions" empty="No sessions today." head={["Client", "Session", `Time (${zoneName(now)})`, "Status", "Actions"]} rows={todays.map((b) => ({ key: b.id, cells: [<strong key="n">{b.name}</strong>, b.attendance === "couple" ? "Couples" : "Individual", clock(b.starts_at), <Pill key="s" state={b.status} />, <Go key="g" href={`/bookings/${b.id}`} about={b.name}>Manage</Go>] }))} />
          </section>
          <section><div className="sec"><h2>Next live class</h2><Go href="/classes">All classes</Go></div>
            {next ? <div className="next"><div className="top">{next.poster_key ? <img src={mediaUrl(next.poster_key, true) ?? ""} alt="" /> : null}<div><h3>{next.title}</h3><p>{next.starts_at ? `${shortDate(next.starts_at)}  •  ${clock(next.starts_at)} ${zoneName(next.starts_at)}` : "Date not announced"}</p><strong>{next.taken} registered</strong></div></div>
              <div className="between">{["scheduled", "live"].includes(next.status) ? <Link className="btn small" href={`/classes/${next.id}/studio`}>Open studio<img src="/art/arrow-light.svg" alt="" style={{ width: "auto", height: "auto" }} /></Link> : <span />}<Link className="link plain" href={`/classes/${next.id}`}>Edit class</Link></div></div> : <p className="empty">No classes planned. <Link href="/classes/new">Schedule one</Link>.</p>}
          </section>
        </div>
        <section><div className="sec"><h2>Recent orders</h2><Go href="/orders">All orders</Go></div><Table label="Recent orders" empty="No orders yet." head={ORDER_HEAD} rows={orders.map(orderRow)} /></section>
      </div>
    </>
  )
}
