import { luluFrom, syncPrintJob, verifyLulu } from "@sc/db"
import { db, sendSoon, site } from "@/lib/server"

export async function POST(request: Request) {
  const secret = process.env.LULU_WEBHOOK_SECRET, lulu = luluFrom(process.env)
  if (!secret || !lulu) return Response.json({ error: "Not set up yet." }, { status: 503 })
  const body = await request.text()
  if (!(await verifyLulu(secret, body, request.headers.get("lulu-hmac-sha256")))) return Response.json({ error: "Bad signature." }, { status: 400 })
  const event = JSON.parse(body) as { topic: string; data: { id: number } }
  // The message only says which job changed. Its state is read from Lulu.
  if (event.topic === "PRINT_JOB_STATUS_CHANGED") await syncPrintJob(await db(), lulu, event.data.id, site())
  sendSoon()
  return Response.json({ ok: true })
}
