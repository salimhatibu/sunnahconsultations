import { earnings } from "@sc/db"
import { gbp, shortDate } from "@sc/shared"
import { Filters } from "@/components/filters"
import { Head, Pill, Stats, Table } from "@/components/ui"
import { months, pickMonth } from "@/lib/months"
import { db, stripe } from "@/lib/server"

export const metadata = { title: "Earnings" }
const NAMES = { session: "Counselling", books: "Bookshop", class: "Live classes" }
const at = (s: number) => new Date(s * 1000)
export default async function Earnings({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const m = pickMonth((await searchParams).month), s = stripe()
  const [e, payouts] = await Promise.all([earnings(await db(), m.from, m.to), s ? s.listPayouts(50).catch((error) => { console.error(JSON.stringify({ message: "payouts unavailable", error: String(error) })); return null }) : null])
  const inMonth = (payouts ?? []).filter((p) => at(p.arrival_date).toISOString() >= m.from && at(p.arrival_date).toISOString() < m.to)
  const next = (payouts ?? []).filter((p) => ["pending", "in_transit"].includes(p.status)).sort((a, b) => a.arrival_date - b.arrival_date)[0]
  const most = Math.max(1, ...e.sources.map((x) => x.net))
  return (
    <>
      <Head title="Earnings" sub="Review income from counselling, classes and books."><a className="quiet" href={`/earnings/export?month=${m.key}`}>Spreadsheet (CSV)</a><a className="btn" href={`/earnings/report?month=${m.key}`}>Download report (PDF)</a></Head>
      <div className="work">
        <Filters bare selects={[{ name: "month", label: "Month", options: months().map((x) => [x.key, x.label]) }]} />
        <Stats items={[{ label: "Gross revenue", value: gbp(e.gross, true) }, { label: "Refunds", value: gbp(e.refunds, true) }, { label: "Net earnings", value: gbp(e.net, true) }, { label: "Paid out", value: payouts ? gbp(inMonth.filter((p) => p.status === "paid").reduce((n, p) => n + p.amount, 0), true) : "–" }]} />
        <div className="split"><section className="plainbox"><h2>Earnings by source</h2><div className="bars">{e.sources.map((x) => <div key={x.purpose}><div className="between"><span>{NAMES[x.purpose]}</span><strong>{gbp(x.net, true)}</strong></div><div className="bar" aria-hidden="true"><i style={{ width: `${Math.max(0, (x.net / most) * 100)}%` }} /></div></div>)}</div><p className="hint">Before Stripe’s fees, which Stripe takes from each payout.</p></section>
          <section className="box"><h2>Next payout</h2>{next ? <><p className="big">{gbp(next.amount)}</p><p>Expected on {shortDate(at(next.arrival_date))}</p></> : <p>{payouts ? "No payout is on its way." : "Payouts appear here once Stripe is connected."}</p>}<a className="link" href="https://dashboard.stripe.com/payouts" target="_blank" rel="noreferrer">Manage payouts</a></section></div>
        <section><div className="sec"><h2>Payout history</h2><span>{m.label}</span></div><Table label="Payouts" empty={`No payouts in ${m.label}.`} head={["Reference", "Date", "Amount", "Status"]} rows={inMonth.map((p) => ({ key: p.id, cells: [<strong key="r">{p.id}</strong>, shortDate(at(p.arrival_date)), gbp(p.amount), <Pill key="s" state={p.status} label={p.status === "in_transit" ? "On its way" : undefined} />] }))} /></section>
      </div>
    </>
  )
}
