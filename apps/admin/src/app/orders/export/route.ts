import { listOrders } from "@sc/db"
import { csv } from "@/lib/csv"
import { months } from "@/lib/months"
import { db } from "@/lib/server"
export async function GET(request: Request) {
  const q = Object.fromEntries(new URL(request.url).searchParams), m = months().find((x) => x.key === q.month)
  const rows = await listOrders(await db(), { q: q.q, from: m?.from, to: m?.to, status: q.status, book: q.book }, 10_000)
  return csv("orders.csv", [["Order", "Date", "Customer", "Email", "Books", "Subtotal (GBP)", "Delivery (GBP)", "Total (GBP)", "Payment", "Fulfilment", "Carrier", "Tracking"], ...rows.map((o) => [o.number, o.created_at, o.name, o.email, o.books, (o.subtotal / 100).toFixed(2), (o.shipping / 100).toFixed(2), (o.total / 100).toFixed(2), o.status, o.fulfilment, o.carrier, o.tracking])])
}
