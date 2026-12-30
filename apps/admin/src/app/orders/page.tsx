import { all, listOrders } from "@sc/db"
import { Filters } from "@/components/filters"
import { orderRow, ORDER_HEAD } from "@/components/rows"
import { Head, Table } from "@/components/ui"
import { months } from "@/lib/months"
import { db } from "@/lib/server"

export const metadata = { title: "Orders" }
export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = await searchParams, list = months(), m = list.find((x) => x.key === q.month), d = await db()
  const [rows, books] = await Promise.all([listOrders(d, { q: q.q, from: m?.from, to: m?.to, status: q.status, book: q.book }), all<{ id: string; title: string }>(d, `SELECT id, title FROM book ORDER BY title`)])
  return (
    <>
      <Head title="Orders" sub="Track payments, refunds, reading access and deliveries."><a className="btn" href={`/orders/export?${new URLSearchParams(q)}`}>Export orders</a></Head>
      <div className="work"><Filters search="Search by order number or customer" selects={[{ name: "month", label: "Month", options: [["", "All months"], ...list.map((x) => [x.key, x.label] as [string, string])] }, { name: "status", label: "Payment", options: [["", "All payments"], ["paid", "Paid"], ["partially_refunded", "Part refunded"], ["refunded", "Refunded"], ["to-send", "Copies to send"]] }, { name: "book", label: "Book", options: [["", "All books"], ...books.map((b) => [b.id, b.title] as [string, string])] }]} />
        <Table label="Orders" empty="No orders match." head={ORDER_HEAD} rows={rows.map(orderRow)} /></div>
    </>
  )
}
