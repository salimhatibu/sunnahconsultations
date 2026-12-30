import { ledger } from "@sc/db"
import { csv } from "@/lib/csv"
import { pickMonth } from "@/lib/months"
import { db } from "@/lib/server"
export async function GET(request: Request) {
  const m = pickMonth(new URL(request.url).searchParams.get("month") ?? undefined)
  return csv(`earnings-${m.key}.csv`, [["Date", "Type", "Source", "Name", "Email", "Amount (GBP)", "Stripe reference"], ...(await ledger(await db(), m.from, m.to)).map((r) => [r.at, r.kind, { session: "Counselling", books: "Bookshop", class: "Live classes" }[r.purpose] ?? r.purpose, r.name, r.email, r.amount / 100, r.reference])])
}
