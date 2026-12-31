import { earnings, ledger } from "@sc/db"
import { pickMonth } from "@/lib/months"
import { earningsPdf } from "@/lib/report"
import { db, requireAdmin, stripe } from "@/lib/server"

export async function GET(request: Request) {
  await requireAdmin()
  const m = pickMonth(new URL(request.url).searchParams.get("month") ?? undefined), s = stripe(), d = await db()
  const [e, rows, payouts] = await Promise.all([earnings(d, m.from, m.to), ledger(d, m.from, m.to), s ? s.listPayouts(50).catch(() => null) : null])
  const paidOut = payouts?.filter((p) => { const at = new Date(p.arrival_date * 1000).toISOString(); return p.status === "paid" && at >= m.from && at < m.to }).reduce((n, p) => n + p.amount, 0) ?? null
  const pdf = await earningsPdf({ ...e, label: m.label, from: m.from, to: m.to, made: new Date(), paidOut, rows })
  return new Response(pdf as unknown as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="earnings-${m.key}.pdf"`, "cache-control": "private, no-store" } })
}
